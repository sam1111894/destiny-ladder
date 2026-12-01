function getCryptoApi(): Crypto {
  if (typeof globalThis !== 'undefined' && typeof globalThis.crypto?.getRandomValues === 'function') {
    return globalThis.crypto;
  }
  throw new Error('Web Crypto API (crypto.getRandomValues) is not available.');
}

const sharedUint32 = new Uint32Array(1);

/**
 * Generates a cryptographically uniform integer in [0, maxExclusive).
 * Uses rejection sampling to prevent modulo bias.
 */
export function cryptoRandomInt(maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new Error(`maxExclusive must be a positive integer, got ${maxExclusive}`);
  }
  if (maxExclusive === 1) return 0;

  const cryptoApi = getCryptoApi();
  const maxUint32 = 0x100000000; // 2^32
  const limit = Math.floor(maxUint32 / maxExclusive) * maxExclusive;

  while (true) {
    cryptoApi.getRandomValues(sharedUint32);
    const val = sharedUint32[0]!;
    if (val < limit) {
      return val % maxExclusive;
    }
  }
}

/**
 * Returns a uniform random float in [0, 1) backed by crypto.getRandomValues.
 */
export function cryptoRandomFloat(): number {
  const cryptoApi = getCryptoApi();
  cryptoApi.getRandomValues(sharedUint32);
  return sharedUint32[0]! / 0x100000000;
}

/**
 * Performs an unbiased Fisher-Yates shuffle using crypto.getRandomValues.
 */
export function cryptoShuffle<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = cryptoRandomInt(i + 1);
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

/**
 * Generates a short collision-resistant ID using Web Crypto.
 */
export function cryptoId(prefix = 'id'): string {
  const cryptoApi = getCryptoApi();
  if (typeof cryptoApi.randomUUID === 'function') {
    return `${prefix}_${cryptoApi.randomUUID().slice(0, 8)}`;
  }
  const bytes = new Uint8Array(6);
  cryptoApi.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${hex}`;
}
