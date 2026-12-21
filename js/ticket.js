// Le lien d'un participant porte son tirage, et seulement le sien, dans la partie « # » :
// le navigateur ne l'envoie jamais au serveur qui héberge la page.
export const TICKET_PREFIX = '#t=';

// Base64 « URL » (sans + / =) d'un texte UTF-8.
function toBase64Url(text) {
  const bytes = new TextEncoder().encode(text);
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}

function fromBase64Url(token) {
  const binary = atob(token.replaceAll('-', '+').replaceAll('_', '/'));
  return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)));
}

export function ticketUrl(base, giver, receiver) {
  return `${base}${TICKET_PREFIX}${toBase64Url(JSON.stringify([giver, receiver]))}`;
}

// Le fragment d'une adresse est-il un lien de tirage (valide ou non) ?
export function isTicketHash(hash) {
  return hash.startsWith(TICKET_PREFIX);
}

// { giver, receiver } d'un lien de tirage, ou null s'il est incomplet, abîmé ou d'une autre forme.
export function readTicket(hash) {
  try {
    const data = JSON.parse(fromBase64Url(hash.slice(TICKET_PREFIX.length)));
    if (Array.isArray(data) && data.length === 2 && data.every((name) => typeof name === 'string' && name !== '')) {
      return { giver: data[0], receiver: data[1] };
    }
  } catch {
    // base64, UTF-8 ou JSON invalide : lien abîmé
  }
  return null;
}
