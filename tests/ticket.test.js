import { describe, expect, it } from 'vitest';
import { TICKET_PREFIX, isTicketHash, readTicket, ticketUrl } from '../js/ticket.js';

const BASE = 'https://exemple.test/CadeauSecret/';

describe('ticketUrl', () => {
  it('place le tirage dans le fragment, en base64 « URL » de [donneur, receveur]', () => {
    expect(TICKET_PREFIX).toBe('#t=');
    expect(ticketUrl(BASE, 'Alice', 'Bob')).toBe(`${BASE}#t=WyJBbGljZSIsIkJvYiJd`);
  });

  it('n’emploie ni +, ni /, ni = (adresse sûre) même avec des accents', () => {
    const url = ticketUrl(BASE, 'Zoé ??>>', 'Chloé ~~~');
    expect(url.slice(BASE.length + TICKET_PREFIX.length)).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(url).toContain('-');
  });

  it('ne contient que le tirage de cette personne', () => {
    expect(ticketUrl(BASE, 'Alice', 'Bob')).not.toContain('Chloé');
  });
});

describe('isTicketHash', () => {
  it('reconnaît un lien de tirage, valide ou non', () => {
    expect(isTicketHash('#t=abc')).toBe(true);
    expect(isTicketHash('#t=')).toBe(true);
    expect(isTicketHash('')).toBe(false);
    expect(isTicketHash('#haut')).toBe(false);
    expect(isTicketHash('t=abc')).toBe(false);
  });
});

describe('readTicket', () => {
  const hashOf = (giver, receiver) => ticketUrl('', giver, receiver);

  it('relit le donneur et le receveur', () => {
    expect(readTicket(hashOf('Alice', 'Bob'))).toEqual({ giver: 'Alice', receiver: 'Bob' });
  });

  it('relit les accents, les espaces, les tirets et les caractères hors latin', () => {
    for (const [giver, receiver] of [
      ['Chloé', 'Jean-Paul'],
      ['Anne Marie', 'Zoé ??>>'],
      ['李雷', '😀 Élodie'],
    ]) {
      expect(readTicket(hashOf(giver, receiver))).toEqual({ giver, receiver });
    }
  });

  it('refuse un lien abîmé : base64 invalide, UTF-8 invalide, JSON invalide', () => {
    expect(readTicket('#t=')).toBeNull();
    expect(readTicket('#t=***')).toBeNull();
    expect(readTicket('#t=_w')).toBeNull(); // octet 0xFF : UTF-8 invalide
    expect(readTicket('#t=bm9uIGpzb24')).toBeNull(); // « non json »
    // Un octet invalide dans un JSON par ailleurs valide ne doit pas devenir un nom tronqué.
    expect(readTicket(`#t=${btoa('["\xFF","B"]')}`)).toBeNull();
  });

  it('refuse un JSON qui n’est pas [donneur, receveur]', () => {
    const hash = (value) => `#t=${btoa(JSON.stringify(value))}`;
    expect(readTicket(hash('Alice'))).toBeNull();
    expect(readTicket(hash({ a: 1 }))).toBeNull();
    expect(readTicket(hash(['Alice']))).toBeNull();
    expect(readTicket(hash(['A', 'B', 'C']))).toBeNull();
    expect(readTicket(hash(['A', 2]))).toBeNull();
    expect(readTicket(hash([1, 'B']))).toBeNull();
    expect(readTicket(hash(['', 'B']))).toBeNull();
    expect(readTicket(hash(['A', '']))).toBeNull();
    expect(readTicket(hash(['A', 'B']))).toEqual({ giver: 'A', receiver: 'B' });
  });
});
