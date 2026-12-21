// PeerJS (WebRTC) est un script classique copié dans vendor/ à la construction : il se charge à la
// demande, pour que le tirage classique n'en paie pas le poids. Il pose `peerjs.Peer` sur la fenêtre.
export const PEER_SCRIPT = 'vendor/peerjs.min.js';

export function loadPeer(doc, win) {
  if (win.peerjs !== undefined) return Promise.resolve(win.peerjs.Peer);
  return new Promise((resolve, reject) => {
    const script = doc.createElement('script');
    script.src = PEER_SCRIPT;
    script.addEventListener('load', () => resolve(win.peerjs.Peer));
    script.addEventListener('error', () => reject(new Error('PeerJS indisponible')));
    doc.head.append(script);
  });
}
