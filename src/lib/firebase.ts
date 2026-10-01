/**
 * Firebase Realtime DB client - the channel for incoming delivery offers and
 * live location tracking during a delivery (no backend relay for either once
 * a partner is signed in). Auth is via a custom token minted by the backend
 * (GET /auth/firebase-token), not Firebase's own email/phone auth, so RTDB
 * security rules can restrict each partner to their own paths.
 */
import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import {
  initializeAuth,
  getAuth,
  getReactNativePersistence,
  signInWithCustomToken,
  signOut,
  type Auth,
} from 'firebase/auth';
import { getDatabase, ref, onValue, set, type Database, type Unsubscribe } from 'firebase/database';
import AsyncStorage from '@react-native-async-storage/async-storage';

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  databaseURL: process.env.EXPO_PUBLIC_FIREBASE_DATABASE_URL,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

export const isFirebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.databaseURL);

let app: FirebaseApp | undefined;
let auth: Auth | undefined;
let db: Database | undefined;

function getFirebaseApp(): FirebaseApp {
  if (!app) {
    app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  }
  return app;
}

function getFirebaseAuth(): Auth {
  if (!auth) {
    const firebaseApp = getFirebaseApp();
    try {
      auth = initializeAuth(firebaseApp, { persistence: getReactNativePersistence(AsyncStorage) });
    } catch {
      // Fast refresh / re-import can re-run this module while auth is already initialized.
      auth = getAuth(firebaseApp);
    }
  }
  return auth;
}

function getFirebaseDb(): Database {
  if (!db) {
    db = getDatabase(getFirebaseApp());
  }
  return db;
}

export async function signInToFirebase(customToken: string) {
  await signInWithCustomToken(getFirebaseAuth(), customToken);
}

export async function signOutOfFirebase() {
  if (!auth) return;
  await signOut(auth);
}

export function watchOffers(
  partnerId: string,
  callback: (offers: Record<string, unknown> | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onValue(
    ref(getFirebaseDb(), `/delivery_offers/${partnerId}`),
    (snapshot) => {
      callback(snapshot.val());
    },
    (error) => {
      onError?.(error);
    },
  );
}

export function writeTrackingLocation(restaurantOrderId: string, lat: number, lng: number) {
  return set(ref(getFirebaseDb(), `/tracking/${restaurantOrderId}/location`), {
    lat,
    lng,
    updated_at: new Date().toISOString(),
  });
}
