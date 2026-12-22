/**
 * A student's code: a random secret made on their device the first time they join under a name. It
 * tells two students with the same name apart and lets one student continue on another device.
 * The server never stores it, only an id worked out from it (see server/students.ts).
 */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // no I, L, O, U: easy to copy by hand
const LENGTH = 12;

export function newStudentCode(): string {
  const bytes = new Uint8Array(LENGTH);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => ALPHABET[b % 32]).join('');
}

/** What someone typed or sent, as a code; '' when it is not one. */
export function readStudentCode(v: unknown): string {
  if (typeof v !== 'string' || v.length > 40) return '';
  const s = v.toUpperCase().replace(/[\s\-–—.]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return s.length === LENGTH && [...s].every((c) => ALPHABET.includes(c)) ? s : '';
}

/** ABCD-EFGH-JKMN */
export function showStudentCode(code: string): string {
  return code.replace(/(.{4})(?=.)/g, '$1-');
}

/** Names compared as people mean them: case, accents and extra spaces do not matter. */
export function foldName(name: string): string {
  return name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ς/g, 'σ').replace(/\s+/g, ' ').trim();
}
