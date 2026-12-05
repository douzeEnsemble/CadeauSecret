const STATE_KEY = 'cs-state';

// localStorage peut lever (navigation privée, données bloquées) : null alors.
export function getStorage(win) {
  try {
    return win.localStorage;
  } catch {
    return null;
  }
}

export function readItem(storage, key) {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

export function writeItem(storage, key, value) {
  try {
    storage.setItem(key, value);
  } catch {
    // stockage indisponible : le réglage ne survivra simplement pas au rechargement
  }
}

// JSON enregistré, ou null si la valeur est absente, illisible ou si le stockage est bloqué.
export function readJson(storage, key) {
  try {
    return JSON.parse(readItem(storage, key));
  } catch {
    return null;
  }
}

// Saisie conservée d'une visite à l'autre : la liste des participants et les paires à éviter.
// Le résultat du tirage, lui, n'est jamais enregistré. Toute valeur invalide retombe sur « vide ».
export function readState(storage) {
  const saved = readJson(storage, STATE_KEY) ?? {};
  return {
    names: typeof saved.names === 'string' ? saved.names : '',
    exclusions: typeof saved.exclusions === 'string' ? saved.exclusions : '',
  };
}

export function writeState(storage, state) {
  writeItem(storage, STATE_KEY, JSON.stringify(state));
}
