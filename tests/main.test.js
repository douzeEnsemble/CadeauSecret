import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

describe('main', () => {
  it('démarre l’application sur la page avec localStorage et le hasard du navigateur', async () => {
    document.documentElement.innerHTML = readFileSync('index.html', 'utf8');
    const getRandomValues = vi.spyOn(crypto, 'getRandomValues');
    HTMLDialogElement.prototype.showModal = vi.fn();
    await import('../js/main.js');
    document.querySelector('[value="light"]').click();
    expect(localStorage.getItem('cs-theme')).toBe('light');

    document.getElementById('names').value = 'Alice\nBob\nChloé';
    document
      .getElementById('draw-form')
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(document.querySelectorAll('#draws button')).toHaveLength(3);
    expect(getRandomValues).toHaveBeenCalled();
  });
});

describe('monogramme douzeEnsemble', () => {
  it('mène au site et porte un nom accessible', () => {
    const doc = new DOMParser().parseFromString(
      readFileSync('index.html', 'utf8'),
      'text/html',
    );
    const link = doc.querySelector('a.monogram');
    expect(link.getAttribute('href')).toBe('https://www.douzeensemble.fr/');
    expect(link.querySelector('img').getAttribute('alt')).toBe('Site douzeEnsemble');
  });
});
