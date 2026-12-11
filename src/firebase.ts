import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  reauthenticateWithPopup,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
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

function isEmbeddedAndroidWebView(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean };
  };
  if (win.Capacitor?.isNativePlatform?.()) return true;
  const isHttpsLocalhost =
    window.location.protocol === 'https:' && window.location.hostname === 'localhost';
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  return isHttpsLocalhost && /Android|; wv\)/i.test(ua);
}

function formatFirebaseAuthError(error: unknown): Error {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/popup-blocked':
      return new Error(
        'La fenêtre de connexion Google a été bloquée par le navigateur. Autorisez les fenêtres contextuelles (popups) pour ce site puis réessayez.',
      );
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return new Error('Connexion Google annulée avant la fin de l’authentification.');
    case 'auth/unauthorized-domain':
      return new Error(
        `Ce domaine (${typeof window !== 'undefined' ? window.location.hostname : 'actuel'}) n’est pas encore autorisé dans Firebase Authentication.`,
      );
    case 'auth/operation-not-supported-in-this-environment':
      return new Error(
        'La connexion Google par popup n’est pas prise en charge dans cet environnement WebView. Ouvrez le Portail Parent dans un navigateur web standard.',
      );
    default:
      return error instanceof Error
        ? error
        : new Error('Échec de connexion Google Parent.');
  }
}

export async function signInWithGoogleFamily() {
  if (isEmbeddedAndroidWebView()) {
    throw new Error(
      'Dans la WebView Android (https://localhost), la connexion Google web par popup est bloquée par Android. Utilisez le Portail Parent dans votre navigateur Chrome/Safari ou configurez le bridge natif Google Sign-In.',
    );
  }
  try {
    return await signInWithPopup(auth, googleProvider);
  } catch (error) {
    throw formatFirebaseAuthError(error);
  }
}

export async function reauthenticateParentGoogle() {
  if (!auth.currentUser) {
    throw new Error('Aucun compte Google parent connecté.');
  }
  if (isEmbeddedAndroidWebView()) {
    throw new Error(
      'Ré-authentification Google indisponible depuis la WebView Android (https://localhost). Utilisez le code de récupération par e-mail ou le navigateur web.',
    );
  }
  try {
    return await reauthenticateWithPopup(auth.currentUser, googleProvider);
  } catch (error) {
    throw formatFirebaseAuthError(error);
  }
}

export async function signOutFamily() {
  return signOut(auth);
}
