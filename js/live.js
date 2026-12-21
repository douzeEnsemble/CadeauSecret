import { createQrSvg } from './qr.js';
import { createRoom, newToken, peerId, REJECTIONS, roomCode, roomUrl, TOKEN_LENGTH } from './room.js';
import { readJson, writeItem } from './store.js';

// Mode en direct, côté navigateur. `loadPeer()` charge PeerJS à la demande et renvoie sa classe
// `Peer` : le générateur de QR code et PeerJS ne pèsent pas sur qui fait un tirage classique.

// Deux salles ne peuvent pas porter le même code : on en retire un autre quelques fois.
export const MAX_CODE_ATTEMPTS = 5;

const LOAD_ERROR = 'Le mode en direct n’a pas pu se charger : vérifiez votre connexion et réessayez.';
const GUEST_LOAD_ERROR = 'Le mode en direct n’a pas pu se charger : vérifie ta connexion et réessaie.';

// Côté organisateur : ouvre la salle, affiche son code et son QR code, liste les inscrits, lance le tirage.
export function initHost(doc, { loadPeer, random, baseUrl, clipboard }) {
  const $ = (id) => doc.getElementById(id);
  const alert = $('alert');
  const exclusions = $('live-exclusions');
  let session = null; // { peer, room, connections, url } tant que la salle est ouverte

  const refresh = () => {
    const names = session.room.names();
    $('live-count').textContent = String(names.length);
    $('live-people').replaceChildren(
      ...names.map((name) => {
        const item = doc.createElement('li');
        item.textContent = name;
        return item;
      }),
    );
    $('live-announce').textContent = `${names.length} inscrit${names.length > 1 ? 's' : ''}.`;
  };

  // Salle ouverte : le tirage classique cède la place (un seul mode à la fois).
  const show = (room) => {
    $('live-open').hidden = room;
    $('live-room').hidden = !room;
    $('classic').hidden = room;
    $('classic-note').hidden = !room;
  };

  // Une fois le tirage lancé, plus personne ne s'inscrit : le QR code, le lien et les paires s'effacent.
  const launched = (done) => {
    $('live-room-title').textContent = done ? 'Tirage lancé' : 'Salle ouverte';
    for (const id of ['live-start', 'live-code-line', 'live-qr', 'live-copy', 'live-exclusions-field']) {
      $(id).hidden = done;
    }
  };

  const close = () => {
    session.peer.destroy();
    session = null;
    $('live-qr').replaceChildren();
    $('live-people').replaceChildren();
    exclusions.value = '';
    launched(false);
    show(false);
    $('live-open').focus();
  };

  // `current` est la salle de ce pair : une connexion qui se ferme après « Fermer la salle » ne touche à rien.
  const listen = (current) => {
    const { peer, room, connections } = current;
    peer.on('connection', (connection) => {
      connections.set(connection.peer, connection);
      connection.on('data', (data) => {
        for (const reply of room.join(connection.peer, data)) connection.send(reply);
        if (session === current) refresh();
      });
      connection.on('close', () => {
        if (room.leave(connection.peer) && session === current) refresh();
      });
    });
    // Le service de mise en relation a coupé : les connexions déjà établies continuent, on le rappelle.
    peer.on('disconnected', () => {
      if (session === current) peer.reconnect();
    });
  };

  const open = (Peer, attempt) => {
    const code = roomCode(random);
    const peer = new Peer(peerId(code));
    peer.on('open', () => {
      const url = roomUrl(baseUrl, code);
      session = { peer, room: createRoom(random), connections: new Map(), url };
      listen(session);
      $('live-code').textContent = code;
      $('live-qr').replaceChildren(createQrSvg(doc, url, 'QR code pour rejoindre la salle'));
      refresh();
      show(true);
      $('live-room-title').focus();
    });
    peer.on('error', (error) => {
      if (error.type === 'unavailable-id' && attempt < MAX_CODE_ATTEMPTS) {
        open(Peer, attempt + 1);
        return;
      }
      alert.textContent = `La salle n’a pas pu s’ouvrir ou s’est interrompue (${error.type}). Réessayez.`;
      $('live-open').disabled = false;
    });
  };

  $('live-open').addEventListener('click', async () => {
    alert.textContent = '';
    $('live-open').disabled = true;
    let Peer;
    try {
      Peer = await loadPeer();
    } catch {
      alert.textContent = LOAD_ERROR;
      $('live-open').disabled = false;
      return;
    }
    open(Peer, 1);
  });

  $('live-copy').addEventListener('click', async () => {
    try {
      await clipboard.writeText(session.url);
      $('live-status').textContent = 'Lien copié.';
    } catch {
      $('live-status').textContent = 'Copie impossible : faites scanner le QR code.';
    }
  });

  $('live-start').addEventListener('click', () => {
    alert.textContent = '';
    exclusions.removeAttribute('aria-invalid');
    const result = session.room.start(exclusions.value);
    if ('error' in result) {
      alert.textContent = result.error;
      if (result.field === 'exclusions') {
        exclusions.setAttribute('aria-invalid', 'true');
        exclusions.focus();
      } else {
        $('live-room-title').focus();
      }
      return;
    }
    for (const [connection, message] of result.deliveries) session.connections.get(connection).send(message);
    launched(true);
    $('live-status').textContent = `Tirage envoyé à ${result.deliveries.length} personnes.`;
    $('live-room-title').focus();
  });

  $('live-close').addEventListener('click', close);
}

