import { describe, expect, it, vi } from 'vitest';
import { PEER_SCRIPT, loadPeer } from '../js/peer.js';

describe('loadPeer', () => {
  it('réutilise PeerJS déjà chargé, sans ajouter de script', async () => {
    const Peer = class {};
    const doc = { head: { append: vi.fn() } };
    await expect(loadPeer(doc, { peerjs: { Peer } })).resolves.toBe(Peer);
    expect(doc.head.append).not.toHaveBeenCalled();
  });

  it('charge le script de PeerJS puis rend sa classe', async () => {
    const Peer = class {};
    const win = {};
    const promise = loadPeer(document, win);
    const script = document.head.querySelector(`script[src="${PEER_SCRIPT}"]`);
    expect(script).not.toBeNull();
    expect(PEER_SCRIPT).toBe('vendor/peerjs.min.js');
    win.peerjs = { Peer };
    script.dispatchEvent(new Event('load'));
    await expect(promise).resolves.toBe(Peer);
    script.remove();
  });

  it('échoue quand le script ne se charge pas', async () => {
    const promise = loadPeer(document, {});
    const script = document.head.querySelector(`script[src="${PEER_SCRIPT}"]`);
    script.dispatchEvent(new Event('error'));
    await expect(promise).rejects.toThrow('PeerJS indisponible');
    script.remove();
  });
});
