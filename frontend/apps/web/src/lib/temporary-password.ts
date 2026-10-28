/**
 * The password a new staff account starts with.
 *
 * The Add-doctor and Invite-staff forms used to pre-fill `demo1234` -- in
 * production -- behind a masked input. That is the seed accounts' password,
 * published in this repository and, until recently, on the public /portals page,
 * so any account an administrator created without overwriting it had a known
 * password.
 *
 * In production the starting value is now random and shown in clear text, so the
 * administrator can see and hand over what they set. Development keeps the seed
 * password, because that is what the local demo accounts and docs expect.
 */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

export function temporaryPassword(length = 12): string {
  if (import.meta.env.DEV) return 'demo1234';
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  // Modulo bias over a 57-character alphabet from 32-bit values is ~1e-8:
  // negligible for a password the holder is told to change.
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
}
