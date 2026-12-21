import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { init } from '../js/app.js';
import { qrMatrix, qrPath } from '../js/qr.js';
import { readTicket, ticketUrl } from '../js/ticket.js';
import { seeded } from './fixtures.js';

const PAGE = readFileSync('index.html', 'utf8');

const fakeStorage = (initial = {}) => {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
  };
};

let doc;
let storage;

// Le vrai index.html, analysé à chaque test : la page et le code ne peuvent pas diverger.
const BASE = 'https://exemple.test/CadeauSecret/';

function start({ stored = {}, store, random = seeded(42), hash = '', clipboard = { writeText: vi.fn() } } = {}) {
  doc = new DOMParser().parseFromString(PAGE, 'text/html');
  storage = store === undefined ? fakeStorage(stored) : store;
  init(doc, { storage, random, baseUrl: BASE, hash, clipboard });
}

const $ = (id) => doc.getElementById(id);
const fire = (node, type) => node.dispatchEvent(new Event(type, { bubbles: true }));
const click = (node) => node.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const submit = () => $('draw-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
const fill = (names, exclusions = '') => {
  $('names').value = names;
  $('exclusions').value = exclusions;
};
const allButtons = () => [...doc.querySelectorAll('#draws button')];
const buttons = () => allButtons().filter((button) => button.textContent === 'Voir');
const qrButtons = () => allButtons().filter((button) => button.textContent === 'QR code');
const names = (list) => list.map((button) => button.getAttribute('aria-label'));
const saved = () => JSON.parse(storage.data['cs-state']);

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = vi.fn(function showModal() {
    this.setAttribute('open', '');
  });
  HTMLDialogElement.prototype.close = vi.fn(function close() {
    this.removeAttribute('open');
  });
});

describe('saisie mémorisée', () => {
  it('retrouve les listes enregistrées', () => {
    start({ stored: { 'cs-state': JSON.stringify({ names: 'A\nB\nC', exclusions: 'A - B' }) } });
    expect($('names').value).toBe('A\nB\nC');
    expect($('exclusions').value).toBe('A - B');
  });

  it('démarre vide sans stockage', () => {
    start({ store: null });
    expect($('names').value).toBe('');
    expect($('exclusions').value).toBe('');
  });

  it('enregistre la saisie à chaque tirage, même refusé, jamais le résultat', () => {
    start();
    fill('A\nB', 'A - B');
    submit();
    expect(saved()).toEqual({ names: 'A\nB', exclusions: 'A - B' });
    fill('A\nB\nC');
    submit();
    expect(saved()).toEqual({ names: 'A\nB\nC', exclusions: '' });
    expect(Object.keys(storage.data)).toEqual(['cs-state']);
  });
});

