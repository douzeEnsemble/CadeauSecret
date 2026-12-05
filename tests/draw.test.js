import { describe, expect, it } from 'vitest';
import { draw, shuffle } from '../js/draw.js';
import { seeded, sequence } from './fixtures.js';

const NAMES = ['Alice', 'Bob', 'Chloé', 'David', 'Emma', 'Farid'];

describe('shuffle', () => {
  it('trie les éléments d’après les clés tirées, sans toucher à la liste d’origine', () => {
    const list = ['a', 'b', 'c'];
    expect(shuffle(list, sequence([0.9, 0.1, 0.5]))).toEqual(['b', 'c', 'a']);
    expect(list).toEqual(['a', 'b', 'c']);
  });

  it('garde toutes les valeurs', () => {
    expect(shuffle(NAMES, seeded(1)).toSorted()).toEqual(NAMES.toSorted());
  });
});

describe('draw', () => {
  it('fait offrir chacun à une autre personne, chacun recevant une fois', () => {
    for (let seed = 1; seed <= 50; seed += 1) {
      const result = draw(NAMES, [], seeded(seed));
      expect(result.map(([giver]) => giver)).toEqual(NAMES);
      expect(result.map(([, receiver]) => receiver).toSorted()).toEqual(NAMES.toSorted());
      for (const [giver, receiver] of result) expect(receiver).not.toBe(giver);
    }
  });

  it('ne tire jamais une paire interdite, dans le sens interdit seulement', () => {
    const forbidden = [
      ['Alice', 'Bob'],
      ['Bob', 'Alice'],
    ];
    for (let seed = 1; seed <= 50; seed += 1) {
      const gives = new Map(draw(NAMES, forbidden, seeded(seed)));
      expect(gives.get('Alice')).not.toBe('Bob');
      expect(gives.get('Bob')).not.toBe('Alice');
    }
    // A ne peut pas offrir à B : A→C, puis B→A et C→B sont les seuls tirages complets.
    for (let seed = 1; seed <= 20; seed += 1) {
      expect(draw(['A', 'B', 'C'], [['A', 'B']], seeded(seed))).toEqual([
        ['A', 'C'],
        ['B', 'A'],
        ['C', 'B'],
      ]);
    }
  });

  it('rejoue le même tirage avec le même hasard et en change avec un autre', () => {
    expect(draw(NAMES, [], seeded(7))).toEqual(draw(NAMES, [], seeded(7)));
    const results = new Set();
    for (let seed = 1; seed <= 30; seed += 1) results.add(JSON.stringify(draw(NAMES, [], seeded(seed))));
    expect(results.size).toBeGreaterThan(5);
  });

  it('reprend un receveur déjà attribué quand le tirage en cours bloquerait', () => {
    // B ne peut pas offrir à A : B→C est forcé, donc A→B et C→A. Quand A tire C en premier,
    // B ne trouve rien tant que A n'est pas déplacée vers B (chemin augmentant).
    for (let seed = 1; seed <= 50; seed += 1) {
      expect(draw(['A', 'B', 'C'], [['B', 'A']], seeded(seed))).toEqual([
        ['A', 'B'],
        ['B', 'C'],
        ['C', 'A'],
      ]);
    }
  });

  it('renvoie null quand aucun tirage n’existe', () => {
    // A et B ne peuvent offrir qu'à C : C ne peut recevoir que d'un des deux.
    const forbidden = [
      ['A', 'B'],
      ['B', 'A'],
    ];
    expect(draw(['A', 'B', 'C'], forbidden, seeded(1))).toBeNull();
    expect(draw(['A', 'B', 'C'], [['A', 'B'], ['A', 'C']], seeded(1))).toBeNull();
  });
});
