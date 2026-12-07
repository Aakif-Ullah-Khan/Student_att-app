import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Analytics } from "firebase/analytics";
import { getApp, getApps, initializeApp } from "firebase/app";
import * as firebaseAuth from "firebase/auth";
import {
  getFirestore,
  initializeFirestore,
  type Firestore,
} from "firebase/firestore";
import { firebaseConfig } from "./firebaseConfig";

type GetReactNativePersistenceFn = (
  storage: typeof AsyncStorage
) => firebaseAuth.Persistence;

const getReactNativePersistence = (
  firebaseAuth as unknown as {
    getReactNativePersistence?: GetReactNativePersistenceFn;
  }
).getReactNativePersistence;

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

function createNativeAuth(): firebaseAuth.Auth {
  if (!getReactNativePersistence) {
    return firebaseAuth.getAuth(app);
  }

  try {
    return firebaseAuth.initializeAuth(app, {
      persistence: getReactNativePersistence(AsyncStorage),
    });
  } catch {
    // Fallback during Fast Refresh when Auth has already been initialized on this app instance
    return firebaseAuth.getAuth(app);
  }
}

function createNativeFirestore(): Firestore {
  try {
    return initializeFirestore(app, {
      experimentalAutoDetectLongPolling: true,
      experimentalLongPollingOptions: { timeoutSeconds: 5 },
    });
  } catch {
    // Fallback during Fast Refresh when Firestore has already been initialized
    return getFirestore(app);
  }
}

const auth = createNativeAuth();
const db = createNativeFirestore();

/**
 * Firebase Web Analytics is not supported in React Native JS runtime.
 */
export function getAnalyticsInstance(): Promise<Analytics | null> {
  return Promise.resolve(null);
}

/**
 * Switches between persistent AsyncStorage and in-memory session persistence on native.
 */
export async function configureAuthPersistence(rememberMe: boolean): Promise<void> {
  if (!getReactNativePersistence) {
    if (!rememberMe) {
      await firebaseAuth.setPersistence(auth, firebaseAuth.inMemoryPersistence);
    }
    return;
  }

  await firebaseAuth.setPersistence(
    auth,
    rememberMe
      ? getReactNativePersistence(AsyncStorage)
      : firebaseAuth.inMemoryPersistence
  );
}

export { app, auth, db };
