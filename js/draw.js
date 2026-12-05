// Mélange par tri sur des clés tirées au hasard ; `random` renvoie un nombre dans [0, 1).
export function shuffle(list, random) {
  return list
    .map((item) => [random(), item])
    .sort((a, b) => a[0] - b[0])
    .map(([, item]) => item);
}

// Clé d'une paire « donneur → receveur » (les noms tiennent sur une ligne : « \n » les sépare sans ambiguïté).
const pairKey = (giver, receiver) => `${giver}\n${receiver}`;

// Tirage au sort : chacun offre à une autre personne et reçoit d'une seule, sans jamais
// tomber sur une paire interdite (`forbidden` : liste de [donneur, receveur]).
// Couplage biparti (chemins augmentants) : trouve un tirage s'il en existe un, en un temps
// polynomial même quand les paires interdites le rendent impossible. Renvoie la liste de
// [donneur, receveur] dans l'ordre des noms, ou null.
export function draw(names, forbidden, random) {
  const banned = new Set(forbidden.map(([giver, receiver]) => pairKey(giver, receiver)));
  const giverOf = new Map();

  const place = (giver, seen) => {
    for (const receiver of shuffle(names, random)) {
      if (receiver === giver || seen.has(receiver) || banned.has(pairKey(giver, receiver))) {
        continue;
      }
      seen.add(receiver);
      const holder = giverOf.get(receiver);
      if (holder === undefined || place(holder, seen)) {
        giverOf.set(receiver, giver);
        return true;
      }
    }
    return false;
  };

  for (const giver of shuffle(names, random)) {
    if (!place(giver, new Set())) return null;
  }
  const receiverOf = new Map([...giverOf].map(([receiver, giver]) => [giver, receiver]));
  return names.map((giver) => [giver, receiverOf.get(giver)]);
}
