import { updateProfile } from "firebase/auth";
import { saveClassAttendanceToFirestore } from "@/lib/attendanceService";
import {
  getFirebaseAuthErrorMessage,
  isOfflineNetworkError,
} from "@/lib/authErrors";
import { auth } from "@/lib/firebase";
import {
  checkInternetReachability,
  reportNetworkOffline,
  reportNetworkOnline,
} from "@/lib/networkStatus";
import {
  loadSyncOutbox,
  saveLastSyncedAt,
  saveSyncOutbox,
  type AttendanceSyncJob,
  type ProfileNameSyncJob,
  type SyncQueueItem,
} from "@/lib/offlineStorage";
import { updateUserProfileName } from "@/lib/userService";

export interface SyncFlushResult {
  syncedCount: number;
  failedCount: number;
  conflictCount: number;
  remainingCount: number;
  stoppedOffline: boolean;
}

type OutboxListener = (items: SyncQueueItem[]) => void;

const outboxMemory = new Map<string, SyncQueueItem[]>();
const listenersByUid = new Map<string, Set<OutboxListener>>();
const activeFlushes = new Map<string, Promise<SyncFlushResult>>();

function emitOutbox(uid: string, items: SyncQueueItem[]): void {
  outboxMemory.set(uid, items);
  const uidListeners = listenersByUid.get(uid);
  if (!uidListeners) {
    return;
  }
  for (const listener of uidListeners) {
    listener(items);
  }
}

async function persistAndEmit(
  uid: string,
  items: SyncQueueItem[]
): Promise<SyncQueueItem[]> {
  await saveSyncOutbox(uid, items);
  emitOutbox(uid, items);
  return items;
}

export function getOutboxSnapshot(uid: string): SyncQueueItem[] {
  return outboxMemory.get(uid) ?? [];
}

export async function hydrateSyncOutbox(uid: string): Promise<SyncQueueItem[]> {
  if (!uid) return [];
  const items = await loadSyncOutbox(uid);
  emitOutbox(uid, items);
  return items;
}

export function subscribeSyncOutbox(
  uid: string,
  listener: OutboxListener
): () => void {
  if (!uid) {
    listener([]);
    return () => {};
  }

  let uidListeners = listenersByUid.get(uid);
  if (!uidListeners) {
    uidListeners = new Set();
    listenersByUid.set(uid, uidListeners);
  }
  uidListeners.add(listener);

  const existing = outboxMemory.get(uid);
  if (existing) {
    listener(existing);
  } else {
    void hydrateSyncOutbox(uid);
  }

  return () => {
    const set = listenersByUid.get(uid);
    if (!set) return;
    set.delete(listener);
    if (set.size === 0) {
      listenersByUid.delete(uid);
    }
  };
}

export async function upsertSyncQueueItem(
  uid: string,
  item: SyncQueueItem
): Promise<SyncQueueItem[]> {
  if (!uid) return [];
  const current = outboxMemory.get(uid) ?? (await loadSyncOutbox(uid));
  const next = [...current];
  const existingIdx = next.findIndex((entry) => entry.id === item.id);
  if (existingIdx >= 0) {
    next[existingIdx] = item;
  } else {
    next.push(item);
  }
  return persistAndEmit(uid, next);
}

export async function removeSyncQueueItem(
  uid: string,
  itemId: string
): Promise<SyncQueueItem[]> {
  if (!uid) return [];
  const current = outboxMemory.get(uid) ?? (await loadSyncOutbox(uid));
  const next = current.filter((entry) => entry.id !== itemId);
  return persistAndEmit(uid, next);
}

export async function retrySyncQueueItem(
  uid: string,
  itemId: string
): Promise<SyncQueueItem[]> {
  if (!uid) return [];
  const current = outboxMemory.get(uid) ?? (await loadSyncOutbox(uid));
  const next = current.map((entry) =>
    entry.id === itemId
      ? { ...entry, status: "pending" as const, lastError: null }
      : entry
  );
  return persistAndEmit(uid, next);
}

export async function retryAllFailedSyncItems(
  uid: string
): Promise<SyncQueueItem[]> {
  if (!uid) return [];
  const current = outboxMemory.get(uid) ?? (await loadSyncOutbox(uid));
  const next = current.map((entry) =>
    entry.status === "failed"
      ? { ...entry, status: "pending" as const, lastError: null }
      : entry
  );
  return persistAndEmit(uid, next);
}

