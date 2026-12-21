import jsQR from 'jsqr';
import { describe, expect, it } from 'vitest';
import { QUIET_ZONE, createQrSvg, qrMatrix, qrPath } from '../js/qr.js';
import { ticketUrl } from '../js/ticket.js';

const HI = [
  '#######.......#######',
  '#.....#...###.#.....#',
  '#.###.#.##..#.#.###.#',
  '#.###.#.##....#.###.#',
  '#.###.#.#####.#.###.#',
  '#.....#.#...#.#.....#',
  '#######.#.#.#.#######',
  '........#.###........',
  '#.#####..##.#.#####..',
  '#...##..#...#..#....#',
  '.##..###..##.#..####.',
  '##......###....##.#..',
  '##..#.#...##.#..#.#.#',
  '........#######..#...',
  '#######...#.#.##...#.',
  '#.....#.#######..#..#',
  '#.###.#.##..#..#..#..',
  '#.###.#.###.#..#..#..',
  '#.###.#.##.#.#..###..',
  '#.....#..##....##.#..',
  '#######.####.#..####.',
];

const draw = (matrix) => matrix.map((row) => row.map((dark) => (dark ? '#' : '.')).join(''));

// Image RGBA du code (4 pixels par module, marge comprise), comme le verrait un lecteur.
function render(matrix, scale = 4) {
  const side = (matrix.length + 2 * QUIET_ZONE) * scale;
  const data = new Uint8ClampedArray(side * side * 4).fill(255);
  matrix.forEach((cells, row) =>
    cells.forEach((dark, col) => {
      if (!dark) return;
      for (let y = 0; y < scale; y += 1) {
        for (let x = 0; x < scale; x += 1) {
          const at = ((((row + QUIET_ZONE) * scale + y) * side) + (col + QUIET_ZONE) * scale + x) * 4;
          data.fill(0, at, at + 3);
        }
      }
    }),
  );
  return { data, side };
}

describe('qrMatrix', () => {
  it('donne la grille carrée du QR code (version 1 = 21 modules pour un texte court)', () => {
    expect(draw(qrMatrix('Hi'))).toEqual(HI);
  });

  it('change avec le texte et grandit avec lui', () => {
    expect(draw(qrMatrix('Ho'))).not.toEqual(HI);
    expect(qrMatrix('x'.repeat(100)).length).toBeGreaterThan(21);
  });

  it('se décode : un lecteur retrouve exactement le lien du participant', () => {
    for (const [giver, receiver] of [['Alice', 'Bob'], ['Chloé', 'Jean-Paul'], ['Élodie Anne-Marie', 'Zoé']]) {
      const url = ticketUrl('https://douzeensemble.github.io/CadeauSecret/', giver, receiver);
      const { data, side } = render(qrMatrix(url));
      expect(jsQR(data, side, side)?.data).toBe(url);
    }
  });
});

describe('qrPath', () => {
  it('trace un carré 1×1 par module noir, décalé de la marge', () => {
    expect(qrPath([[true, false], [false, true]])).toBe(`M${QUIET_ZONE} ${QUIET_ZONE}h1v1h-1zM${QUIET_ZONE + 1} ${QUIET_ZONE + 1}h1v1h-1z`);
    expect(qrPath([[false]])).toBe('');
    expect(qrPath([[false, true], [false, false]])).toBe(`M${QUIET_ZONE + 1} ${QUIET_ZONE}h1v1h-1z`);
    expect(qrPath([[false, false], [true, false]])).toBe(`M${QUIET_ZONE} ${QUIET_ZONE + 1}h1v1h-1z`);
  });

  it('a la même quantité de modules noirs que la grille', () => {
    const blacks = HI.join('').split('#').length - 1;
    expect(qrPath(qrMatrix('Hi')).split('M').length - 1).toBe(blacks);
  });
});

describe('createQrSvg', () => {
  it('construit un svg nommé, fond blanc, modules noirs, marge comprise', () => {
    expect(QUIET_ZONE).toBe(4);
    const svg = createQrSvg(document, 'Hi', 'QR code de test');
    expect(svg.namespaceURI).toBe('http://www.w3.org/2000/svg');
    expect(svg.getAttributeNames()).toEqual(['viewBox', 'role', 'aria-label', 'shape-rendering']);
    expect(svg.getAttribute('viewBox')).toBe('0 0 29 29');
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toBe('QR code de test');
    expect(svg.getAttribute('shape-rendering')).toBe('crispEdges');
    const [background, modules] = svg.children;
    expect(background.tagName).toBe('rect');
    expect(background.getAttributeNames()).toEqual(['width', 'height', 'fill']);
    expect(background.getAttribute('width')).toBe('29');
    expect(background.getAttribute('height')).toBe('29');
    expect(background.getAttribute('fill')).toBe('#fff');
    expect(modules.tagName).toBe('path');
    expect(modules.getAttribute('d')).toBe(qrPath(qrMatrix('Hi')));
    expect(modules.getAttribute('fill')).toBe('#000');
    expect(svg.children).toHaveLength(2);
  });

  it('ne met aucun texte dans le svg (le contenu du lien reste dans le dessin)', () => {
    expect(createQrSvg(document, 'secret-xyz', 'QR').textContent).toBe('');
  });
});
