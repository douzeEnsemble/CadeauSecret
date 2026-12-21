import qrcode from 'qrcode-generator';

const SVG_NS = 'http://www.w3.org/2000/svg';

// Marge blanche autour du code, en modules (la norme en demande 4 pour que les lecteurs le trouvent).
export const QUIET_ZONE = 4;

// Grille du QR code de `text` : true = module noir. Correction d'erreur « M » (15 %).
export function qrMatrix(text) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const size = qr.getModuleCount();
  return Array.from({ length: size }, (_, row) => Array.from({ length: size }, (_, col) => qr.isDark(row, col)));
}

// Tracé SVG : un carré 1×1 par module noir, décalé de la marge.
export function qrPath(matrix) {
  return matrix
    .flatMap((cells, row) =>
      cells.flatMap((dark, col) => (dark ? [`M${col + QUIET_ZONE} ${row + QUIET_ZONE}h1v1h-1z`] : [])),
    )
    .join('');
}

// <svg> du QR code, construit nœud par nœud (jamais de chaîne injectée). Fond blanc et modules
// noirs quel que soit le thème : un lecteur de QR code a besoin de ce contraste.
export function createQrSvg(doc, text, label) {
  const matrix = qrMatrix(text);
  const side = matrix.length + 2 * QUIET_ZONE;
  const svg = doc.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${side} ${side}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', label);
  svg.setAttribute('shape-rendering', 'crispEdges');
  const background = doc.createElementNS(SVG_NS, 'rect');
  background.setAttribute('width', String(side));
  background.setAttribute('height', String(side));
  background.setAttribute('fill', '#fff');
  const modules = doc.createElementNS(SVG_NS, 'path');
  modules.setAttribute('d', qrPath(matrix));
  modules.setAttribute('fill', '#000');
  svg.append(background, modules);
  return svg;
}
