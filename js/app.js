import { draw } from './draw.js';
import { parseExclusions, parseNames, validateNames } from './participants.js';
import {
  A11Y_KEYS,
  applyA11y,
  applyTheme,
  readA11y,
  readTheme,
  saveA11y,
  saveTheme,
} from './preferences.js';
import { initGuest, initHost } from './live.js';
import { createQrSvg } from './qr.js';
import { isRoomHash, readRoomCode } from './room.js';
import { readState, writeState } from './store.js';
import { isTicketHash, readTicket, ticketUrl } from './ticket.js';

// Point d'entrée testable : tout ce qui touche au navigateur (document, stockage, hasard,
// adresse de la page, presse-papiers) arrive en paramètre.
export function init(doc, { storage, random, baseUrl, hash, clipboard, loadPeer }) {
  const $ = (id) => doc.getElementById(id);
  initPreferences(doc, doc.documentElement, storage);
  if (isTicketHash(hash)) {
    initTicket(doc, hash);
    return;
  }
  if (isRoomHash(hash)) {
    initRoomLink(doc, { hash, storage, random, loadPeer });
    return;
  }
  initHost(doc, { loadPeer, random, baseUrl, clipboard });

  const names = $('names');
  const exclusions = $('exclusions');
  const alert = $('alert');
  const results = $('results');
  const list = $('draws');
  let copyUrl;
  const reveal = $('reveal-dialog');
  const qrDialog = $('qr-dialog');
  // Le tirage n'existe que dans les écouteurs des boutons : ni dans le stockage, ni en attribut.
  const state = readState(storage);
  names.value = state.names;
  exclusions.value = state.exclusions;

  const fail = (message, field) => {
    results.hidden = true;
    alert.textContent = message;
    field.setAttribute('aria-invalid', 'true');
    field.focus();
  };

  $('draw-form').addEventListener('submit', (event) => {
    event.preventDefault();
    writeState(storage, { names: names.value, exclusions: exclusions.value });
    alert.textContent = '';
    names.removeAttribute('aria-invalid');
    exclusions.removeAttribute('aria-invalid');

    const people = parseNames(names.value);
    const problem = validateNames(people);
    if (problem !== null) return fail(problem, names);

    const parsed = parseExclusions(exclusions.value, people);
    if (parsed.invalid.length > 0) {
      return fail(
        `Paires à éviter incomprises : ${parsed.invalid.join(' ; ')}. Écrivez « Prénom - Prénom », avec deux participants de la liste.`,
        exclusions,
      );
    }

    const result = draw(people, parsed.pairs, random);
    if (result === null) {
      return fail('Aucun tirage possible avec ces paires à éviter : retirez-en une.', exclusions);
    }

    list.replaceChildren(
      ...result.map(([giver, receiver]) => {
        const item = doc.createElement('li');
        const qrButton = button(`QR code de ${giver}`, () => {
          const url = ticketUrl(baseUrl, giver, receiver);
          copyUrl = url;
          $('qr-title').textContent = `QR code de ${giver}`;
          $('qr-text').textContent = `${giver} scanne ce code avec son téléphone pour voir son tirage.`;
          $('qr-status').textContent = '';
          $('qr-code').replaceChildren(createQrSvg(doc, url, `QR code du tirage de ${giver}`));
          qrDialog.showModal();
        });
        const viewButton = button(`Voir le tirage de ${giver}`, () => {
          $('reveal-title').textContent = giver;
          $('reveal-text').textContent = `${giver} offre un cadeau à ${receiver}.`;
          reveal.showModal();
        });
        item.append(qrButton, viewButton);
        return item;
      }),
    );
    results.hidden = false;
    $('status').textContent = `Tirage effectué pour ${result.length} personnes.`;
    $('results-title').focus();
  });

  const button = (label, onClick) => {
    const element = doc.createElement('button');
    element.type = 'button';
    element.className = 'btn';
    element.textContent = label;
    element.addEventListener('click', onClick);
    return element;
  };

  for (const dialog of [reveal, qrDialog]) {
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
  }
  // Le QR code (donc le tirage) disparaît de la page dès que la boîte se ferme, Échap compris.
  qrDialog.addEventListener('close', () => $('qr-code').replaceChildren());
  $('qr-copy').addEventListener('click', async () => {
    try {
      await clipboard.writeText(copyUrl);
      $('qr-status').textContent = 'Lien copié.';
    } catch {
      $('qr-status').textContent = 'Copie impossible : scannez le QR code.';
    }
  });
}

// Page ouverte par le lien d'un QR code : seulement le tirage de cette personne, à sa demande.
function initTicket(doc, hash) {
  const $ = (id) => doc.getElementById(id);
  hideOrganizer(doc);
  const ticket = readTicket(hash);
  if (ticket === null) {
    $('alert').textContent =
      'Ce lien est incomplet ou abîmé. Demandez son QR code à la personne qui a fait le tirage.';
    $('restart').hidden = false;
    return;
  }
  showTicket(doc, ticket.giver, ticket.receiver);
}

// Page ouverte par le lien d'une salle en direct : le participant s'inscrit, puis reçoit son tirage.
function initRoomLink(doc, { hash, storage, random, loadPeer }) {
  const $ = (id) => doc.getElementById(id);
  hideOrganizer(doc);
  const code = readRoomCode(hash);
  if (code === null) {
    $('alert').textContent = 'Ce lien de salle est incomplet ou abîmé. Demandez-le à l’organisateur.';
    $('restart').hidden = false;
    return;
  }
  initGuest(doc, {
    loadPeer,
    random,
    storage,
    code,
    showTicket: (giver, receiver) => showTicket(doc, giver, receiver),
  });
}

function hideOrganizer(doc) {
  doc.getElementById('organizer').hidden = true;
  doc.getElementById('skip').hidden = true;
}

// Le tirage d'une personne, masqué jusqu'à ce qu'elle le demande.
function showTicket(doc, giver, receiver) {
  const $ = (id) => doc.getElementById(id);
  $('ticket').hidden = false;
  $('ticket-intro').textContent = `Bonjour ${giver}. Personne d'autre que toi ne connaît ton tirage.`;
  const toggle = $('ticket-toggle');
  const result = $('ticket-result');
  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? 'Masquer mon tirage' : 'Voir mon tirage';
    result.hidden = !open;
    result.textContent = open ? `Tu offres un cadeau à ${receiver}.` : '';
  });
  $('ticket-title').focus();
}

function initPreferences(doc, root, storage) {
  const $ = (id) => doc.getElementById(id);

  const theme = readTheme(storage);
  applyTheme(root, theme);

  const pref = readA11y(storage);
  applyA11y(root, pref);
  const dialog = $('prefs-dialog');
  for (const radio of dialog.querySelectorAll('[name="theme"]')) {
    radio.checked = radio.value === theme;
    radio.addEventListener('change', () => {
      saveTheme(storage, radio.value);
      applyTheme(root, radio.value);
    });
  }
  for (const key of A11Y_KEYS) {
    const box = dialog.querySelector(`[data-pref="${key}"]`);
    box.checked = pref[key];
    box.addEventListener('change', () => {
      pref[key] = box.checked;
      saveA11y(storage, pref);
      applyA11y(root, pref);
    });
  }
  $('prefs').addEventListener('click', () => dialog.showModal());
  // Un clic sur le fond (hors de la boîte) ferme le dialogue, comme Échap.
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
}
