import { useEffect, useState } from "react";
import { AppState, Platform, type AppStateStatus } from "react-native";
import { disableNetwork, enableNetwork } from "firebase/firestore";
import { db } from "@/lib/firebase";

export interface NetworkStatusSnapshot {
  isOnline: boolean;
  isChecking: boolean;
  lastCheckedAt: number | null;
}

const REACHABILITY_PROBE_URL = "https://www.gstatic.com/generate_204";
const PROBE_TIMEOUT_MS = 1800;
const RETRY_INTERVAL_OFFLINE_MS = 5000;

let currentState: NetworkStatusSnapshot = {
  isOnline:
    Platform.OS === "web" && typeof navigator !== "undefined"
      ? navigator.onLine
      : true,
  isChecking: false,
  lastCheckedAt: null,
};

let pendingProbePromise: Promise<boolean> | null = null;
let wakeInFlightPromise: Promise<void> | null = null;
let needsFirestoreWake = false;
let lastWakeAt = 0;
let initialized = false;
let subscriberCount = 0;
let offlinePollTimer: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<(snapshot: NetworkStatusSnapshot) => void>();

function emit(): void {
  for (const listener of listeners) {
    listener(currentState);
  }
}

function updateState(partial: Partial<NetworkStatusSnapshot>): void {
  const next: NetworkStatusSnapshot = {
    ...currentState,
    ...partial,
  };
  if (
    next.isOnline === currentState.isOnline &&
    next.isChecking === currentState.isChecking &&
    next.lastCheckedAt === currentState.lastCheckedAt
  ) {
    return;
  }
  currentState = next;
  emit();
}

function ensureOfflinePoller(): void {
  if (currentState.isOnline || subscriberCount === 0) {
    if (offlinePollTimer) {
      clearInterval(offlinePollTimer);
      offlinePollTimer = null;
    }
    return;
  }

  if (!offlinePollTimer) {
    offlinePollTimer = setInterval(() => {
      if (AppState.currentState === "active") {
        void checkInternetReachability();
      }
    }, RETRY_INTERVAL_OFFLINE_MS);
  }
}

/**
 * Resets Firestore's internal watch/write streams and clears its exponential backoff
 * timer (which can otherwise sleep up to 60s+ on React Native where Firestore has no
 * native ConnectivityMonitor).
 */
export async function wakeFirestoreNetwork(force = false): Promise<void> {
  if (!force && !needsFirestoreWake) {
    return;
  }

  if (wakeInFlightPromise) {
    return wakeInFlightPromise;
  }

  const now = Date.now();
  if (!needsFirestoreWake && now - lastWakeAt < 1500) {
    return;
  }

  wakeInFlightPromise = (async () => {
    try {
      await disableNetwork(db);
      await enableNetwork(db);
      needsFirestoreWake = false;
      lastWakeAt = Date.now();
    } catch {
      // Ignore transient errors so sync callers can proceed or handle offline errors
    } finally {
      wakeInFlightPromise = null;
    }
  })();

  return wakeInFlightPromise;
}

/**
 * Checks real network reachability without requiring extra native modules.
 * Updates shared listeners when status flips between online and offline.
 */
export async function checkInternetReachability(): Promise<boolean> {
  if (Platform.OS === "web" && typeof navigator !== "undefined" && !navigator.onLine) {
    needsFirestoreWake = true;
    updateState({
      isOnline: false,
      isChecking: false,
      lastCheckedAt: Date.now(),
    });
    ensureOfflinePoller();
    return false;
  }

  if (pendingProbePromise) {
    return pendingProbePromise;
  }

  const wasOffline = !currentState.isOnline;
  updateState({ isChecking: true });

  pendingProbePromise = (async () => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);

    try {
      const response = await fetch(REACHABILITY_PROBE_URL, {
        method: "HEAD",
        cache: "no-store",
        signal: controller.signal,
      });
      // Any HTTP response indicates a live internet connection
      const reachable = response.status >= 200 && response.status < 500;
      if (!reachable) {
        needsFirestoreWake = true;
      }
      updateState({
        isOnline: reachable,
        isChecking: false,
        lastCheckedAt: Date.now(),
      });
      ensureOfflinePoller();
      if (reachable && (wasOffline || needsFirestoreWake)) {
        void wakeFirestoreNetwork(false);
      }
      return reachable;
    } catch {
      needsFirestoreWake = true;
      updateState({
        isOnline: false,
        isChecking: false,
        lastCheckedAt: Date.now(),
      });
      ensureOfflinePoller();
      return false;
    } finally {
      clearTimeout(timeoutId);
      pendingProbePromise = null;
    }
  })();

  return pendingProbePromise;
}

/**
 * Called by Firestore listeners / successful server operations to confirm connectivity immediately.
 */
export function reportNetworkOnline(): void {
  needsFirestoreWake = false;
  if (!currentState.isOnline) {
    updateState({ isOnline: true, lastCheckedAt: Date.now() });
    ensureOfflinePoller();
  }
}

/**
 * Called when a Firestore write or Auth network call hits an offline error.
 */
export function reportNetworkOffline(): void {
  needsFirestoreWake = true;
  if (currentState.isOnline) {
    updateState({ isOnline: false, lastCheckedAt: Date.now() });
    ensureOfflinePoller();
  }
}

export function getNetworkStatusSnapshot(): NetworkStatusSnapshot {
  return currentState;
}

function initListenersIfNeeded(): void {
  if (initialized) {
    return;
  }
  initialized = true;

  if (Platform.OS === "web" && typeof window !== "undefined") {
    window.addEventListener("online", () => {
      void checkInternetReachability();
    });
    window.addEventListener("offline", () => {
      updateState({ isOnline: false, lastCheckedAt: Date.now() });
      ensureOfflinePoller();
    });
  }

  AppState.addEventListener("change", (nextState: AppStateStatus) => {
    if (nextState === "active") {
      void checkInternetReachability();
    }
  });
}

export function subscribeNetworkStatus(
  listener: (snapshot: NetworkStatusSnapshot) => void
): () => void {
  initListenersIfNeeded();
  subscriberCount += 1;
  listeners.add(listener);
  listener(currentState);
  ensureOfflinePoller();

  return () => {
    listeners.delete(listener);
    subscriberCount = Math.max(0, subscriberCount - 1);
    ensureOfflinePoller();
  };
}

/**
 * React hook returning live connectivity status + manual refresh helper.
 */
export function useNetworkStatus(): NetworkStatusSnapshot & {
  refreshConnection: () => Promise<boolean>;
} {
  const [snapshot, setSnapshot] = useState<NetworkStatusSnapshot>(currentState);

  useEffect(() => {
    const unsub = subscribeNetworkStatus(setSnapshot);
    void checkInternetReachability();
    return unsub;
  }, []);

  return {
    ...snapshot,
    refreshConnection: checkInternetReachability,
  };
}
