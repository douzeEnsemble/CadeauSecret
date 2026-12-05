import { describe, expect, it } from 'vitest';
import { randomFraction } from '../js/random.js';

const fakeCrypto = (value) => ({
  getRandomValues: (array) => {
    array[0] = value;
    return array;
  },
});

describe('randomFraction', () => {
  it('ramène un entier de 32 bits dans [0, 1)', () => {
    expect(randomFraction(fakeCrypto(0))).toBe(0);
    expect(randomFraction(fakeCrypto(2 ** 31))).toBe(0.5);
    expect(randomFraction(fakeCrypto(2 ** 32 - 1))).toBeLessThan(1);
  });

  it('demande un seul entier de 32 bits', () => {
    const calls = [];
    randomFraction({
      getRandomValues: (array) => {
        calls.push(array);
        return array;
      },
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toBeInstanceOf(Uint32Array);
    expect(calls[0]).toHaveLength(1);
  });
});
