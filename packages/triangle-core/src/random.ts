const seedAlphabet = '0123456789abcdefghijklmnopqrstuvwxyz';

/** 8 base-36 characters from the platform CSPRNG (Node and browsers). Not part of a frozen engine. */
export function newSeed(): string {
  const bytes = globalThis.crypto.getRandomValues(new Uint32Array(8));
  return Array.from(bytes, (value) => seedAlphabet[value % seedAlphabet.length]).join('');
}
