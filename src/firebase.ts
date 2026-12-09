import { Capacitor } from '@capacitor/core';
import { SocialLogin } from '@capgo/capacitor-social-login';
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  signInWithCredential,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
// Persist Firestore's document cache in the phone's IndexedDB when supported.
// This keeps the catalogue and metadata available across app restarts/offline sessions.
export const db = (() => {
  try {
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      firebaseConfig.firestoreDatabaseId,
    );
  } catch (error) {
    // A previously initialized instance or a WebView without durable IndexedDB
    // falls back to the SDK's existing Firestore instance.
    console.warn('Firestore persistent cache unavailable; using default cache.', error);
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
})();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

let nativeGoogleInitialized = false;

async function ensureNativeGoogleInitialized() {
  if (nativeGoogleInitialized) return;
  const webClientId = (firebaseConfig.oAuthClientId || '').trim();
  if (!webClientId) {
    throw new Error(
      'Configuration OAuth Google manquante : ajoutez oAuthClientId (ID client Web OAuth de kidtok-1a2a6) dans firebase-applet-config.json.',
    );
  }
  await SocialLogin.initialize({
    google: {
      webClientId,
      mode: 'online',
    },
  });
  nativeGoogleInitialized = true;
}

async function requestNativeGoogleIdToken(): Promise<string> {
  await ensureNativeGoogleInitialized();
  const response = await SocialLogin.login({
    provider: 'google',
    options: {
      style: 'standard',
    },
  });
  const result = response?.result as { idToken?: string | null } | undefined;
  const idToken = result?.idToken?.trim();
  if (!idToken) {
    throw new Error(
      'Aucun jeton Google (idToken) renvoyé par Android. Vérifiez les empreintes SHA-1/SHA-256 de app.lumiclip.family dans Firebase Console.',
    );
  }
  return idToken;
}

function isUnsupportedAndroidWebView(): boolean {
  if (typeof window === 'undefined' || Capacitor.isNativePlatform()) {
    return false;
  }
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const origin = window.location?.origin || '';
  return (
    origin === 'https://localhost' ||
    origin.startsWith('tauri://') ||
    origin.includes('tauri.localhost') ||
    /; wv\)/i.test(ua)
  );
}

function formatGoogleAuthError(error: unknown): Error {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  const rawMessage = error instanceof Error ? error.message : String(error);

  if (code === 'auth/popup-blocked') {
    return new Error(
      'La fenêtre de connexion Google a été bloquée par le navigateur. Autorisez les pop-ups pour ce site puis réessayez.',
    );
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return new Error('Connexion Google annulée avant la fin.');
  }
  if (code === 'auth/unauthorized-domain') {
    return new Error(
      `Domaine (${typeof window !== 'undefined' ? window.location.hostname : ''}) non autorisé dans Firebase Authentication -> Settings -> Authorized domains.`,
    );
  }
  if (/NoCredentialException|no credentials available|developer error|10:/i.test(rawMessage)) {
    return new Error(
      'Google Sign-In Android refusé : vérifiez qu’un compte Google est connecté sur le téléphone et que les empreintes SHA-1 / SHA-256 de app.lumiclip.family sont enregistrées dans Firebase Console.',
    );
  }
  if (/cancel/i.test(rawMessage)) {
    return new Error('Connexion Google annulée.');
  }
  return error instanceof Error ? error : new Error(rawMessage || 'Échec de connexion Google.');
}

export async function signInWithGoogleFamily() {
  try {
    if (Capacitor.isNativePlatform()) {
      const idToken = await requestNativeGoogleIdToken();
      const credential = GoogleAuthProvider.credential(idToken);
      return await signInWithCredential(auth, credential);
    }

    if (isUnsupportedAndroidWebView()) {
      throw new Error(
        'Le navigateur intégré Android (WebView) ne permet pas la pop-up OAuth Google. Utilisez l’APK Capacitor mis à jour (connexion Google native) ou un navigateur web standard.',
      );
    }

    return await signInWithPopup(auth, googleProvider);
  } catch (error) {
    throw formatGoogleAuthError(error);
  }
}

export async function reauthenticateParentGoogle() {
  if (!auth.currentUser) {
    throw new Error('Aucun compte Google parent connecté.');
  }
  try {
    if (Capacitor.isNativePlatform()) {
      const idToken = await requestNativeGoogleIdToken();
      const credential = GoogleAuthProvider.credential(idToken);
      return await reauthenticateWithCredential(auth.currentUser, credential);
    }

    if (isUnsupportedAndroidWebView()) {
      throw new Error(
        'Reconfirmation Google impossible dans cette WebView. Utilisez l’APK Capacitor natif ou un navigateur web.',
      );
    }

    return await reauthenticateWithPopup(auth.currentUser, googleProvider);
  } catch (error) {
    throw formatGoogleAuthError(error);
  }
}

export async function signOutFamily() {
  if (Capacitor.isNativePlatform()) {
    await SocialLogin.logout({ provider: 'google' }).catch(() => null);
  }
  return signOut(auth);
}
