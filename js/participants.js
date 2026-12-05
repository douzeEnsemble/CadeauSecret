export const MIN_PARTICIPANTS = 3;

// Séparateur d'une paire à éviter : espaces compris, pour ne pas couper « Jean-Paul ».
export const PAIR_SEPARATOR = ' - ';

// Une ligne non vide = un nom (espaces autour retirés).
export function parseNames(text) {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
}

const sameName = (a, b) => a.toLowerCase() === b.toLowerCase();

// Noms déjà vus plus haut dans la liste, sans tenir compte de la casse.
export function findDuplicates(names) {
  return names.filter((name, index) => names.findIndex((other) => sameName(other, name)) !== index);
}

// Message d'erreur du formulaire, ou null si la liste est valide.
export function validateNames(names) {
  if (names.length < MIN_PARTICIPANTS) {
    return `Il faut au moins ${MIN_PARTICIPANTS} participants.`;
  }
  const duplicates = findDuplicates(names);
  if (duplicates.length > 0) {
    return `Ces noms sont en double : ${duplicates.join(', ')}. Ajoutez une initiale pour les distinguer.`;
  }
  return null;
}

// Paires à éviter, une par ligne (« Alice - Bob »). Chaque paire vaut dans les deux sens.
// Renvoie les paires [donneur, receveur] avec l'orthographe des participants, et les lignes
// incompréhensibles ou qui citent quelqu'un d'absent de la liste.
export function parseExclusions(text, names) {
  const pairs = [];
  const invalid = [];
  for (const line of parseNames(text)) {
    const parts = line.split(PAIR_SEPARATOR).map((part) => part.trim());
    const found = parts.map((part) => names.find((name) => sameName(name, part)));
    if (parts.length !== 2 || found.includes(undefined) || found[0] === found[1]) {
      invalid.push(line);
    } else {
      pairs.push(found, [...found].reverse());
    }
  }
  return { pairs, invalid };
}
