import { describe, expect, it } from 'vitest';
import {
  CODE_ALPHABET,
  CODE_LENGTH,
  MAX_NAME_LENGTH,
  MAX_PARTICIPANTS,
  REJECTIONS,
  TOKEN_LENGTH,
  createRoom,
  isRoomHash,
  newToken,
  parseJoin,
  peerId,
  readRoomCode,
  roomCode,
  roomUrl,
} from '../js/room.js';
import { seeded, sequence } from './fixtures.js';

const token = (n) => String(n).padStart(TOKEN_LENGTH, 'x');
const join = (name, n = name.length) => ({ type: 'join', name, token: token(n) });

describe('code de salle', () => {
  it('compose le code avec l’alphabet lisible, de la première à la dernière lettre', () => {
    expect(roomCode(sequence([0, 0.9999999]))).toBe('A'.concat('9', 'A', '9', 'A', '9'));
    expect(roomCode(seeded(1))).toHaveLength(CODE_LENGTH);
    expect([...roomCode(seeded(2))].every((char) => CODE_ALPHABET.includes(char))).toBe(true);
    expect(CODE_ALPHABET).not.toMatch(/[01OIL]/);
  });

  it('tire un jeton de la longueur attendue', () => {
    expect(newToken(seeded(3))).toHaveLength(TOKEN_LENGTH);
  });

  it('fabrique l’identifiant réseau et le lien', () => {
    expect(peerId('ABC234')).toBe('cadeausecret-ABC234');
    expect(roomUrl('https://x.test/app/', 'ABC234')).toBe('https://x.test/app/#r=ABC234');
  });

  it('reconnaît et lit un lien de salle', () => {
    expect(isRoomHash('#r=ABC234')).toBe(true);
    expect(isRoomHash('#t=ABC234')).toBe(false);
    expect(readRoomCode('#r=ABC234')).toBe('ABC234');
    expect(readRoomCode('#r=abc234')).toBe('ABC234');
  });

  it('refuse un code trop court, trop long ou hors alphabet', () => {
    expect(readRoomCode('#r=ABC23')).toBeNull();
    expect(readRoomCode('#r=ABC2345')).toBeNull();
    expect(readRoomCode('#r=ABC23O')).toBeNull();
    expect(readRoomCode('#r=')).toBeNull();
  });
});

describe('parseJoin', () => {
  it('lit une inscription valide et retire les espaces autour du nom', () => {
    expect(parseJoin({ type: 'join', name: '  Alice ', token: token(1) })).toEqual({ name: 'Alice', token: token(1) });
  });

  it('refuse tout ce qui n’est pas une inscription complète', () => {
    for (const data of [
      null,
      'join',
      42,
      {},
      { type: 'autre', name: 'A', token: token(1) },
      { type: 'join', name: 1, token: token(1) },
      { type: 'join', name: 'A', token: 1 },
      { type: 'join', name: '   ', token: token(1) },
      { type: 'join', name: 'A', token: 'court' },
      { type: 'join', name: 'A', token: `${token(1)}x` },
      { type: 'join', name: 'A', token: Array.from({ length: TOKEN_LENGTH }, () => 'x') },
    ]) {
      expect(parseJoin(data)).toBeNull();
    }
  });

  it('accepte un nom de la longueur maximale et refuse au-delà', () => {
    expect(parseJoin(join('a'.repeat(MAX_NAME_LENGTH), 1))).not.toBeNull();
    expect(parseJoin(join('a'.repeat(MAX_NAME_LENGTH + 1), 1))).toBeNull();
  });
});

