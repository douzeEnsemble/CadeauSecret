import { init } from './app.js';
import { randomFraction } from './random.js';
import { getStorage } from './store.js';

init(document, {
  storage: getStorage(window),
  random: () => randomFraction(crypto),
});
