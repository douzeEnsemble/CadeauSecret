// Générateur pseudo-aléatoire reproductible (mulberry32), pour des tirages déterministes.
export function seeded(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Hasard qui rejoue une suite de valeurs, puis boucle.
export function sequence(values) {
  let index = 0;
  return () => values[index++ % values.length];
}

// Faux PeerJS : un réseau en mémoire où les pairs s'ouvrent, se connectent et s'écrivent, de façon
// asynchrone comme le vrai. `network.peers` garde les pairs ouverts, `network.failNext` force une erreur.
export function fakeNetwork() {
  const peers = new Map();
  let counter = 0;

  const emitter = () => {
    const handlers = {};
    return {
      on: (type, handler) => {
        handlers[type] = handler;
      },
      emit: (type, ...args) => handlers[type]?.(...args),
    };
  };

  const link = (from, to) => {
    const a = { ...emitter(), peer: to.id, closed: false, sent: [] };
    const b = { ...emitter(), peer: from.id, closed: false, sent: [] };
    a.send = (message) => {
      a.sent.push(message);
      queueMicrotask(() => b.emit('data', message));
    };
    b.send = (message) => {
      b.sent.push(message);
      queueMicrotask(() => a.emit('data', message));
    };
    a.drop = () => {
      a.emit('close');
      b.emit('close');
    };
    return [a, b];
  };

  class Peer {
    constructor(id) {
      this.events = emitter();
      this.on = this.events.on;
      this.id = id ?? `anon-${++counter}`;
      this.destroyed = false;
      this.reconnected = 0;
      queueMicrotask(() => {
        if (peers.has(this.id)) {
          this.events.emit('error', { type: 'unavailable-id' });
          return;
        }
        peers.set(this.id, this);
        this.events.emit('open', this.id);
      });
    }

    connect(id, options) {
      this.connectOptions = options;
      const target = peers.get(id);
      const [mine, theirs] = link(this, target ?? { id });
      queueMicrotask(() => {
        if (target === undefined) {
          this.events.emit('error', { type: 'peer-unavailable' });
          return;
        }
        target.events.emit('connection', theirs);
        mine.emit('open');
        theirs.emit('open');
      });
      this.lastConnection = mine;
      return mine;
    }

    reconnect() {
      this.reconnected += 1;
    }

    destroy() {
      this.destroyed = true;
      peers.delete(this.id);
    }
  }

  return { Peer, peers };
}

// Laisse passer les microtâches en attente (messages du faux réseau, promesses).
export const flush = async () => {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
};
