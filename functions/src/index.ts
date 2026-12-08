import { initializeApp, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import {
  claimPairingInvite,
  createPairingInvite,
  PairingServiceError,
  revokeChildMembership,
} from './pairingService';

const FIRESTORE_DATABASE_ID = 'ai-studio-a3c2f37e-3e16-4f2f-9045-01d3826540b5';
const REGION = 'europe-west1';
const app = getApps()[0] ?? initializeApp();
const db = getFirestore(app, FIRESTORE_DATABASE_ID);

type CallableData = Record<string, unknown>;

function asData(value: unknown): CallableData {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new HttpsError('invalid-argument', 'Corps de requête invalide.');
  }
  return value as CallableData;
}

function stringField(data: CallableData, key: string, maxLength = 256): string {
  const value = data[key];
  if (typeof value !== 'string' || value.length === 0 || value.length > maxLength) {
    throw new HttpsError('invalid-argument', `Champ ${key} invalide.`);
  }
  return value;
}

function requireParent(request: CallableRequest<unknown>): string {
  const auth = request.auth;
  if (!auth || auth.token.email_verified !== true) {
    throw new HttpsError('unauthenticated', 'Un compte parent vérifié est requis.');
  }
  return auth.uid;
}

function mapServiceError(error: unknown): never {
  if (error instanceof HttpsError) throw error;
  if (error instanceof PairingServiceError) {
    throw new HttpsError(error.code, error.message);
  }
  console.error('KidTok pairing service failed', error);
  throw new HttpsError('internal', 'Erreur interne du service d’appairage.');
}

export const createPairingInviteCallable = onCall(
  { region: REGION, maxInstances: 10 },
  async (request) => {
    try {
      const familyId = requireParent(request);
      const profileId = stringField(asData(request.data), 'profileId', 128);
      return await createPairingInvite(db, familyId, profileId);
    } catch (error) {
      return mapServiceError(error);
    }
  },
);

export const claimPairingInviteCallable = onCall(
  { region: REGION, maxInstances: 20 },
  async (request) => {
    try {
      if (!request.auth) {
        throw new HttpsError('unauthenticated', 'Authentification enfant requise.');
      }
      const provider = (
        request.auth.token.firebase as { sign_in_provider?: string } | undefined
      )?.sign_in_provider;
      if (provider !== 'anonymous') {
        throw new HttpsError('permission-denied', 'Seule une identité enfant anonyme peut réclamer une invitation.');
      }

      const data = asData(request.data);
      const familyId = stringField(data, 'familyId', 128);
      const token = stringField(data, 'token', 64);
      const deviceName = typeof data.deviceName === 'string' ? data.deviceName.slice(0, 60) : 'Appareil enfant';
      return await claimPairingInvite(db, familyId, request.auth.uid, token, deviceName);
    } catch (error) {
      return mapServiceError(error);
    }
  },
);

export const revokeChildDeviceCallable = onCall(
  { region: REGION, maxInstances: 10 },
  async (request) => {
    try {
      const familyId = requireParent(request);
      const data = asData(request.data);
      const profileId = stringField(data, 'profileId', 128);
      const childUid = stringField(data, 'childUid', 128);
      await revokeChildMembership(db, familyId, profileId, childUid);
      return { success: true };
    } catch (error) {
      return mapServiceError(error);
    }
  },
);
