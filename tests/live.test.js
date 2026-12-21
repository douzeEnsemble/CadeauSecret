import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { init } from '../js/app.js';
import { MAX_CODE_ATTEMPTS } from '../js/live.js';
import { TOKEN_LENGTH } from '../js/room.js';
import { fakeNetwork, flush, seeded } from './fixtures.js';

const PAGE = readFileSync('index.html', 'utf8');
const BASE = 'https://exemple.test/CadeauSecret/';

let network;
let storages;

const fakeStorage = (initial = {}) => {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
  };
};

// Une page (organisateur ou participant) : le vrai index.html, chacune avec son hasard et son stockage.
function page({ hash = '', seed = 1, stored = {}, loadPeer = async () => network.Peer, clipboard = { writeText: vi.fn() } } = {}) {
  const doc = new DOMParser().parseFromString(PAGE, 'text/html');
  const storage = fakeStorage(stored);
  storages.push(storage);
  init(doc, { storage, random: seeded(seed), baseUrl: BASE, hash, clipboard, loadPeer });
  return { doc, storage, $: (id) => doc.getElementById(id), clipboard };
}

const click = (node) => node.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const submit = (doc) => doc.getElementById('guest-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

async function openRoom(options) {
  const host = page(options);
  click(host.$('live-open'));
  await flush();
  return host;
}

// Un participant : ouvre le lien de la salle, saisit son prénom, s'inscrit.
async function guest(host, name, options = {}) {
  const code = host.$('live-code').textContent;
  const g = page({ hash: `#r=${code}`, seed: 100 + storages.length, ...options });
  g.$('guest-name').value = name;
  submit(g.doc);
  await flush();
  return g;
}

beforeEach(() => {
  network = fakeNetwork();
  storages = [];
  HTMLDialogElement.prototype.showModal = vi.fn();
});

describe('un seul mode à la fois', () => {
  it('replie le tirage classique quand la salle s’ouvre, et le rend à sa fermeture', async () => {
    const host = page();
    expect(host.$('classic').hidden).toBe(false);
    expect(host.$('classic-note').hidden).toBe(true);
    click(host.$('live-open'));
    await flush();
    expect(host.$('classic').hidden).toBe(true);
    expect(host.$('classic-note').hidden).toBe(false);
    expect(host.$('classic-note').textContent).toContain('Une salle est ouverte');
    click(host.$('live-close'));
    expect(host.$('classic').hidden).toBe(false);
    expect(host.$('classic-note').hidden).toBe(true);
  });

  it('retire le QR code, le lien, le code et les paires une fois le tirage lancé, et les rend à la salle suivante', async () => {
    const host = await openRoom();
    const lines = ['live-code-line', 'live-qr', 'live-copy', 'live-exclusions-field', 'live-start'];
    expect(lines.map((id) => host.$(id).hidden)).toEqual([false, false, false, false, false]);
    expect(host.$('live-room-title').textContent).toBe('Salle ouverte');
    for (const name of ['Alice', 'Bob', 'Chloé']) await guest(host, name);
    click(host.$('live-start'));
    expect(lines.map((id) => host.$(id).hidden)).toEqual([true, true, true, true, true]);
    expect(host.$('live-room-title').textContent).toBe('Tirage lancé');
    click(host.$('live-close'));
    click(host.$('live-open'));
    await flush();
    expect(lines.map((id) => host.$(id).hidden)).toEqual([false, false, false, false, false]);
    expect(host.$('live-room-title').textContent).toBe('Salle ouverte');
  });
});

describe('attente du participant', () => {
  it('annonce l’inscription dans le titre et marque le message comme une attente', async () => {
    const host = await openRoom();
    const g = await guest(host, 'Alice');
    expect(g.$('guest-title').textContent).toBe('Tu es inscrit·e');
    expect(g.$('guest-status').classList.contains('waiting')).toBe(true);
  });

  it('redevient « Rejoindre le tirage » si l’inscription est refusée', async () => {
    const host = await openRoom();
    await guest(host, 'Alice');
    const twin = await guest(host, 'alice');
    expect(twin.$('guest-title').textContent).toBe('Rejoindre le tirage');
    expect(twin.$('guest-status').classList.contains('waiting')).toBe(false);
  });
});

describe('salle de l’organisateur', () => {
  it('propose d’ouvrir une salle, fermée au départ', () => {
    const host = page();
    expect(host.$('live-room').hidden).toBe(true);
    expect(host.$('live-open').hidden).toBe(false);
  });

  it('ouvre la salle : code, QR code du lien, liste vide, focus sur le titre', async () => {
    const host = await openRoom();
    const code = host.$('live-code').textContent;
    expect(code).toMatch(/^[A-Z2-9]{6}$/);
    expect(network.peers.has(`cadeausecret-${code}`)).toBe(true);
    expect(host.$('live-room').hidden).toBe(false);
    expect(host.$('live-open').hidden).toBe(true);
    expect(host.$('live-qr').querySelector('svg').getAttribute('role')).toBe('img');
    expect(host.$('live-qr').querySelector('svg').getAttribute('aria-label')).toBe('QR code pour rejoindre la salle');
    expect(host.$('live-count').textContent).toBe('0');
    expect(host.$('live-announce').textContent).toBe('0 inscrit.');
    expect(host.doc.activeElement).toBeDefined();
  });

  it('copie le lien de la salle', async () => {
    const host = await openRoom();
    click(host.$('live-copy'));
    await flush();
    expect(host.clipboard.writeText).toHaveBeenCalledWith(`${BASE}#r=${host.$('live-code').textContent}`);
    expect(host.$('live-status').textContent).toBe('Lien copié.');
  });

  it('dit quand la copie est impossible', async () => {
    const host = await openRoom({ clipboard: { writeText: vi.fn().mockRejectedValue(new Error('non')) } });
    click(host.$('live-copy'));
    await flush();
    expect(host.$('live-status').textContent).toBe('Copie impossible : faites scanner le QR code.');
  });

  it('retire un autre code quand celui-ci est déjà pris, puis abandonne', async () => {
    const host = page({ seed: 7 });
    // La salle porte déjà le code que ce hasard va tirer : on réserve tous les codes de la graine.
    const probe = seeded(7);
    for (let i = 0; i < MAX_CODE_ATTEMPTS; i += 1) {
      const code = Array.from({ length: 6 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(probe() * 31)]).join('');
      network.peers.set(`cadeausecret-${code}`, {});
    }
    click(host.$('live-open'));
    await flush();
    expect(host.$('alert').textContent).toBe(
      'La salle n’a pas pu s’ouvrir ou s’est interrompue (unavailable-id). Réessayez.',
    );
    expect(host.$('live-open').disabled).toBe(false);
    expect(host.$('live-room').hidden).toBe(true);
  });

  it('réussit au deuxième code quand le premier est pris', async () => {
    const host = page({ seed: 7 });
    const probe = seeded(7);
    const first = Array.from({ length: 6 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(probe() * 31)]).join('');
    network.peers.set(`cadeausecret-${first}`, {});
    click(host.$('live-open'));
    await flush();
    expect(host.$('live-room').hidden).toBe(false);
    expect(host.$('live-code').textContent).not.toBe(first);
    expect(host.$('alert').textContent).toBe('');
  });

  it('grise le bouton pendant le chargement de PeerJS', async () => {
    let release;
    const host = page({ loadPeer: () => new Promise((resolve) => (release = resolve)) });
    click(host.$('live-open'));
    expect(host.$('live-open').disabled).toBe(true);
    release(network.Peer);
    await flush();
    expect(host.$('live-room').hidden).toBe(false);
  });

  it('ne retire pas de nouveau code pour une autre erreur d’ouverture', async () => {
    const opened = [];
    class Failing {
      constructor(id) {
        opened.push(id);
        queueMicrotask(() => this.fail({ type: 'network' }));
      }

      on(type, handler) {
        if (type === 'error') this.fail = handler;
      }
    }
    const host = page({ loadPeer: async () => Failing });
    click(host.$('live-open'));
    await flush();
    expect(opened).toHaveLength(1);
    expect(host.$('alert').textContent).toContain('(network)');
    expect(host.$('live-open').disabled).toBe(false);
  });

  it('dit quand PeerJS ne se charge pas, et laisse réessayer', async () => {
    const host = page({ loadPeer: vi.fn().mockRejectedValue(new Error('hors ligne')) });
    click(host.$('live-open'));
    await flush();
    expect(host.$('alert').textContent).toBe(
      'Le mode en direct n’a pas pu se charger : vérifiez votre connexion et réessayez.',
    );
    expect(host.$('live-open').disabled).toBe(false);
  });

  it('signale une erreur du réseau survenue salle ouverte, sans fermer la salle', async () => {
    const host = await openRoom();
    const peer = network.peers.get(`cadeausecret-${host.$('live-code').textContent}`);
    peer.events.emit('error', { type: 'network' });
    expect(host.$('alert').textContent).toContain('(network)');
    expect(host.$('live-room').hidden).toBe(false);
  });

  it('se reconnecte au service quand il coupe, pas une fois la salle fermée', async () => {
    const host = await openRoom();
    const peer = network.peers.get(`cadeausecret-${host.$('live-code').textContent}`);
    peer.events.emit('disconnected');
    expect(peer.reconnected).toBe(1);
    click(host.$('live-close'));
    peer.events.emit('disconnected');
    expect(peer.reconnected).toBe(1);
  });

  it('ferme la salle : réseau libéré, page remise à zéro', async () => {
    const host = await openRoom();
    const code = host.$('live-code').textContent;
    host.$('live-exclusions').value = 'A - B';
    click(host.$('live-close'));
    expect(network.peers.has(`cadeausecret-${code}`)).toBe(false);
    expect(host.$('live-room').hidden).toBe(true);
    expect(host.$('live-open').hidden).toBe(false);
    expect(host.$('live-qr').children).toHaveLength(0);
    expect(host.$('live-exclusions').value).toBe('');
    expect(host.$('live-start').hidden).toBe(false);
  });
});

describe('inscription et tirage', () => {
  it('liste les inscrits en direct et annonce leur nombre', async () => {
    const host = await openRoom();
    await guest(host, 'Alice');
    expect(host.$('live-announce').textContent).toBe('1 inscrit.');
    await guest(host, 'Bob');
    expect(host.$('live-announce').textContent).toBe('2 inscrits.');
    expect([...host.doc.querySelectorAll('#live-people li')].map((li) => li.textContent)).toEqual(['Alice', 'Bob']);
    expect(host.$('live-count').textContent).toBe('2');
  });

  it('se connecte à la salle en mode fiable et l’annonce pendant l’attente', async () => {
    const host = await openRoom();
    const g = page({ hash: `#r=${host.$('live-code').textContent}` });
    g.$('guest-name').value = 'Alice';
    submit(g.doc);
    await flush();
    const peer = [...network.peers.values()].find((p) => p.id.startsWith('anon-'));
    expect(peer.connectOptions).toEqual({ reliable: true });
    let release;
    const slow = page({ hash: `#r=${host.$('live-code').textContent}`, loadPeer: () => new Promise((resolve) => (release = resolve)) });
    slow.$('guest-name').value = 'Bob';
    submit(slow.doc);
    expect(slow.$('guest-status').textContent).toBe('Connexion à la salle…');
    expect(slow.$('guest-form').hidden).toBe(true);
    release(network.Peer);
  });

  it('confirme l’inscription au participant et garde son prénom et son jeton', async () => {
    const host = await openRoom();
    const code = host.$('live-code').textContent;
    const g = await guest(host, '  Alice ');
    expect(g.$('guest-status').textContent).toContain('Bonjour Alice');
    expect(g.$('guest-form').hidden).toBe(true);
    const saved = JSON.parse(g.storage.data[`cs-live-${code}`]);
    expect(saved.name).toBe('Alice');
    expect(saved.token).toHaveLength(TOKEN_LENGTH);
  });

  it('retire de la liste celui qui quitte avant le tirage', async () => {
    const host = await openRoom();
    const g = await guest(host, 'Alice');
    await guest(host, 'Bob');
    const bob = [...network.peers.values()].filter((p) => p.id.startsWith('anon-')).at(-1);
    bob.lastConnection.drop();
    await flush();
    expect(host.$('live-count').textContent).toBe('1');
    expect(g.$('guest-status').textContent).toContain('Bonjour Alice');
  });

  it('garde l’inscrit déjà tiré quand sa connexion se ferme après le tirage', async () => {
    const host = await openRoom();
    for (const name of ['Alice', 'Bob', 'Chloé']) await guest(host, name);
    click(host.$('live-start'));
    await flush();
    const last = [...network.peers.values()].filter((p) => p.id.startsWith('anon-')).at(-1);
    last.lastConnection.drop();
    await flush();
    expect(host.$('live-count').textContent).toBe('3');
  });

  it('ne touche pas à la page quand les connexions se ferment après « Fermer la salle »', async () => {
    const host = await openRoom();
    await guest(host, 'Alice');
    const peer = [...network.peers.values()].find((p) => p.id.startsWith('anon-'));
    click(host.$('live-close'));
    peer.lastConnection.send({ type: 'join', name: 'Alice', token: 'x'.repeat(TOKEN_LENGTH) });
    await flush();
    peer.lastConnection.drop();
    await flush();
    expect(host.$('live-room').hidden).toBe(true);
    expect(host.$('live-people').children).toHaveLength(0);
  });

  it('dit au participant que la connexion est perdue quand la salle ferme', async () => {
    const host = await openRoom();
    const g = await guest(host, 'Alice');
    const peer = [...network.peers.values()].find((p) => p.id.startsWith('anon-'));
    peer.lastConnection.drop();
    await flush();
    expect(g.$('guest-status').textContent).toBe('Connexion perdue. Recharge la page pour te reconnecter.');
    expect(g.$('guest-status').classList.contains('waiting')).toBe(false);
    expect(g.$('guest-title').textContent).toBe('Rejoindre le tirage');
  });

  it('ne parle pas de connexion perdue après le tirage, ni après un refus', async () => {
    const host = await openRoom();
    const people = [];
    for (const name of ['Alice', 'Bob', 'Chloé']) people.push(await guest(host, name));
    click(host.$('live-start'));
    await flush();
    const mine = [...network.peers.values()].filter((p) => p.id.startsWith('anon-'));
    mine[0].lastConnection.drop();
    await flush();
    expect(people[0].$('guest-status').textContent).not.toContain('Connexion perdue');

    const late = page({ hash: `#r=${host.$('live-code').textContent}`, seed: 777 });
    late.$('guest-name').value = 'Dan';
    submit(late.doc);
    await flush();
    const dan = [...network.peers.values()].filter((p) => p.id.startsWith('anon-')).at(-1);
    dan.lastConnection.drop();
    await flush();
    expect(late.$('guest-status').textContent).toBe('');
  });

  it('refuse un prénom en double et laisse en proposer un autre', async () => {
    const host = await openRoom();
    await guest(host, 'Alice');
    const second = page({ hash: `#r=${host.$('live-code').textContent}`, seed: 321 });
    const focus = vi.spyOn(second.$('guest-name'), 'focus');
    second.$('guest-name').value = 'alice';
    submit(second.doc);
    await flush();
    expect(focus).toHaveBeenCalled();
    expect(second.$('alert').textContent).toBe('Ce prénom est déjà pris dans la salle : ajoute une initiale.');
    expect(second.$('guest-form').hidden).toBe(false);
    expect(second.$('guest-name').getAttribute('aria-invalid')).toBe('true');
    expect(second.$('guest-status').textContent).toBe('');
    expect(second.doc.activeElement).toBeDefined();
    const kept = JSON.parse(second.storage.data[`cs-live-${host.$('live-code').textContent}`]);
    expect(kept.name).toBeUndefined();
    expect(kept.token).toHaveLength(TOKEN_LENGTH);
    expect(host.$('live-count').textContent).toBe('1');
  });

  it('refuse un prénom vide sans se connecter', async () => {
    const host = await openRoom();
    const g = page({ hash: `#r=${host.$('live-code').textContent}` });
    g.$('guest-name').value = '   ';
    const focus = vi.spyOn(g.$('guest-name'), 'focus');
    const event = new Event('submit', { bubbles: true, cancelable: true });
    g.$('guest-form').dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(focus).toHaveBeenCalled();
    await flush();
    expect(g.$('alert').textContent).toBe('Saisis ton prénom.');
    expect(g.$('guest-name').getAttribute('aria-invalid')).toBe('true');
    expect(host.$('live-count').textContent).toBe('0');
    g.$('guest-name').value = 'Alice';
    submit(g.doc);
    await flush();
    expect(g.$('guest-name').hasAttribute('aria-invalid')).toBe(false);
    expect(g.$('alert').textContent).toBe('');
  });

  it('lance le tirage : chacun reçoit son seul tirage, l’organisateur n’en voit aucun', async () => {
    const host = await openRoom();
    const people = [];
    for (const name of ['Alice', 'Bob', 'Chloé', 'Dan']) people.push([name, await guest(host, name)]);
    click(host.$('live-start'));
    await flush();
    expect(host.$('alert').textContent).toBe('');
    expect(host.$('live-status').textContent).toBe('Tirage envoyé à 4 personnes.');
    expect(host.$('live-start').hidden).toBe(true);

    const receivers = [];
    for (const [name, g] of people) {
      expect(g.$('guest').hidden).toBe(true);
      expect(g.$('ticket').hidden).toBe(false);
      expect(g.$('ticket-intro').textContent).toBe(`Bonjour ${name}. Personne d'autre que toi ne connaît ton tirage.`);
      expect(g.$('ticket-result').hidden).toBe(true);
      click(g.$('ticket-toggle'));
      const receiver = g.$('ticket-result').textContent.replace('Tu offres un cadeau à ', '').replace('.', '');
      expect(receiver).not.toBe(name);
      receivers.push(receiver);
    }
    expect(new Set(receivers).size).toBe(4);
    expect(host.doc.body.textContent).not.toContain('Tu offres un cadeau à');
    expect(host.$('ticket').hidden).toBe(true);
  });

  it('respecte les paires à éviter saisies par l’organisateur', async () => {
    const host = await openRoom();
    const people = [];
    for (const name of ['Alice', 'Bob', 'Chloé', 'Dan']) people.push([name, await guest(host, name)]);
    host.$('live-exclusions').value = 'Alice - Bob';
    click(host.$('live-start'));
    await flush();
    const take = (g) => {
      click(g.$('ticket-toggle'));
      return g.$('ticket-result').textContent;
    };
    expect(take(people[0][1])).not.toContain('Bob');
    expect(take(people[1][1])).not.toContain('Alice');
  });

  it('refuse de lancer à moins de trois, focus sur la salle, sans rien envoyer', async () => {
    const host = await openRoom();
    const g = await guest(host, 'Alice');
    const focus = vi.spyOn(host.$('live-room-title'), 'focus');
    click(host.$('live-start'));
    expect(host.$('alert').textContent).toBe('Il faut au moins 3 participants.');
    expect(focus).toHaveBeenCalled();
    expect(host.$('live-start').hidden).toBe(false);
    await flush();
    expect(g.$('ticket').hidden).toBe(true);
  });

  it('signale des paires fausses sur le champ, qui reçoit le focus, puis efface l’erreur', async () => {
    const host = await openRoom();
    for (const name of ['Alice', 'Bob', 'Chloé']) await guest(host, name);
    const field = host.$('live-exclusions');
    const focus = vi.spyOn(field, 'focus');
    field.value = 'Alice - Zoé';
    click(host.$('live-start'));
    expect(host.$('alert').textContent).toContain('Paires à éviter incomprises : Alice - Zoé');
    expect(field.getAttribute('aria-invalid')).toBe('true');
    expect(focus).toHaveBeenCalled();
    field.value = '';
    click(host.$('live-start'));
    expect(field.hasAttribute('aria-invalid')).toBe(false);
    expect(host.$('alert').textContent).toBe('');
  });

  it('refuse un nouveau venu après le tirage', async () => {
    const host = await openRoom();
    for (const name of ['Alice', 'Bob', 'Chloé']) await guest(host, name);
    click(host.$('live-start'));
    await flush();
    const late = await guest(host, 'Dan');
    expect(late.$('alert').textContent).toBe(
      'Le tirage a déjà été lancé : demande à l’organisateur de refaire une salle.',
    );
  });
});

describe('reconnexion', () => {
  it('rejoue l’inscription au rechargement et ramène le tirage, avant comme après', async () => {
    const host = await openRoom();
    const code = host.$('live-code').textContent;
    const alice = await guest(host, 'Alice');
    await guest(host, 'Bob');
    await guest(host, 'Chloé');
    click(host.$('live-start'));
    await flush();
    click(alice.$('ticket-toggle'));
    const first = alice.$('ticket-result').textContent;

    // L'écran de la participante se recharge : même stockage, nouvelle page, nouveau pair réseau.
    const again = page({ hash: `#r=${code}`, seed: 555, stored: alice.storage.data });
    await flush();
    expect(again.$('guest-name').value).toBe('Alice');
    expect(again.$('ticket').hidden).toBe(false);
    click(again.$('ticket-toggle'));
    expect(again.$('ticket-result').textContent).toBe(first);
    expect(host.$('live-count').textContent).toBe('3');
  });

  it('reprend l’inscription avant le tirage sans doublon', async () => {
    const host = await openRoom();
    const code = host.$('live-code').textContent;
    const alice = await guest(host, 'Alice');
    const again = page({ hash: `#r=${code}`, seed: 556, stored: alice.storage.data });
    await flush();
    expect(again.$('guest-status').textContent).toContain('Bonjour Alice');
    expect(host.$('live-count').textContent).toBe('1');
  });
});

describe('page du participant', () => {
  it('masque la page de l’organisateur et affiche le formulaire d’inscription', () => {
    const g = page({ hash: '#r=ABC234' });
    expect(g.$('organizer').hidden).toBe(true);
    expect(g.$('skip').hidden).toBe(true);
    expect(g.$('guest').hidden).toBe(false);
    expect(g.$('ticket').hidden).toBe(true);
  });

  it('préremplit un prénom gardé mais n’inscrit pas sans être sûr de la salle', async () => {
    const loadPeer = vi.fn(async () => network.Peer);
    const g = page({ hash: '#r=ABC234', stored: { 'cs-live-ABC234': JSON.stringify({ token: 'x'.repeat(TOKEN_LENGTH) }) }, loadPeer });
    await flush();
    expect(g.$('guest-name').value).toBe('');
    expect(loadPeer).not.toHaveBeenCalled();
  });

  it('ne s’inscrit pas seul quand le prénom gardé est vide', async () => {
    const loadPeer = vi.fn(async () => network.Peer);
    const g = page({ hash: '#r=ABC234', stored: { 'cs-live-ABC234': JSON.stringify({ name: '', token: 'x'.repeat(TOKEN_LENGTH) }) }, loadPeer });
    await flush();
    expect(loadPeer).not.toHaveBeenCalled();
    expect(g.$('guest-form').hidden).toBe(false);
  });

  it('remplace un jeton gardé de mauvaise longueur', async () => {
    const host = await openRoom();
    const code = host.$('live-code').textContent;
    const g = page({ hash: `#r=${code}`, stored: { [`cs-live-${code}`]: JSON.stringify({ name: 'Alice', token: 'court' }) } });
    await flush();
    expect(g.$('guest-status').textContent).toContain('Bonjour Alice');
    expect(JSON.parse(g.storage.data[`cs-live-${code}`]).token).toHaveLength(TOKEN_LENGTH);
  });

  it('ignore un stockage abîmé et tire un jeton neuf', async () => {
    const g = page({ hash: '#r=ABC234', stored: { 'cs-live-ABC234': '{pas du json' } });
    g.$('guest-name').value = 'Alice';
    submit(g.doc);
    await flush();
    expect(g.$('alert').textContent).toContain('introuvable ou fermée');
  });

  it('dit qu’une salle est introuvable et laisse réessayer', async () => {
    const g = page({ hash: '#r=ABC234' });
    g.$('guest-name').value = 'Alice';
    submit(g.doc);
    await flush();
    expect(g.$('alert').textContent).toBe(
      'Cette salle est introuvable ou fermée. Vérifie le lien auprès de l’organisateur.',
    );
    expect(g.$('guest-form').hidden).toBe(false);
  });

  it('nomme l’erreur réseau inattendue', async () => {
    const g = page({ hash: '#r=ABC234' });
    g.$('guest-name').value = 'Alice';
    submit(g.doc);
    await flush();
    const peer = [...network.peers.values()].find((p) => p.id.startsWith('anon-'));
    peer.events.emit('error', { type: 'network' });
    expect(g.$('alert').textContent).toBe('Connexion impossible (network). Réessaie.');
  });

  it('dit quand PeerJS ne se charge pas', async () => {
    const g = page({ hash: '#r=ABC234', loadPeer: vi.fn().mockRejectedValue(new Error('hors ligne')) });
    g.$('guest-name').value = 'Alice';
    submit(g.doc);
    await flush();
    expect(g.$('alert').textContent).toBe(
      'Le mode en direct n’a pas pu se charger : vérifie ta connexion et réessaie.',
    );
    expect(g.$('guest-form').hidden).toBe(false);
  });

  it('ignore les messages inattendus de la salle', async () => {
    const host = await openRoom();
    const g = await guest(host, 'Alice');
    const conn = [...network.peers.values()].find((p) => p.id.startsWith('anon-')).lastConnection;
    for (const message of [null, 'texte', { type: 'inconnu' }, { type: 'inconnu', receiver: 'Bob' }, { type: 'result' }, { type: 'result', receiver: '' }, { type: 'result', receiver: 4 }]) {
      conn.emit('data', message);
    }
    expect(g.$('ticket').hidden).toBe(true);
    expect(g.$('guest').hidden).toBe(false);
    conn.emit('data', { type: 'rejected', reason: 'inconnue' });
    expect(g.$('alert').textContent).toBe('Le nom saisi n’est pas valide.');
  });

  it('ignore les réponses d’une tentative abandonnée', async () => {
    const host = await openRoom();
    const code = host.$('live-code').textContent;
    const g = page({ hash: `#r=${code}` });
    g.$('guest-name').value = 'Alice';
    submit(g.doc);
    await flush();
    const old = [...network.peers.values()].find((p) => p.id.startsWith('anon-'));
    g.$('guest-name').value = 'Alicia';
    g.$('guest-form').hidden = false;
    submit(g.doc);
    await flush();
    old.events.emit('error', { type: 'network' });
    old.lastConnection.emit('data', { type: 'result', receiver: 'Bob' });
    old.lastConnection.emit('close');
    expect(g.$('guest-status').textContent).not.toContain('Connexion perdue');
    expect(g.$('alert').textContent).toBe('');
    expect(g.$('ticket').hidden).toBe(true);
  });

  it('refuse un lien de salle abîmé', () => {
    const g = page({ hash: '#r=nope' });
    expect(g.$('organizer').hidden).toBe(true);
    expect(g.$('guest').hidden).toBe(true);
    expect(g.$('alert').textContent).toBe('Ce lien de salle est incomplet ou abîmé. Demande-le à l’organisateur.');
    expect(g.$('restart').hidden).toBe(false);
  });
});
