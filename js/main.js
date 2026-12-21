import { init } from './app.js';
import { loadPeer } from './peer.js';
import { randomFraction } from './random.js';
import { getStorage } from './store.js';

init(document, {
  storage: getStorage(window),
  baseUrl: `${location.origin}${location.pathname}`,
  hash: location.hash,
  clipboard: navigator.clipboard,
  random: () => randomFraction(crypto),
  loadPeer: () => loadPeer(document, window),
});