describe('tirage', () => {
  it('annule l’envoi natif du formulaire', () => {
    start();
    fill('A\nB\nC');
    const event = new Event('submit', { bubbles: true, cancelable: true });
    $('draw-form').dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  it('affiche un bouton par participant, dans l’ordre, et annonce le tirage', () => {
    start();
    const focus = vi.spyOn($('results-title'), 'focus');
    fill('Alice\nBob\nChloé\n');
    expect($('results').hidden).toBe(true);
    submit();
    expect($('results').hidden).toBe(false);
    expect(names(buttons())).toEqual([
      'Voir le tirage de Alice',
      'Voir le tirage de Bob',
      'Voir le tirage de Chloé',
    ]);
    expect(buttons().every((button) => button.type === 'button' && button.classList.contains('btn'))).toBe(true);
    expect($('status').textContent).toBe('Tirage effectué pour 3 personnes.');
    expect($('alert').textContent).toBe('');
    expect(focus).toHaveBeenCalledTimes(1);
  });

  it('ne laisse aucun receveur dans la page', () => {
    start();
    fill('Alice\nBob\nChloé');
    submit();
    const html = $('results').outerHTML;
    expect(html).not.toContain('offre');
    expect(html.match(/<li>/g)).toHaveLength(3);
  });

  it('un clic sur un bouton ouvre la boîte avec le tirage de cette personne seulement', () => {
    start();
    fill('Alice\nBob\nChloé');
    submit();
    const [first, second] = buttons();
    click(first);
    expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalledTimes(1);
    expect($('reveal-dialog').hasAttribute('open')).toBe(true);
    expect($('reveal-title').textContent).toBe('Alice');
    const alice = $('reveal-text').textContent;
    expect(alice).toMatch(/^Tu offres un cadeau à (Bob|Chloé)\.$/);
    click(second);
    expect($('reveal-title').textContent).toBe('Bob');
    expect($('reveal-text').textContent).toMatch(/^Tu offres un cadeau à (Alice|Chloé)\.$/);
  });

  it('chaque participant reçoit une seule fois et personne ne se tire', () => {
    start();
    fill('Alice\nBob\nChloé\nDavid');
    submit();
    const receivers = buttons().map((button) => {
      click(button);
      const giver = $('reveal-title').textContent;
      const receiver = $('reveal-text').querySelector('.receiver').textContent;
      expect(receiver).not.toBe(giver);
      return receiver;
    });
    expect(receivers.toSorted()).toEqual(['Alice', 'Bob', 'Chloé', 'David']);
  });

  it('respecte les paires à éviter, dans les deux sens', () => {
    for (let seed = 1; seed <= 30; seed += 1) {
      start({ random: seeded(seed) });
      fill('A\nB\nC\nD', 'A - B');
      submit();
      const receivers = buttons().map((button) => {
        click(button);
        return $('reveal-text').querySelector('.receiver').textContent;
      });
      expect(receivers[0]).not.toBe('B');
      expect(receivers[1]).not.toBe('A');
    }
  });

  it('un nouveau tirage remplace le précédent', () => {
    start();
    fill('A\nB\nC');
    submit();
    fill('D\nE\nF\nG');
    submit();
    expect(names(buttons())).toEqual([
      'Voir le tirage de D',
      'Voir le tirage de E',
      'Voir le tirage de F',
      'Voir le tirage de G',
    ]);
  });

  it('un clic sur le fond ferme la boîte du tirage, un clic dedans non', () => {
    start();
    fill('A\nB\nC');
    submit();
    click(buttons()[0]);
    click($('reveal-text'));
    expect(HTMLDialogElement.prototype.close).not.toHaveBeenCalled();
    click($('reveal-dialog'));
    expect(HTMLDialogElement.prototype.close).toHaveBeenCalledTimes(1);
    expect($('reveal-dialog').hasAttribute('open')).toBe(false);
  });
});

describe('erreurs', () => {
  const hasError = () => ({
    names: $('names').getAttribute('aria-invalid') === 'true',
    exclusions: $('exclusions').getAttribute('aria-invalid') === 'true',
  });

  it('refuse une liste trop courte, signale le champ et lui rend le focus', () => {
    start();
    const focus = vi.spyOn($('names'), 'focus');
    fill('A\nB');
    submit();
    expect($('alert').textContent).toBe('Il faut au moins 3 participants.');
    expect(hasError()).toEqual({ names: true, exclusions: false });
    expect(focus).toHaveBeenCalledTimes(1);
    expect($('results').hidden).toBe(true);
    expect($('names').value).toBe('A\nB');
  });

  it('refuse les doublons', () => {
    start();
    fill('A\nB\na');
    submit();
    expect($('alert').textContent).toContain('Ces noms sont en double : a.');
    expect(hasError().names).toBe(true);
  });

  it('refuse une paire incomprise et signale le champ des paires', () => {
    start();
    const focus = vi.spyOn($('exclusions'), 'focus');
    fill('A\nB\nC', 'A - Z\nB');
    submit();
    expect($('alert').textContent).toBe(
      'Paires à éviter incomprises : A - Z ; B. Écrivez « Prénom - Prénom », avec deux participants de la liste.',
    );
    expect(hasError()).toEqual({ names: false, exclusions: true });
    expect(focus).toHaveBeenCalledTimes(1);
    expect($('results').hidden).toBe(true);
  });

  it('refuse des paires qui rendent le tirage impossible', () => {
    start();
    fill('A\nB\nC', 'A - B\nA - C');
    submit();
    expect($('alert').textContent).toBe('Aucun tirage possible avec ces paires à éviter : retirez-en une.');
    expect(hasError().exclusions).toBe(true);
    expect($('results').hidden).toBe(true);
  });

  it('efface l’erreur et masque l’ancien résultat quand la saisie devient invalide', () => {
    start();
    fill('A\nB\nC');
    submit();
    expect($('results').hidden).toBe(false);
    fill('A\nB');
    submit();
    expect($('results').hidden).toBe(true);
    fill('A\nB\nC');
    submit();
    expect($('alert').textContent).toBe('');
    expect(hasError()).toEqual({ names: false, exclusions: false });
    expect($('results').hidden).toBe(false);
  });

  it('retire le signalement des paires une fois la saisie corrigée', () => {
    start();
    fill('A\nB\nC', 'A - Z');
    submit();
    expect(hasError().exclusions).toBe(true);
    fill('A\nB\nC\nD', 'A - B');
    submit();
    expect(hasError()).toEqual({ names: false, exclusions: false });
  });

  it('retire le signalement d’un champ quand l’autre devient fautif', () => {
    start();
    fill('A\nB');
    submit();
    fill('A\nB\nC', 'A - Z');
    submit();
    expect(hasError()).toEqual({ names: false, exclusions: true });
  });
});

describe('le prénom tiré ressort', () => {
  it('le met dans un élément à part, sans changer le texte de la phrase', () => {
    start();
    fill('Alice\nBob\nChloé');
    submit();
    click(buttons()[0]);
    const receiver = $('reveal-text').querySelector('.receiver');
    expect(receiver.tagName).toBe('STRONG');
    expect($('reveal-text').textContent).toBe(`Tu offres un cadeau à ${receiver.textContent}.`);
    expect($('reveal-text').querySelector('.sr-only').textContent).toBe('.');
  });

  it('traite un prénom lu dans un lien comme du texte, jamais comme du HTML', () => {
    start({ hash: ticketUrl(BASE, 'Alice', '<img src=x onerror=alert(1)>').slice(BASE.length) });
    click($('ticket-toggle'));
    expect($('ticket-result').querySelector('.receiver').textContent).toBe('<img src=x onerror=alert(1)>');
    expect($('ticket-result').querySelector('img')).toBeNull();
  });
});

describe('statut après une erreur', () => {
  it('retire « Tirage effectué » quand le tirage suivant est refusé', () => {
    start();
    fill('A\nB\nC');
    submit();
    expect($('status').textContent).toBe('Tirage effectué pour 3 personnes.');
    fill('A\nB');
    submit();
    expect($('status').textContent).toBe('');
    expect($('alert').textContent).not.toBe('');
  });
});

describe('une ligne par personne', () => {
  it('affiche le prénom une fois, puis « QR code » et « Voir », nommés pour les lecteurs d’écran', () => {
    start();
    fill('Alice\nBob\nChloé');
    submit();
    const [first] = doc.querySelectorAll('#draws li');
    expect(first.querySelector('.draw-name').textContent).toBe('Alice');
    expect([...first.querySelectorAll('button')].map((button) => button.textContent)).toEqual(['QR code', 'Voir']);
    expect(first.querySelector('.quiet').textContent).toBe('Voir');
    expect(first.querySelector('.draw-seen').hidden).toBe(true);
  });

  it('marque « déjà vu » une personne dont le tirage a été montré, par QR code ou par affichage', () => {
    start();
    fill('Alice\nBob\nChloé');
    submit();
    const seen = [...doc.querySelectorAll('.draw-seen')];
    click(qrButtons()[0]);
    click(buttons()[1]);
    expect(seen.map((mark) => mark.hidden)).toEqual([false, false, true]);
    expect(seen[0].textContent).toBe('déjà vu');
  });
});

describe('refaire un tirage', () => {
  it('propose « Refaire un tirage » et prévient que les QR codes montrés seront caducs', () => {
    start();
    expect($('draw-submit').textContent).toBe('Tirer au sort');
    expect($('redraw-hint').hidden).toBe(true);
    fill('A\nB\nC');
    submit();
    expect($('draw-submit').textContent).toBe('Refaire un tirage');
    expect($('redraw-hint').hidden).toBe(false);
  });

  it('refait le tirage sans question tant que personne n’a rien vu', () => {
    start();
    fill('A\nB\nC');
    submit();
    fill('D\nE\nF');
    submit();
    expect($('redraw-dialog').hasAttribute('open')).toBe(false);
    expect(names(buttons())).toEqual(['Voir le tirage de D', 'Voir le tirage de E', 'Voir le tirage de F']);
  });

  it('demande confirmation quand un tirage a été montré, et garde l’ancien si on refuse', () => {
    start();
    fill('A\nB\nC');
    submit();
    click(qrButtons()[0]);
    fill('D\nE\nF');
    submit();
    expect($('redraw-dialog').hasAttribute('open')).toBe(true);
    expect(names(buttons())).toEqual(['Voir le tirage de A', 'Voir le tirage de B', 'Voir le tirage de C']);
    $('redraw-dialog').dispatchEvent(new Event('close'));
    expect(names(buttons())).toEqual(['Voir le tirage de A', 'Voir le tirage de B', 'Voir le tirage de C']);
  });

  it('refait le tirage à la confirmation, avec la liste saisie, et repart sans rien de montré', () => {
    start();
    fill('A\nB\nC');
    submit();
    click(buttons()[0]);
    fill('D\nE\nF\nG');
    submit();
    click($('redraw-confirm'));
    expect($('redraw-dialog').hasAttribute('open')).toBe(false);
    expect(names(buttons())).toEqual([
      'Voir le tirage de D',
      'Voir le tirage de E',
      'Voir le tirage de F',
      'Voir le tirage de G',
    ]);
    expect($('status').textContent).toBe('Tirage effectué pour 4 personnes.');
    fill('H\nI\nJ');
    submit();
    expect($('redraw-dialog').hasAttribute('open')).toBe(false);
    expect(names(buttons())).toHaveLength(3);
  });

  it('un clic sur le fond de la boîte la ferme', () => {
    start();
    fill('A\nB\nC');
    submit();
    click(buttons()[0]);
    submit();
    click($('redraw-dialog'));
    expect($('redraw-dialog').hasAttribute('open')).toBe(false);
  });

  it('redemande encore si le tirage suivant a échoué entre-temps', () => {
    start();
    fill('A\nB\nC');
    submit();
    click(buttons()[0]);
    fill('A\nB');
    submit();
    fill('A\nB\nC\nD');
    submit();
    expect($('redraw-dialog').hasAttribute('open')).toBe(true);
  });
});

describe('QR code de chaque participant', () => {
  const draws = (names = 'Alice\nBob\nChloé\nDavid') => {
    start();
    fill(names);
    submit();
  };
  const receiverOf = (index) => {
    click(buttons()[index]);
    return $('reveal-text').querySelector('.receiver').textContent;
  };

  it('propose, pour chaque personne, un bouton « QR code de … » à côté de « Voir le tirage de … »', () => {
    draws('Alice\nBob\nChloé');
    expect(names(qrButtons())).toEqual([
      'QR code de Alice',
      'QR code de Bob',
      'QR code de Chloé',
    ]);
    expect([...doc.querySelectorAll('#draws li')].map((item) => item.querySelectorAll('button').length)).toEqual([2, 2, 2]);
    expect(allButtons().every((button) => button.type === 'button' && button.classList.contains('btn'))).toBe(true);
    expect(doc.querySelector('#draws li').querySelector('button').textContent).toBe('QR code');
  });

  it('ouvre la boîte avec le QR code du lien de cette personne', () => {
    draws();
    const receiver = receiverOf(0);
    click(qrButtons()[0]);
    expect($('qr-dialog').hasAttribute('open')).toBe(true);
    expect($('qr-title').textContent).toBe('QR code de Alice');
    expect($('qr-text').textContent).toBe('Alice scanne ce code avec son téléphone pour voir son tirage.');
    expect($('qr-status').textContent).toBe('');
    const svg = $('qr-code').querySelector('svg');
    expect($('qr-code').children).toHaveLength(1);
    expect(svg.getAttribute('aria-label')).toBe('QR code du tirage de Alice');
    const url = ticketUrl(BASE, 'Alice', receiver);
    expect(svg.querySelector('path').getAttribute('d')).toBe(qrPath(qrMatrix(url)));
  });

  it('chaque QR code porte le tirage de sa personne, et seulement le sien', () => {
    draws();
    const urls = [0, 1, 2, 3].map((index) => {
      click(qrButtons()[index]);
      return $('qr-code').querySelector('path').getAttribute('d');
    });
    expect(new Set(urls).size).toBe(4);
  });

  it('remplace le QR code précédent à chaque ouverture', () => {
    draws();
    click(qrButtons()[0]);
    click(qrButtons()[1]);
    expect($('qr-code').children).toHaveLength(1);
    expect($('qr-title').textContent).toBe('QR code de Bob');
  });

  it('copie le lien du participant', async () => {
    const clipboard = { writeText: vi.fn().mockResolvedValue() };
    start({ clipboard });
    fill('Alice\nBob\nChloé\nDavid');
    submit();
    const receiver = receiverOf(1);
    click(qrButtons()[1]);
    click($('qr-copy'));
    await vi.waitFor(() => expect($('qr-status').textContent).toBe('Lien copié.'));
    const url = clipboard.writeText.mock.calls[0][0];
    expect(url).toBe(ticketUrl(BASE, 'Bob', receiver));
    expect(readTicket(new URL(url).hash)).toEqual({ giver: 'Bob', receiver });
  });

  it('dit quand la copie est impossible', async () => {
    start({ clipboard: { writeText: vi.fn().mockRejectedValue(new Error('refusé')) } });
    fill('Alice\nBob\nChloé');
    submit();
    click(qrButtons()[0]);
    click($('qr-copy'));
    await vi.waitFor(() =>
      expect($('qr-status').textContent).toBe('Copie impossible : scannez le QR code.'),
    );
  });

  it('dit aussi la copie impossible quand le navigateur n’a pas de presse-papiers', async () => {
    start({ clipboard: null });
    fill('Alice\nBob\nChloé');
    submit();
    click(qrButtons()[0]);
    click($('qr-copy'));
    await vi.waitFor(() =>
      expect($('qr-status').textContent).toBe('Copie impossible : scannez le QR code.'),
    );
  });

  it('retire le QR code de la page à la fermeture de la boîte', () => {
    draws();
    click(qrButtons()[0]);
    expect($('qr-code').children).toHaveLength(1);
    $('qr-dialog').dispatchEvent(new Event('close'));
    expect($('qr-code').children).toHaveLength(0);
  });

  it('un clic sur le fond ferme la boîte du QR code, un clic dedans non', () => {
    draws();
    click(qrButtons()[0]);
    click($('qr-title'));
    expect(HTMLDialogElement.prototype.close).not.toHaveBeenCalled();
    click($('qr-dialog'));
    expect(HTMLDialogElement.prototype.close).toHaveBeenCalledTimes(1);
  });

  it('ne laisse aucun lien ni QR code dans la page tant qu’on n’en demande pas', () => {
    draws();
    expect(doc.body.innerHTML).not.toContain('#t=');
    expect(doc.querySelector('svg')).toBeNull();
    expect($('results').outerHTML).not.toContain('t=');
    expect($('qr-code').children).toHaveLength(0);
  });
});

describe('page ouverte par le lien d’un participant', () => {
  const ticket = (giver = 'Alice', receiver = 'Bob') => ticketUrl('', giver, receiver);

  it('affiche seulement l’espace de cette personne, sans révéler le tirage', () => {
    start({ hash: ticket('Alice', 'Zorglub') });
    expect($('organizer').hidden).toBe(true);
    expect($('skip').hidden).toBe(true);
    expect($('ticket').hidden).toBe(false);
    expect($('restart').hidden).toBe(true);
    expect($('alert').textContent).toBe('');
    expect($('ticket-intro').textContent).toBe('Bonjour Alice. Personne d’autre que toi ne connaît ton tirage.'.replace('’', "'"));
    expect($('ticket-toggle').getAttribute('aria-expanded')).toBe('false');
    expect($('ticket-toggle').textContent).toBe('Voir mon tirage');
    expect($('ticket-result').hidden).toBe(true);
    expect(doc.body.textContent.replace(/\s+/g, ' ')).not.toContain('Zorglub');
  });

  it('révèle le tirage à la demande, puis le masque', () => {
    start({ hash: ticket('Chloé', 'Jean-Paul') });
    click($('ticket-toggle'));
    expect($('ticket-toggle').getAttribute('aria-expanded')).toBe('true');
    expect($('ticket-toggle').textContent).toBe('Masquer mon tirage');
    expect($('ticket-result').hidden).toBe(false);
    expect($('ticket-result').textContent).toBe('Tu offres un cadeau à Jean-Paul.');
    click($('ticket-toggle'));
    expect($('ticket-toggle').getAttribute('aria-expanded')).toBe('false');
    expect($('ticket-toggle').textContent).toBe('Voir mon tirage');
    expect($('ticket-result').hidden).toBe(true);
    expect($('ticket-result').textContent).toBe('');
    click($('ticket-toggle'));
    expect($('ticket-result').textContent).toBe('Tu offres un cadeau à Jean-Paul.');
  });

  it('donne le focus au titre', () => {
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    start({ hash: ticket() });
    expect(focus).toHaveBeenCalledTimes(1);
    expect(focus.mock.contexts[0].id).toBe('ticket-title');
    focus.mockRestore();
  });

  it('n’active ni le tirage ni la saisie mémorisée', () => {
    start({ hash: ticket(), stored: { 'cs-state': JSON.stringify({ names: 'A\nB\nC', exclusions: '' }) } });
    expect($('names').value).toBe('');
    fill('A\nB\nC');
    submit();
    expect($('results').hidden).toBe(true);
    expect(storage.data['cs-state']).toContain('"names":"A\\nB\\nC","exclusions":""');
    expect(Object.keys(storage.data)).toEqual(['cs-state']);
  });

  it('garde le thème et les réglages d’accessibilité', () => {
    start({ hash: ticket(), stored: { 'cs-theme': 'dark' } });
    expect(doc.documentElement.getAttribute('data-theme')).toBe('dark');
    const light = doc.querySelector('[name="theme"][value="light"]');
    light.checked = true;
    fire(light, 'change');
    expect(storage.data['cs-theme']).toBe('light');
  });

  it('refuse un lien abîmé avec une alerte et un moyen de recommencer', () => {
    for (const hash of ['#t=', '#t=***', '#t=bm9uIGpzb24']) {
      start({ hash });
      expect($('alert').textContent).toBe(
        'Ce lien est incomplet ou abîmé. Demande son QR code à la personne qui a fait le tirage.',
      );
      expect($('restart').hidden).toBe(false);
      expect($('ticket').hidden).toBe(true);
      expect($('organizer').hidden).toBe(true);
      expect($('skip').hidden).toBe(true);
    }
  });

  it('ignore un fragment qui n’est pas un lien de tirage', () => {
    start({ hash: '#haut', stored: { 'cs-state': JSON.stringify({ names: 'A\nB\nC', exclusions: '' }) } });
    expect($('organizer').hidden).toBe(false);
    expect($('skip').hidden).toBe(false);
    expect($('ticket').hidden).toBe(true);
    expect($('names').value).toBe('A\nB\nC');
  });
});

describe('thème', () => {
  const radio = (value) => $('prefs-dialog').querySelector(`[value="${value}"]`);

  it('chaque choix s’applique tout de suite et s’enregistre', () => {
    start();
    expect(radio('system').checked).toBe(true);
    expect(doc.documentElement.hasAttribute('data-theme')).toBe(false);
    for (const value of ['light', 'dark']) {
      click(radio(value));
      expect(doc.documentElement.getAttribute('data-theme')).toBe(value);
      expect(storage.data['cs-theme']).toBe(value);
    }
    click(radio('system'));
    expect(doc.documentElement.hasAttribute('data-theme')).toBe(false);
    expect(storage.data['cs-theme']).toBe('system');
  });

  it('retrouve le thème enregistré', () => {
    start({ stored: { 'cs-theme': 'dark' } });
    expect(radio('dark').checked).toBe(true);
    expect(doc.documentElement.getAttribute('data-theme')).toBe('dark');
  });
});

describe('réglages', () => {
  const boxes = () =>
    Object.fromEntries(
      [...$('prefs-dialog').querySelectorAll('[data-pref]')].map((input) => [
        input.dataset.pref,
        input.checked,
      ]),
    );

  it('le bouton ouvre la boîte de dialogue', () => {
    start();
    click($('prefs'));
    expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalledTimes(1);
    expect($('prefs-dialog').hasAttribute('open')).toBe(true);
  });

  it('un clic sur le fond ferme la boîte, un clic dedans non', () => {
    start();
    click($('prefs'));
    click($('prefs-dialog').querySelector('h2'));
    expect(HTMLDialogElement.prototype.close).not.toHaveBeenCalled();
    click($('prefs-dialog'));
    expect(HTMLDialogElement.prototype.close).toHaveBeenCalledTimes(1);
    expect($('prefs-dialog').hasAttribute('open')).toBe(false);
  });

  it('tout est désactivé par défaut', () => {
    start();
    expect(boxes()).toEqual({
      largeText: false,
      highContrast: false,
      reduceMotion: false,
    });
    expect(doc.documentElement.getAttributeNames()).toEqual(['lang']);
  });

  it('chaque case applique son réglage tout de suite et l’enregistre', () => {
    start();
    const input = (key) => $('prefs-dialog').querySelector(`[data-pref="${key}"]`);
    input('largeText').checked = true;
    fire(input('largeText'), 'change');
    expect(doc.documentElement.hasAttribute('data-large-text')).toBe(true);
    input('highContrast').checked = true;
    fire(input('highContrast'), 'change');
    input('reduceMotion').checked = true;
    fire(input('reduceMotion'), 'change');
    expect(doc.documentElement.hasAttribute('data-high-contrast')).toBe(true);
    expect(doc.documentElement.hasAttribute('data-reduce-motion')).toBe(true);
    expect(JSON.parse(storage.data['cs-a11y'])).toEqual({
      largeText: true,
      highContrast: true,
      reduceMotion: true,
    });
    input('largeText').checked = false;
    fire(input('largeText'), 'change');
    expect(doc.documentElement.hasAttribute('data-large-text')).toBe(false);
    expect(JSON.parse(storage.data['cs-a11y']).largeText).toBe(false);
  });

  it('retrouve les réglages enregistrés', () => {
    start({
      stored: {
        'cs-a11y': JSON.stringify({ highContrast: true, reduceMotion: true }),
      },
    });
    expect(boxes()).toEqual({
      largeText: false,
      highContrast: true,
      reduceMotion: true,
    });
    expect(doc.documentElement.hasAttribute('data-high-contrast')).toBe(true);
    expect(doc.documentElement.hasAttribute('data-large-text')).toBe(false);
  });
});
