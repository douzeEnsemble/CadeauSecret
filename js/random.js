// Nombre dans [0, 1) tiré avec le générateur cryptographique du navigateur (non prévisible).
export function randomFraction(cryptoApi) {
  return cryptoApi.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
}