describe('salle', () => {
  const fill = (room, names) => names.forEach((name, i) => room.join(`c${i}`, join(name, i + 1)));

  it('inscrit les participants dans l’ordre', () => {
    const room = createRoom(seeded(1));
    expect(room.join('c1', join('Alice', 1))).toEqual([{ type: 'joined', name: 'Alice' }]);
    room.join('c2', join('Bob', 2));
    expect(room.names()).toEqual(['Alice', 'Bob']);
    expect(room.started()).toBe(false);
  });

  it('refuse une inscription invalide', () => {
    const room = createRoom(seeded(1));
    expect(room.join('c1', { type: 'join' })).toEqual([{ type: 'rejected', reason: 'invalid' }]);
    expect(room.names()).toEqual([]);
  });

  it('refuse un prénom déjà pris, casse ignorée, avec un autre jeton', () => {
    const room = createRoom(seeded(1));
    room.join('c1', join('Alice', 1));
    expect(room.join('c2', join('alice', 2))).toEqual([{ type: 'rejected', reason: 'duplicate' }]);
    expect(room.names()).toEqual(['Alice']);
  });

  it('refuse au-delà de la limite et accepte jusqu’à la limite', () => {
    const room = createRoom(seeded(1));
    for (let i = 0; i < MAX_PARTICIPANTS; i += 1) {
      expect(room.join(`c${i}`, join(`P${i}`, i + 1))[0].type).toBe('joined');
    }
    expect(room.join('cx', join('Extra', 999))).toEqual([{ type: 'rejected', reason: 'full' }]);
  });

  it('libère le prénom d’un participant parti avant le tirage', () => {
    const room = createRoom(seeded(1));
    room.join('c1', join('Alice', 1));
    expect(room.leave('c1')).toBe(true);
    expect(room.names()).toEqual([]);
    expect(room.join('c2', join('Alice', 2))[0].type).toBe('joined');
  });

  it('ignore le départ d’une connexion inconnue', () => {
    const room = createRoom(seeded(1));
    expect(room.leave('inconnue')).toBe(false);
  });

  it('reconnecte un participant par son jeton avant le tirage, sans doublon', () => {
    const room = createRoom(seeded(1));
    room.join('c1', join('Alice', 1));
    expect(room.join('c9', join('Alice', 1))).toEqual([{ type: 'joined', name: 'Alice' }]);
    expect(room.names()).toEqual(['Alice']);
    expect(room.leave('c1')).toBe(false);
    expect(room.names()).toEqual(['Alice']);
  });

  describe('tirage', () => {
    it('exige au moins trois participants', () => {
      const room = createRoom(seeded(1));
      fill(room, ['Alice', 'Bob']);
      expect(room.start('')).toEqual({ error: 'Il faut au moins 3 participants.', field: null });
      expect(room.started()).toBe(false);
    });

    it('envoie à chacun son seul tirage', () => {
      const room = createRoom(seeded(1));
      fill(room, ['Alice', 'Bob', 'Chloé', 'Dan']);
      const result = room.start('');
      expect(result.deliveries).toHaveLength(4);
      const receivers = result.deliveries.map(([, message]) => message.receiver);
      expect(new Set(receivers)).toEqual(new Set(['Alice', 'Bob', 'Chloé', 'Dan']));
      result.deliveries.forEach(([connection, message], i) => {
        expect(connection).toBe(`c${i}`);
        expect(message.type).toBe('result');
        expect(message.receiver).not.toBe(room.names()[i]);
      });
      expect(room.started()).toBe(true);
    });

    it('respecte les paires à éviter', () => {
      for (let seed = 1; seed < 20; seed += 1) {
        const room = createRoom(seeded(seed));
        fill(room, ['Alice', 'Bob', 'Chloé', 'Dan']);
        const { deliveries } = room.start('Alice - Bob');
        expect(deliveries[0][1].receiver).not.toBe('Bob');
        expect(deliveries[1][1].receiver).not.toBe('Alice');
      }
    });

    it('signale des paires incomprises sur le champ des paires', () => {
      const room = createRoom(seeded(1));
      fill(room, ['Alice', 'Bob', 'Chloé']);
      expect(room.start('Alice - Zoé')).toEqual({
        field: 'exclusions',
        error:
          'Paires à éviter incomprises : Alice - Zoé. Écrivez « Prénom - Prénom », avec deux participants inscrits.',
      });
      expect(room.started()).toBe(false);
    });

    it('liste toutes les paires incomprises, séparées par un point-virgule', () => {
      const room = createRoom(seeded(1));
      fill(room, ['Alice', 'Bob', 'Chloé']);
      expect(room.start('Alice - Zoé\nBob - Yan').error).toContain('Alice - Zoé ; Bob - Yan.');
    });

    it('signale un tirage impossible sur le champ des paires', () => {
      const room = createRoom(seeded(1));
      fill(room, ['Alice', 'Bob', 'Chloé']);
      expect(room.start('Alice - Bob')).toEqual({
        error: 'Aucun tirage possible avec ces paires à éviter : retirez-en une.',
        field: 'exclusions',
      });
    });

    it('refuse les nouveaux venus après le tirage', () => {
      const room = createRoom(seeded(1));
      fill(room, ['Alice', 'Bob', 'Chloé']);
      room.start('');
      expect(room.join('cx', join('Dan', 99))).toEqual([{ type: 'rejected', reason: 'started' }]);
    });

    it('rend son tirage à qui se reconnecte avec son jeton, et à lui seul', () => {
      const room = createRoom(seeded(1));
      fill(room, ['Alice', 'Bob', 'Chloé']);
      const { deliveries } = room.start('');
      expect(room.leave('c0')).toBe(false);
      expect(room.names()).toEqual(['Alice', 'Bob', 'Chloé']);
      const back = room.join('c9', join('Alice', 1));
      expect(back).toEqual([{ type: 'joined', name: 'Alice' }, deliveries[0][1]]);
      // Quelqu'un qui reprend le prénom avec un autre jeton n'obtient rien.
      expect(room.join('cz', join('Bob', 77))).toEqual([{ type: 'rejected', reason: 'started' }]);
    });
  });

  it('a un message pour chaque motif de refus', () => {
    expect(Object.keys(REJECTIONS).sort()).toEqual(['duplicate', 'full', 'invalid', 'started']);
    expect(REJECTIONS.full).toContain(String(MAX_PARTICIPANTS));
  });
});