// Côté participant : s'inscrit dans la salle, attend le tirage, puis le montre (`showTicket`).
// Le prénom et un jeton secret sont gardés pour cette salle : recharger la page (ou un téléphone qui
// se met en veille) rejoue l'inscription et ramène son tirage, sans que personne d'autre puisse le lire.
export function initGuest(doc, { loadPeer, random, storage, code, showTicket }) {
  const $ = (id) => doc.getElementById(id);
  const alert = $('alert');
  const key = `cs-live-${code}`;
  const saved = readJson(storage, key) ?? {};
  const token = saved.token?.length === TOKEN_LENGTH ? saved.token : newToken(random);
  const field = $('guest-name');
  let current = null; // la tentative en cours : une réponse d'une tentative abandonnée est ignorée

  $('guest').hidden = false;
  if (typeof saved.name === 'string') field.value = saved.name;

  const status = (text) => {
    $('guest-status').textContent = text;
  };

  // Inscrit et en attente du tirage : le titre le dit, et un point pulse près du message.
  const waiting = (on) => {
    $('guest-title').textContent = on ? 'Tu es inscrit·e' : 'Rejoindre le tirage';
    $('guest-status').classList.toggle('waiting', on);
  };

  const fail = (text) => {
    waiting(false);
    alert.textContent = text;
    $('guest-form').hidden = false;
  };

  const connect = async (name) => {
    const mine = Symbol('tentative');
    current = mine;
    alert.textContent = '';
    $('guest-form').hidden = true;
    status('Connexion à la salle…');
    let Peer;
    try {
      Peer = await loadPeer();
    } catch {
      return fail(GUEST_LOAD_ERROR);
    }
    const peer = new Peer();
    peer.on('error', (error) => {
      if (mine !== current) return;
      fail(
        error.type === 'peer-unavailable'
          ? 'Cette salle est introuvable ou fermée. Vérifie le lien auprès de l’organisateur.'
          : `Connexion impossible (${error.type}). Réessaie.`,
      );
    });
    peer.on('open', () => {
      const connection = peer.connect(peerId(code), { reliable: true });
      connection.on('open', () => connection.send({ type: 'join', name, token }));
      connection.on('data', (data) => {
        if (mine === current) onMessage(name, data);
      });
      // Fermeture après l'inscription et avant le tirage : le téléphone a perdu la salle.
      connection.on('close', () => {
        if (mine === current && $('guest-form').hidden && !$('guest').hidden) {
          waiting(false);
          status('Connexion perdue. Recharge la page pour te reconnecter.');
        }
      });
    });
  };

  const onMessage = (name, data) => {
    const type = data?.type;
    if (type === 'joined') {
      writeItem(storage, key, JSON.stringify({ name, token }));
      waiting(true);
      status(`Bonjour ${name}, tu es inscrit·e. Garde cette page ouverte : ton tirage arrive quand l’organisateur le lance.`);
    } else if (type === 'rejected') {
      writeItem(storage, key, JSON.stringify({ token }));
      status('');
      fail(REJECTIONS[data.reason] ?? REJECTIONS.invalid);
      field.setAttribute('aria-invalid', 'true');
      field.focus();
    } else if (type === 'result' && typeof data.receiver === 'string' && data.receiver !== '') {
      $('guest').hidden = true;
      showTicket(name, data.receiver);
    }
  };

  $('guest-form').addEventListener('submit', (event) => {
    event.preventDefault();
    field.removeAttribute('aria-invalid');
    const name = field.value.trim();
    if (name === '') {
      alert.textContent = 'Saisis ton prénom.';
      field.setAttribute('aria-invalid', 'true');
      field.focus();
      return;
    }
    connect(name);
  });

  // Déjà inscrit dans cette salle (rechargement, veille) : on se reconnecte sans redemander le prénom.
  if (typeof saved.name === 'string' && saved.name !== '') connect(saved.name);
  else $('guest-title').focus();
}
