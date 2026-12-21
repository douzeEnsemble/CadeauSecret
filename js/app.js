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

  const status = $('status');
  const submitButton = $('draw-submit');
  const redraw = $('redraw-dialog');
  // Un tirage a été montré (QR code ou affichage) : en refaire un le rendrait caduc.
  let shared = false;
  let pending = null;

  const fail = (message, field) => {
    results.hidden = true;
    status.textContent = '';
    alert.textContent = message;
    field.setAttribute('aria-invalid', 'true');
    field.focus();
  };

  const button = (label, onClick, name) => {
    const element = doc.createElement('button');
    element.type = 'button';
    element.className = 'btn';
    element.textContent = label;
    element.setAttribute('aria-label', name);
    element.addEventListener('click', onClick);
    return element;
  };

  // Une ligne par personne : son prénom une fois, puis ses deux façons de voir son tirage.
  const row = (giver, receiver) => {
    const item = doc.createElement('li');
    const name = doc.createElement('span');
    name.className = 'draw-name';
    name.textContent = giver;
    const seen = doc.createElement('span');
    seen.className = 'draw-seen';
    seen.textContent = 'déjà vu';
    seen.hidden = true;
    const markSeen = () => {
      shared = true;
      seen.hidden = false;
    };
    const qrButton = button(
      'QR code',
      () => {
        const url = ticketUrl(baseUrl, giver, receiver);
        copyUrl = url;
        $('qr-title').textContent = `QR code de ${giver}`;
        $('qr-text').textContent = `${giver} scanne ce code avec son téléphone pour voir son tirage.`;
        $('qr-status').textContent = '';
        $('qr-code').replaceChildren(createQrSvg(doc, url, `QR code du tirage de ${giver}`));
        markSeen();
        qrDialog.showModal();
      },
      `QR code de ${giver}`,
    );
    const viewButton = button(
      'Voir',
      () => {
        $('reveal-title').textContent = giver;
        announce(doc, $('reveal-text'), `${giver} offre un cadeau à `, receiver);
        markSeen();
        reveal.showModal();
      },
      `Voir le tirage de ${giver}`,
    );
    viewButton.classList.add('quiet');
    item.append(name, seen, qrButton, viewButton);
    return item;
  };

  const show = (result) => {
    list.replaceChildren(...result.map(([giver, receiver]) => row(giver, receiver)));
    shared = false;
    submitButton.textContent = 'Refaire un tirage';
    $('redraw-hint').hidden = false;
    results.hidden = false;
    status.textContent = `Tirage effectué pour ${result.length} personnes.`;
    $('results-title').focus();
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

    if (shared) {
      pending = result;
      redraw.showModal();
      return;
    }
    show(result);
  });

  $('redraw-confirm').addEventListener('click', () => {
    redraw.close();
    show(pending);
    pending = null;
  });

  for (const dialog of [reveal, qrDialog, redraw]) {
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
      'Ce lien est incomplet ou abîmé. Demande son QR code à la personne qui a fait le tirage.';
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
    $('alert').textContent = 'Ce lien de salle est incomplet ou abîmé. Demande-le à l’organisateur.';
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

// « … offre un cadeau à <Prénom>. » : le prénom tiré ressort, la phrase garde son texte. Le prénom
// est une donnée non fiable : il passe par textContent, jamais par innerHTML (SEC-05).
function announce(doc, target, lead, receiver) {
  const name = doc.createElement('strong');
  name.className = 'receiver';
  name.textContent = receiver;
  const stop = doc.createElement('span');
  stop.className = 'sr-only';
  stop.textContent = '.';
  target.replaceChildren(lead, name, stop);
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
    if (open) announce(doc, result, 'Tu offres un cadeau à ', receiver);
    else result.replaceChildren();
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
