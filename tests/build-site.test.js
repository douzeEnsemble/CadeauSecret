// @vitest-environment node
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  PAGE,
  SITE_FILES,
  VENDOR,
  VERSION_PLACEHOLDER,
  buildSite,
  injectVersion,
} from '../scripts/build-site.js';

function fakeRepo() {
  const root = mkdtempSync(join(tmpdir(), 'site-'));
  for (const dir of ['js', 'img', 'fonts', 'tests']) mkdirSync(join(root, dir));
  writeFileSync(join(root, 'index.html'), `accueil ${VERSION_PLACEHOLDER}`);
  writeFileSync(join(root, 'style.css'), 'css');
  writeFileSync(join(root, 'js', 'main.js'), 'js');
  writeFileSync(join(root, 'img', 'favicon.svg'), 'svg');
  writeFileSync(join(root, 'tests', 'x.test.js'), 'test');
  writeFileSync(join(root, 'package.json'), '{}');
  mkdirSync(join(root, 'node_modules', 'qrcode-generator', 'dist'), { recursive: true });
  writeFileSync(join(root, 'node_modules', 'qrcode-generator', 'dist', 'qrcode.mjs'), 'qr');
  mkdirSync(join(root, 'node_modules', 'peerjs', 'dist'), { recursive: true });
  writeFileSync(join(root, 'node_modules', 'peerjs', 'dist', 'peerjs.min.js'), 'peer');
  return root;
}

describe('SITE_FILES', () => {
  it('liste les fichiers publiés', () => {
    expect(SITE_FILES).toEqual(['index.html', 'style.css', 'js', 'img', 'fonts']);
    expect(PAGE).toBe('index.html');
  });
});

describe('VENDOR', () => {
  it('copie le générateur de QR code, que l’importmap de la page résout', () => {
    expect(VENDOR).toEqual([
      ['node_modules/qrcode-generator/dist/qrcode.mjs', 'vendor/qrcode.mjs'],
      ['node_modules/peerjs/dist/peerjs.min.js', 'vendor/peerjs.min.js'],
    ]);
    expect(readFileSync('index.html', 'utf8')).toContain('"qrcode-generator": "./vendor/qrcode.mjs"');
  });
});

describe('injectVersion', () => {
  it('remplace le marqueur par le numéro de version', () => {
    expect(injectVersion(`a ${VERSION_PLACEHOLDER} b`, 'v2.0.1')).toBe(
      'a <span class="app-version">v2.0.1</span> b',
    );
  });

  it('laisse intact un texte sans marqueur', () => {
    expect(injectVersion('rien', 'v2.0.1')).toBe('rien');
  });
});

describe('buildSite', () => {
  let root;
  let out;

  beforeEach(() => {
    root = fakeRepo();
    out = join(root, '_site');
  });

  it('copie le site et y écrit la version', () => {
    buildSite({ root, out, version: 'v1.2.3' });
    expect(readFileSync(join(out, 'index.html'), 'utf8')).toBe(
      'accueil <span class="app-version">v1.2.3</span>',
    );
    expect(readFileSync(join(out, 'style.css'), 'utf8')).toBe('css');
    expect(readFileSync(join(out, 'js', 'main.js'), 'utf8')).toBe('js');
    expect(readFileSync(join(out, 'img', 'favicon.svg'), 'utf8')).toBe('svg');
    expect(readFileSync(join(out, 'vendor', 'qrcode.mjs'), 'utf8')).toBe('qr');
    expect(readFileSync(join(out, 'vendor', 'peerjs.min.js'), 'utf8')).toBe('peer');
    expect(existsSync(join(out, 'node_modules'))).toBe(false);
    expect(existsSync(join(out, 'tests'))).toBe(false);
    expect(existsSync(join(out, 'package.json'))).toBe(false);
    expect(readFileSync(join(root, 'index.html'), 'utf8')).toBe(
      `accueil ${VERSION_PLACEHOLDER}`,
    );
  });

  it('vide le dossier de sortie avant de construire', () => {
    mkdirSync(join(out, 'ancien'), { recursive: true });
    buildSite({ root, out, version: 'v1.0.0' });
    expect(existsSync(join(out, 'ancien'))).toBe(false);
  });

  it('place une sortie relative dans la racine', () => {
    buildSite({ root, out: 'sortie', version: 'v1.0.0' });
    expect(existsSync(join(root, 'sortie', 'index.html'))).toBe(true);
  });

  it('crée les dossiers parents de la sortie', () => {
    out = join(root, 'a', 'b');
    buildSite({ root, out, version: 'v1.0.0' });
    expect(existsSync(join(out, 'index.html'))).toBe(true);
  });
});
