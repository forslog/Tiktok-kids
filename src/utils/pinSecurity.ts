export type PinStatus = 'unset' | 'active' | 'deleted';

const PIN_HASH_PREFIX = 'pbkdf2-sha256';
const PIN_HASH_ITERATIONS = 310_000;
const PIN_SALT_BYTES = 16;
const PIN_HASH_BYTES = 32;

function getCrypto(): Crypto {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.subtle || typeof cryptoApi.getRandomValues !== 'function') {
    throw new Error('Web Crypto API indisponible : impossible de protéger le PIN parental.');
  }
  return cryptoApi;
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('');
}

function fromHex(value: string): Uint8Array | null {
  if (!/^(?:[0-9a-f]{2})+$/i.test(value)) return null;
  const bytes = new Uint8Array(value.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(value.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function constantTimeEqual(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let i = 0; i < left.length; i += 1) {
    difference |= left[i] ^ right[i];
  }
  return difference === 0;
}

async function derivePinHash(pin: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const cryptoApi = getCrypto();
  const material = await cryptoApi.subtle.importKey(
    'raw',
    new TextEncoder().encode(pin),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await cryptoApi.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt.buffer as ArrayBuffer, iterations },
    material,
    PIN_HASH_BYTES * 8,
  );
  return new Uint8Array(bits);
}

async function hashLegacyPin(pin: string): Promise<string> {
  const cryptoApi = getCrypto();
  const data = new TextEncoder().encode(`lumiclip-pin-v1:${pin}`);
  const digest = await cryptoApi.subtle.digest('SHA-256', data);
  return `sha256:${toHex(new Uint8Array(digest))}`;
}

export function isValidPinFormat(pin: string): boolean {
  return /^\d{4,6}$/.test(pin.trim());
}

export function isLegacyPinHash(storedHash: string): boolean {
  const stored = storedHash.trim();
  return stored.length > 0 && !stored.startsWith(`${PIN_HASH_PREFIX}$`);
}

export async function hashParentalPin(pin: string): Promise<string> {
  const clean = pin.trim();
  if (!clean) return '';

  const cryptoApi = getCrypto();
  const salt = cryptoApi.getRandomValues(new Uint8Array(PIN_SALT_BYTES));
  const derived = await derivePinHash(clean, salt, PIN_HASH_ITERATIONS);
  return `${PIN_HASH_PREFIX}$${PIN_HASH_ITERATIONS}$${toHex(salt)}$${toHex(derived)}`;
}

export async function verifyParentalPin(
  candidate: string,
  storedHashOrPlain: string,
): Promise<boolean> {
  const cleanCandidate = candidate.trim();
  const stored = storedHashOrPlain.trim();
  if (!cleanCandidate || !stored) return false;

  if (stored.startsWith(`${PIN_HASH_PREFIX}$`)) {
    const parts = stored.split('$');
    if (parts.length !== 4) return false;
    const iterations = Number(parts[1]);
    const salt = fromHex(parts[2]);
    const expected = fromHex(parts[3]);
    if (
      !Number.isSafeInteger(iterations) ||
      iterations < 100_000 ||
      iterations > 1_000_000 ||
      !salt ||
      salt.length !== PIN_SALT_BYTES ||
      !expected ||
      expected.length !== PIN_HASH_BYTES
    ) {
      return false;
    }
    try {
      const actual = await derivePinHash(cleanCandidate, salt, iterations);
      return constantTimeEqual(actual, expected);
    } catch {
      return false;
    }
  }

  if (stored.startsWith('sha256:')) {
    try {
      const legacyHash = await hashLegacyPin(cleanCandidate);
      const actual = new TextEncoder().encode(legacyHash);
      const expected = new TextEncoder().encode(stored);
      return constantTimeEqual(actual, expected);
    } catch {
      return false;
    }
  }

  // One-time compatibility for historical plaintext values. Successful verification
  // must be followed by hashParentalPin() and persistence of the new hash.
  return constantTimeEqual(
    new TextEncoder().encode(cleanCandidate),
    new TextEncoder().encode(stored),
  );
}

export function resolveEffectivePinStatus(
  storedPinHash: string,
  explicitStatus?: PinStatus,
): PinStatus {
  if (explicitStatus === 'unset' || explicitStatus === 'active' || explicitStatus === 'deleted') {
    return explicitStatus;
  }
  return storedPinHash.trim().length > 0 ? 'active' : 'unset';
}
