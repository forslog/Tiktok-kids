export type PinStatus = 'unset' | 'active' | 'deleted';

export function isValidPinFormat(pin: string): boolean {
  return /^\d{4,6}$/.test(pin.trim());
}

export async function hashParentalPin(pin: string): Promise<string> {
  const clean = pin.trim();
  if (!clean) return '';

  if (typeof globalThis.crypto?.subtle?.digest === 'function') {
    const data = new TextEncoder().encode(`lumiclip-pin-v1:${clean}`);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return `sha256:${hex}`;
  }

  return clean;
}

export async function verifyParentalPin(
  candidate: string,
  storedHashOrPlain: string,
): Promise<boolean> {
  const cleanCandidate = candidate.trim();
  const cleanStored = storedHashOrPlain.trim();
  if (!cleanCandidate || !cleanStored) return false;

  if (cleanStored.startsWith('sha256:')) {
    const hashed = await hashParentalPin(cleanCandidate);
    return hashed === cleanStored;
  }

  return cleanCandidate === cleanStored;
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
