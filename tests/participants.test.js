import { describe, expect, it } from 'vitest';
import {
  MIN_PARTICIPANTS,
  PAIR_SEPARATOR,
  findDuplicates,
  parseExclusions,
  parseNames,
  validateNames,
} from '../js/participants.js';

describe('parseNames', () => {
  it('garde une ligne par nom, espaces autour retirés', () => {
    expect(parseNames('  Alice \nBob\n\n   \nJean-Paul  ')).toEqual(['Alice', 'Bob', 'Jean-Paul']);
  });

  it('renvoie une liste vide pour un texte vide', () => {
    expect(parseNames('')).toEqual([]);
  });
});

describe('findDuplicates', () => {
  it('repère les noms déjà vus, sans tenir compte de la casse', () => {
    expect(findDuplicates(['Alice', 'Bob', 'alice', 'ALICE', 'Bob'])).toEqual(['alice', 'ALICE', 'Bob']);
  });

  it('ne signale rien sans doublon', () => {
    expect(findDuplicates(['Alice', 'Bob'])).toEqual([]);
  });
});

describe('validateNames', () => {
  it('exige le nombre minimum de participants', () => {
    expect(MIN_PARTICIPANTS).toBe(3);
    const message = 'Il faut au moins 3 participants.';
    expect(validateNames([])).toBe(message);
    expect(validateNames(['A', 'B'])).toBe(message);
    expect(validateNames(['A', 'B', 'C'])).toBeNull();
  });

  it('refuse les doublons en les nommant', () => {
    expect(validateNames(['Alice', 'Bob', 'alice', 'Chloé'])).toBe(
      'Ces noms sont en double : alice. Ajoutez une initiale pour les distinguer.',
    );
    expect(validateNames(['A', 'B', 'a', 'b'])).toBe(
      'Ces noms sont en double : a, b. Ajoutez une initiale pour les distinguer.',
    );
  });

  it('vérifie le nombre avant les doublons', () => {
    expect(validateNames(['A', 'a'])).toBe('Il faut au moins 3 participants.');
  });
});

describe('parseExclusions', () => {
  const names = ['Alice', 'Bob', 'Jean-Paul', 'Chloé'];

  it('sépare avec un tiret entouré d’espaces', () => {
    expect(PAIR_SEPARATOR).toBe(' - ');
    expect(parseExclusions('Alice - Bob', names)).toEqual({
      pairs: [
        ['Alice', 'Bob'],
        ['Bob', 'Alice'],
      ],
      invalid: [],
    });
  });

  it('ne coupe pas un nom composé et reprend l’orthographe des participants', () => {
    expect(parseExclusions('  jean-paul  -  CHLOÉ ', names)).toEqual({
      pairs: [
        ['Jean-Paul', 'Chloé'],
        ['Chloé', 'Jean-Paul'],
      ],
      invalid: [],
    });
  });

  it('accepte plusieurs lignes et ignore les lignes vides', () => {
    const { pairs, invalid } = parseExclusions('Alice - Bob\n\nChloé - Jean-Paul\n', names);
    expect(pairs).toHaveLength(4);
    expect(invalid).toEqual([]);
  });

  it('range à part chaque ligne incompréhensible', () => {
    const text = [
      'Alice',
      'Alice - Bob - Chloé',
      'Alice - Zoé',
      'Zoé - Alice',
      'Alice - alice',
      'Alice-Bob',
    ].join('\n');
    expect(parseExclusions(text, names)).toEqual({ pairs: [], invalid: text.split('\n') });
  });

  it('garde les paires valides à côté des lignes invalides', () => {
    expect(parseExclusions('Alice - Bob\nAlice - Zoé', names)).toEqual({
      pairs: [
        ['Alice', 'Bob'],
        ['Bob', 'Alice'],
      ],
      invalid: ['Alice - Zoé'],
    });
  });

  it('accepte un texte vide', () => {
    expect(parseExclusions('', names)).toEqual({ pairs: [], invalid: [] });
  });
});
