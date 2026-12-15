import { hmacHex } from './hash';

/**
 * Turns account IDs into per-install pseudonyms and remembers which ones it saw,
 * so the caller can store the erasable pseudonym-to-account rows in one write.
 */
export class Pseudonymiser {
  readonly #salt: string;
  readonly #seen = new Map<string, string>();

  constructor(salt: string) {
    if (salt.length < 32) throw new Error('The pseudonym salt is too short');
    this.#salt = salt;
  }

  of(accountId: string): string {
    let pseudonym = this.#seen.get(accountId);
    if (!pseudonym) {
      pseudonym = `p_${hmacHex(this.#salt, accountId).slice(0, 32)}`;
      this.#seen.set(accountId, pseudonym);
    }
    return pseudonym;
  }

  seen(): { pseudonym: string; accountId: string }[] {
    return [...this.#seen].map(([accountId, pseudonym]) => ({ pseudonym, accountId }));
  }
}
