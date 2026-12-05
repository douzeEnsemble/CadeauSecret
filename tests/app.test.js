import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { init } from '../js/app.js';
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
function start({ stored = {}, store, random = seeded(42) } = {}) {
  doc = new DOMParser().parseFromString(PAGE, 'text/html');
  storage = store === undefined ? fakeStorage(stored) : store;
  init(doc, { storage, random });
}

const $ = (id) => doc.getElementById(id);
const fire = (node, type) => node.dispatchEvent(new Event(type, { bubbles: true }));
const click = (node) => node.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const submit = () => $('draw-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
const fill = (names, exclusions = '') => {
  $('names').value = names;
  $('exclusions').value = exclusions;
};
const buttons = () => [...doc.querySelectorAll('#draws button')];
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
    expect(buttons().map((button) => button.textContent)).toEqual([
      'Voir le tirage de Alice',
      'Voir le tirage de Bob',
      'Voir le tirage de Chloé',
    ]);
    expect(buttons().every((button) => button.type === 'button' && button.className === 'btn')).toBe(true);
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
    expect(alice).toMatch(/^Alice offre un cadeau à (Bob|Chloé)\.$/);
    click(second);
    expect($('reveal-title').textContent).toBe('Bob');
    expect($('reveal-text').textContent).toMatch(/^Bob offre un cadeau à (Alice|Chloé)\.$/);
  });

  it('chaque participant reçoit une seule fois et personne ne se tire', () => {
    start();
    fill('Alice\nBob\nChloé\nDavid');
    submit();
    const receivers = buttons().map((button) => {
      click(button);
      const [giver, receiver] = $('reveal-text').textContent.slice(0, -1).split(' offre un cadeau à ');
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
      const texts = buttons().map((button) => {
        click(button);
        return $('reveal-text').textContent;
      });
      expect(texts[0]).not.toBe('A offre un cadeau à B.');
      expect(texts[1]).not.toBe('B offre un cadeau à A.');
    }
  });

  it('un nouveau tirage remplace le précédent', () => {
    start();
    fill('A\nB\nC');
    submit();
    fill('D\nE\nF\nG');
    submit();
    expect(buttons().map((button) => button.textContent)).toEqual([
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

describe('thème', () => {
  it('le bouton fait tourner Auto, Clair, Sombre', () => {
    start();
    const button = $('theme');
    expect(button.getAttribute('aria-label')).toBe('Thème : Auto');
    expect(button.dataset.theme).toBe('system');
    expect(doc.documentElement.hasAttribute('data-theme')).toBe(false);
    click(button);
    expect(button.getAttribute('aria-label')).toBe('Thème : Clair');
    expect(button.dataset.theme).toBe('light');
    expect(doc.documentElement.getAttribute('data-theme')).toBe('light');
    expect(storage.data['cs-theme']).toBe('light');
    click(button);
    expect(button.getAttribute('aria-label')).toBe('Thème : Sombre');
    expect(doc.documentElement.getAttribute('data-theme')).toBe('dark');
    click(button);
    expect(button.getAttribute('aria-label')).toBe('Thème : Auto');
    expect(doc.documentElement.hasAttribute('data-theme')).toBe(false);
    expect(storage.data['cs-theme']).toBe('system');
  });

  it('retrouve le thème enregistré', () => {
    start({ stored: { 'cs-theme': 'dark' } });
    expect($('theme').getAttribute('aria-label')).toBe('Thème : Sombre');
    expect(doc.documentElement.getAttribute('data-theme')).toBe('dark');
  });
});

describe('accessibilité', () => {
  const boxes = () =>
    Object.fromEntries(
      [...$('a11y-dialog').querySelectorAll('[data-pref]')].map((input) => [
        input.dataset.pref,
        input.checked,
      ]),
    );

  it('le bouton ouvre la boîte de dialogue', () => {
    start();
    click($('a11y'));
    expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalledTimes(1);
    expect($('a11y-dialog').hasAttribute('open')).toBe(true);
  });

  it('un clic sur le fond ferme la boîte, un clic dedans non', () => {
    start();
    click($('a11y'));
    click($('a11y-dialog').querySelector('h2'));
    expect(HTMLDialogElement.prototype.close).not.toHaveBeenCalled();
    click($('a11y-dialog'));
    expect(HTMLDialogElement.prototype.close).toHaveBeenCalledTimes(1);
    expect($('a11y-dialog').hasAttribute('open')).toBe(false);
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
    const input = (key) => $('a11y-dialog').querySelector(`[data-pref="${key}"]`);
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