async function executeAttendanceJob(job: AttendanceSyncJob): Promise<void> {
  await saveClassAttendanceToFirestore({
    date: job.date,
    classDoc: job.classDoc,
    teacherUid: job.teacherUid,
    teacherName: job.teacherName,
    records: job.records,
  });
}

async function executeProfileNameJob(job: ProfileNameSyncJob): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== job.teacherUid) {
    throw new Error("Signed-in user does not match queued profile update.");
  }

  await updateProfile(currentUser, {
    displayName: job.name,
  });
  await updateUserProfileName(
    currentUser.uid,
    job.name,
    job.email ?? currentUser.email
  );
  await currentUser.reload().catch(() => {});
}

async function executeSyncJob(job: SyncQueueItem): Promise<void> {
  if (job.type === "attendance") {
    await executeAttendanceJob(job);
    return;
  }
  await executeProfileNameJob(job);
}

function classifyFailureStatus(error: unknown): {
  status: "failed" | "conflict_locked";
  message: string;
} {
  const message = getFirebaseAuthErrorMessage(error);
  const lower = message.toLowerCase();
  if (lower.includes("locked")) {
    return {
      status: "conflict_locked",
      message,
    };
  }
  return {
    status: "failed",
    message,
  };
}

/**
 * Flushes pending jobs in the persistent outbox for `uid`.
 * Uses a per-UID promise lock so concurrent triggers never race.
 */
export async function flushSyncOutbox(
  uid: string,
  options: { includeFailed?: boolean } = {}
): Promise<SyncFlushResult> {
  if (!uid) {
    return {
      syncedCount: 0,
      failedCount: 0,
      conflictCount: 0,
      remainingCount: 0,
      stoppedOffline: false,
    };
  }

  const inFlight = activeFlushes.get(uid);
  if (inFlight) {
    return inFlight;
  }

  const runPromise = (async (): Promise<SyncFlushResult> => {
    let items = outboxMemory.get(uid) ?? (await loadSyncOutbox(uid));
    if (options.includeFailed) {
      items = await retryAllFailedSyncItems(uid);
    }

    const targets = items.filter((item) => item.status === "pending");
    if (targets.length === 0) {
      const conflictCount = items.filter(
        (item) => item.status === "conflict_locked"
      ).length;
      const failedCount = items.filter(
        (item) => item.status === "failed"
      ).length;
      return {
        syncedCount: 0,
        failedCount,
        conflictCount,
        remainingCount: items.length,
        stoppedOffline: false,
      };
    }

    const isReachable = await checkInternetReachability();
    if (!isReachable) {
      return {
        syncedCount: 0,
        failedCount: items.filter((i) => i.status === "failed").length,
        conflictCount: items.filter((i) => i.status === "conflict_locked").length,
        remainingCount: items.length,
        stoppedOffline: true,
      };
    }

    let syncedCount = 0;
    let stoppedOffline = false;

    for (const target of targets) {
      // Mark active job as syncing
      items = await persistAndEmit(
        uid,
        items.map((entry) =>
          entry.id === target.id
            ? { ...entry, status: "syncing" as const, lastError: null }
            : entry
        )
      );

      try {
        await executeSyncJob(target);
        reportNetworkOnline();
        syncedCount += 1;
        items = await persistAndEmit(
          uid,
          items.filter((entry) => entry.id !== target.id)
        );
      } catch (error) {
        if (isOfflineNetworkError(error)) {
          reportNetworkOffline();
          stoppedOffline = true;
          items = await persistAndEmit(
            uid,
            items.map((entry) =>
              entry.id === target.id
                ? {
                    ...entry,
                    status: "pending" as const,
                    attempts: entry.attempts + 1,
                    updatedAt: Date.now(),
                    lastError: getFirebaseAuthErrorMessage(error),
                  }
                : entry
            )
          );
          break;
        }

        const classified = classifyFailureStatus(error);
        items = await persistAndEmit(
          uid,
          items.map((entry) =>
            entry.id === target.id
              ? {
                  ...entry,
                  status: classified.status,
                  attempts: entry.attempts + 1,
                  updatedAt: Date.now(),
                  lastError: classified.message,
                }
              : entry
          )
        );
      }
    }

    if (syncedCount > 0) {
      await saveLastSyncedAt(uid, Date.now());
    }

    return {
      syncedCount,
      failedCount: items.filter((i) => i.status === "failed").length,
      conflictCount: items.filter((i) => i.status === "conflict_locked").length,
      remainingCount: items.length,
      stoppedOffline,
    };
  })().finally(() => {
    activeFlushes.delete(uid);
  });

  activeFlushes.set(uid, runPromise);
  return runPromise;
}
