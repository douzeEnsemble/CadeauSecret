import { draw } from './draw.js';
import { findDuplicates, parseExclusions, validateNames } from './participants.js';

// Mode en direct : la salle est tenue dans le navigateur de l'organisateur, les participants s'y
// connectent par WebRTC (PeerJS). Ce module est la logique pure de la salle, sans réseau ni DOM.

// Le lien d'un participant porte le code de la salle dans le fragment « # », jamais envoyé au serveur.
export const ROOM_PREFIX = '#r=';

// Sans 0/O, 1/I/L : le code se lit à voix haute ou se tape à la main sans confusion.
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 6;
export const MAX_PARTICIPANTS = 50;
export const MAX_NAME_LENGTH = 40;
export const TOKEN_LENGTH = 16;

// Les identifiants PeerJS sont partagés par tous les sites qui l'utilisent : un préfixe évite les collisions.
export const PEER_PREFIX = 'cadeausecret-';

function randomText(random, length) {
  return Array.from({ length }, () => CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length)]).join('');
}

export const roomCode = (random) => randomText(random, CODE_LENGTH);

// Jeton secret d'un participant (31^16 possibilités), tiré par son navigateur.
export const newToken = (random) => randomText(random, TOKEN_LENGTH);

export const peerId = (code) => `${PEER_PREFIX}${code}`;

export const roomUrl = (base, code) => `${base}${ROOM_PREFIX}${code}`;

export function isRoomHash(hash) {
  return hash.startsWith(ROOM_PREFIX);
}

// Code de salle d'un lien (casse ignorée), ou null s'il est incomplet ou abîmé.
export function readRoomCode(hash) {
  const code = hash.slice(ROOM_PREFIX.length).toUpperCase();
  const valid = code.length === CODE_LENGTH && [...code].every((char) => CODE_ALPHABET.includes(char));
  return valid ? code : null;
}

// { name, token } d'un message « join », ou null. Un message du réseau est une donnée non fiable.
export function parseJoin(data) {
  if (data?.type !== 'join') return null;
  const { name, token } = data;
  if (typeof name !== 'string' || typeof token !== 'string') return null;
  const clean = name.trim();
  if (clean === '' || clean.length > MAX_NAME_LENGTH || token.length !== TOKEN_LENGTH) return null;
  return { name: clean, token };
}

// Motifs de refus d'une inscription, avec leur message pour le participant.
export const REJECTIONS = {
  invalid: 'Le nom saisi n’est pas valide.',
  duplicate: 'Ce prénom est déjà pris dans la salle : ajoutez une initiale.',
  started: 'Le tirage a déjà été lancé : demandez à l’organisateur de refaire une salle.',
  full: `La salle est pleine (${MAX_PARTICIPANTS} participants).`,
};

// Salle de l'organisateur. `connection` est l'identifiant de la connexion réseau d'un participant ;
// `token` est un secret tiré par son navigateur : il prouve que c'est bien lui qui se reconnecte
// (téléphone en veille) et pas quelqu'un qui reprend son prénom pour lire son tirage.
// Les résultats ne vivent que dans cette fermeture : ni DOM, ni stockage.
export function createRoom(random) {
  const members = new Map(); // token → { name, connection }
  let results = null; // nom → receveur, une fois le tirage lancé

  const byConnection = (connection) => [...members].find(([, member]) => member.connection === connection);
  const resultOf = (name) => (results === null ? [] : [{ type: 'result', receiver: results.get(name) }]);

  return {
    names: () => [...members.values()].map((member) => member.name),
    started: () => results !== null,

    // Messages à renvoyer à ce participant.
    join(connection, data) {
      const join = parseJoin(data);
      if (join === null) return [{ type: 'rejected', reason: 'invalid' }];
      const known = members.get(join.token);
      if (known !== undefined) {
        known.connection = connection;
        return [{ type: 'joined', name: known.name }, ...resultOf(known.name)];
      }
      if (results !== null) return [{ type: 'rejected', reason: 'started' }];
      if (findDuplicates([...this.names(), join.name]).length > 0) return [{ type: 'rejected', reason: 'duplicate' }];
      if (members.size >= MAX_PARTICIPANTS) return [{ type: 'rejected', reason: 'full' }];
      members.set(join.token, { name: join.name, connection });
      return [{ type: 'joined', name: join.name }];
    },

    // Avant le tirage, un départ libère le prénom ; après, la personne peut revenir avec son jeton.
    // Renvoie true si la liste affichée a changé.
    leave(connection) {
      const found = byConnection(connection);
      if (found === undefined) return false;
      if (results !== null) {
        found[1].connection = null;
        return false;
      }
      members.delete(found[0]);
      return true;
    },

    // { error } si le tirage est impossible, sinon { deliveries: [[connection, message]] }.
    start(exclusionsText) {
      const people = this.names();
      const problem = validateNames(people);
      if (problem !== null) return { error: problem, field: null };
      const parsed = parseExclusions(exclusionsText, people);
      if (parsed.invalid.length > 0) {
        return {
          field: 'exclusions',
          error: `Paires à éviter incomprises : ${parsed.invalid.join(' ; ')}. Écrivez « Prénom - Prénom », avec deux participants inscrits.`,
        };
      }
      const result = draw(people, parsed.pairs, random);
      if (result === null) {
        return { error: 'Aucun tirage possible avec ces paires à éviter : retirez-en une.', field: 'exclusions' };
      }
      results = new Map(result);
      return {
        deliveries: [...members.values()].map((member) => [member.connection, resultOf(member.name)[0]]),
      };
    },
  };
}
