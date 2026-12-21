import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readTicket } from '../js/ticket.js';

const page = () => {
  document.documentElement.innerHTML = readFileSync('index.html', 'utf8');
  HTMLDialogElement.prototype.showModal = vi.fn();
};

afterEach(() => {
  vi.resetModules();
  history.replaceState(null, '', '/');
});

describe('main', () => {
  it('démarre l’application sur la page avec localStorage, le hasard et le presse-papiers du navigateur', async () => {
    page();
    const writeText = vi.fn().mockResolvedValue();
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const getRandomValues = vi.spyOn(crypto, 'getRandomValues');
    history.replaceState(null, '', '/CadeauSecret/?x=1');
    await import('../js/main.js');
    document.querySelector('[value="light"]').click();
    expect(localStorage.getItem('cs-theme')).toBe('light');

    document.getElementById('names').value = 'Alice\nBob\nChloé';
    document
      .getElementById('draw-form')
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(document.querySelectorAll('#draws li')).toHaveLength(3);
    expect(getRandomValues).toHaveBeenCalled();

    document.querySelector('#draws button').click();
    document.getElementById('qr-copy').click();
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const url = new URL(writeText.mock.calls[0][0]);
    // La base est l'adresse de la page sans la requête ni le fragment.
    expect(`${url.origin}${url.pathname}`).toBe(`${location.origin}/CadeauSecret/`);
    expect(url.search).toBe('');
    expect(readTicket(url.hash).giver).toBe('Alice');
  });

  it('ouvre une salle en direct avec PeerJS chargé par la page', async () => {
    page();
    class Peer {
      constructor(id) {
        this.id = id;
        queueMicrotask(() => this.opened());
      }

      on(type, handler) {
        if (type === 'open') this.opened = handler;
      }
    }
    window.peerjs = { Peer };
    await import('../js/main.js');
    document.getElementById('live-open').click();
    await vi.waitFor(() => expect(document.getElementById('live-room').hidden).toBe(false));
    expect(document.getElementById('live-code').textContent).toMatch(/^[A-Z2-9]{6}$/);
    delete window.peerjs;
  });

  it('affiche le tirage du lien quand la page est ouverte avec un fragment de tirage', async () => {
    page();
    history.replaceState(null, '', '/#t=WyJBbGljZSIsIkJvYiJd');
    await import('../js/main.js');
    expect(document.getElementById('ticket').hidden).toBe(false);
    document.getElementById('ticket-toggle').click();
    expect(document.getElementById('ticket-result').textContent).toBe('Tu offres un cadeau à Bob.');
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
