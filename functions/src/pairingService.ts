import { createHash, randomBytes } from 'node:crypto';
import { FieldValue, Firestore, Timestamp } from 'firebase-admin/firestore';

export const PAIRING_INVITE_TTL_MS = 10 * 60 * 1000;
const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export type PairingErrorCode =
  | 'invalid-argument'
  | 'not-found'
  | 'failed-precondition'
  | 'already-exists'
  | 'permission-denied';

export class PairingServiceError extends Error {
  constructor(readonly code: PairingErrorCode, message: string) {
    super(message);
    this.name = 'PairingServiceError';
  }
}

export function hashPairingToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

function requireId(value: string, label: string): void {
  if (!ID_PATTERN.test(value)) {
    throw new PairingServiceError('invalid-argument', `${label} invalide.`);
  }
}

function requireToken(token: string): void {
  if (!TOKEN_PATTERN.test(token)) {
    throw new PairingServiceError('invalid-argument', 'Jeton d’appairage invalide.');
  }
}

export interface CreatedPairingInvite {
  familyId: string;
  token: string;
  expiresAtMs: number;
}

export async function createPairingInvite(
  db: Firestore,
  familyId: string,
  profileId: string,
  nowMs = Date.now(),
  token = randomBytes(32).toString('base64url'),
): Promise<CreatedPairingInvite> {
  requireId(familyId, 'Identifiant famille');
  requireId(profileId, 'Identifiant profil');
  requireToken(token);

  const familyRef = db.doc(`families/${familyId}`);
  const profileRef = db.doc(`families/${familyId}/profiles/${profileId}`);
  const tokenHash = hashPairingToken(token);
  const inviteRef = db.doc(`families/${familyId}/pairingInvites/${tokenHash}`);
  const expiresAtMs = nowMs + PAIRING_INVITE_TTL_MS;

  await db.runTransaction(async (transaction) => {
    const [familySnap, profileSnap, inviteSnap] = await Promise.all([
      transaction.get(familyRef),
      transaction.get(profileRef),
      transaction.get(inviteRef),
    ]);

    if (!familySnap.exists || familySnap.get('ownerId') !== familyId) {
      throw new PairingServiceError('not-found', 'Famille introuvable.');
    }
    if (
      !profileSnap.exists ||
      profileSnap.get('ownerId') !== familyId ||
      profileSnap.get('role') !== 'child'
    ) {
      throw new PairingServiceError('not-found', 'Profil enfant introuvable.');
    }
    if (inviteSnap.exists) {
      throw new PairingServiceError('already-exists', 'Collision de jeton. Réessayez.');
    }

    transaction.create(inviteRef, {
      ownerId: familyId,
      profileId,
      tokenHash,
      status: 'pending',
      createdAt: FieldValue.serverTimestamp(),
      expiresAt: Timestamp.fromMillis(expiresAtMs),
      claimedByUid: null,
      claimedAt: null,
    });
  });

  return { familyId, token, expiresAtMs };
}

export interface ClaimedPairing {
  familyId: string;
  profileId: string;
  childUid: string;
  deviceId: string;
}

export async function claimPairingInvite(
  db: Firestore,
  familyId: string,
  childUid: string,
  token: string,
  deviceName: string,
  nowMs = Date.now(),
): Promise<ClaimedPairing> {
  requireId(familyId, 'Identifiant famille');
  requireId(childUid, 'Identifiant appareil');
  requireToken(token);
  const cleanDeviceName = deviceName.trim().slice(0, 60) || 'Appareil enfant';

  const tokenHash = hashPairingToken(token);
  const familyRef = db.doc(`families/${familyId}`);
  const inviteRef = db.doc(`families/${familyId}/pairingInvites/${tokenHash}`);
  const membershipRef = db.doc(`families/${familyId}/memberships/${childUid}`);

  return db.runTransaction(async (transaction) => {
    const inviteSnap = await transaction.get(inviteRef);
    if (!inviteSnap.exists) {
      throw new PairingServiceError('not-found', 'Invitation introuvable ou jeton incorrect.');
    }

    const invite = inviteSnap.data()!;
    const profileId = String(invite.profileId || '');
    requireId(profileId, 'Profil associé');
    const profileRef = db.doc(`families/${familyId}/profiles/${profileId}`);
    const [familySnap, profileSnap, membershipSnap] = await Promise.all([
      transaction.get(familyRef),
      transaction.get(profileRef),
      transaction.get(membershipRef),
    ]);

    if (invite.status !== 'pending') {
      throw new PairingServiceError('failed-precondition', 'Cette invitation a déjà été utilisée ou révoquée.');
    }
    if (!(invite.expiresAt instanceof Timestamp) || invite.expiresAt.toMillis() <= nowMs) {
      throw new PairingServiceError('failed-precondition', 'Cette invitation a expiré.');
    }
    if (
      !familySnap.exists ||
      familySnap.get('ownerId') !== familyId ||
      invite.ownerId !== familyId
    ) {
      throw new PairingServiceError('permission-denied', 'Invitation non autorisée pour cette famille.');
    }
    if (
      !profileSnap.exists ||
      profileSnap.get('ownerId') !== familyId ||
      profileSnap.get('role') !== 'child'
    ) {
      throw new PairingServiceError('failed-precondition', 'Le profil enfant n’est plus disponible.');
    }
    if (membershipSnap.exists && membershipSnap.get('status') === 'active') {
      throw new PairingServiceError('already-exists', 'Cet appareil est déjà associé à cette famille.');
    }

    transaction.update(inviteRef, {
      status: 'claimed',
      claimedByUid: childUid,
      claimedAt: FieldValue.serverTimestamp(),
    });
    transaction.set(membershipRef, {
      ownerId: familyId,
      familyId,
      profileId,
      childUid,
      deviceId: childUid,
      deviceName: cleanDeviceName,
      status: 'active',
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      revokedAt: null,
    });

    return { familyId, profileId, childUid, deviceId: childUid };
  });
}

export async function revokeChildMembership(
  db: Firestore,
  familyId: string,
  profileId: string,
  childUid: string,
): Promise<void> {
  requireId(familyId, 'Identifiant famille');
  requireId(profileId, 'Identifiant profil');
  requireId(childUid, 'Identifiant appareil');

  const membershipRef = db.doc(`families/${familyId}/memberships/${childUid}`);
  await db.runTransaction(async (transaction) => {
    const membershipSnap = await transaction.get(membershipRef);
    if (!membershipSnap.exists || membershipSnap.get('profileId') !== profileId) {
      throw new PairingServiceError('not-found', 'Appareil associé introuvable.');
    }
    if (membershipSnap.get('status') !== 'active') {
      throw new PairingServiceError('failed-precondition', 'Cet appareil est déjà révoqué.');
    }
    transaction.update(membershipRef, {
      status: 'revoked',
      revokedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
}
