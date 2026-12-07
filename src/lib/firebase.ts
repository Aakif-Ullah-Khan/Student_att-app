import { getApp, getApps, initializeApp } from "firebase/app";
import { getAnalytics, isSupported, type Analytics } from "firebase/analytics";
import { getAuth, inMemoryPersistence, setPersistence } from "firebase/auth";
import { getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager, type Firestore } from "firebase/firestore";
import { firebaseConfig } from "./firebaseConfig";

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

function createWebFirestore(): Firestore {
  if (typeof window === "undefined") {
    return getFirestore(app);
  }

  try {
    return initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch {
    // Fallback during Fast Refresh / HMR when Firestore is already initialized
    return getFirestore(app);
  }
}

const db = createWebFirestore();

let analyticsPromise: Promise<Analytics | null> | null = null;

/**
 * Safely returns the Firebase Analytics instance only in supported browser environments.
 * Prevents crashes during Expo Web SSR where window/document are unavailable.
 */
export function getAnalyticsInstance(): Promise<Analytics | null> {
  if (typeof window === "undefined") {
    return Promise.resolve(null);
  }

  if (!analyticsPromise) {
    analyticsPromise = isSupported()
      .then((supported) => (supported ? getAnalytics(app) : null))
      .catch(() => null);
  }

  return analyticsPromise;
}

/**
 * Applies session persistence on web when "Remember me" is unchecked.
 * Leaves default browser persistence intact when "Remember me" is enabled.
 */
export async function configureAuthPersistence(rememberMe: boolean): Promise<void> {
  if (typeof window === "undefined") {
    return;
  }

  if (!rememberMe) {
    await setPersistence(auth, inMemoryPersistence);
  }
}

export { app, auth, db };
