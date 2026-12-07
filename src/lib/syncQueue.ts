import { updateProfile } from "firebase/auth";
import { saveClassAttendanceToFirestore } from "@/lib/attendanceService";
import {
  getFirebaseAuthErrorMessage,
  isOfflineNetworkError,
} from "@/lib/authErrors";
import { auth } from "@/lib/firebase";
import {
  checkInternetReachability,
  getNetworkStatusSnapshot,
  reportNetworkOffline,
  reportNetworkOnline,
  wakeFirestoreNetwork,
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
    preferUpdate: job.preferUpdate,
  });
}

async function executeProfileNameJob(job: ProfileNameSyncJob): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== job.teacherUid) {
    throw new Error("Signed-in user does not match queued profile update.");
  }

  await Promise.all([
    updateProfile(currentUser, {
      displayName: job.name,
    }),
    updateUserProfileName(
      currentUser.uid,
      job.name,
      job.email ?? currentUser.email
    ),
  ]);
  void currentUser.reload().catch(() => {});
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

export interface FlushSyncOutboxOptions {
  includeFailed?: boolean;
  forceWake?: boolean;
  checkReachability?: boolean;
}

/**
 * Flushes pending jobs in the persistent outbox for `uid`.
 * Uses a per-UID promise lock so concurrent triggers never race.
 */
export async function flushSyncOutbox(
  uid: string,
  options: FlushSyncOutboxOptions = {}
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
      let stoppedOffline = false;
      if (options.forceWake) {
        if (!getNetworkStatusSnapshot().isOnline) {
          const isReachable = await checkInternetReachability();
          stoppedOffline = !isReachable;
        } else {
          await wakeFirestoreNetwork(true);
        }
      }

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
        stoppedOffline,
      };
    }

    const shouldProbe =
      Boolean(options.checkReachability) || !getNetworkStatusSnapshot().isOnline;
    if (shouldProbe) {
      const isReachable = await checkInternetReachability();
      if (!isReachable) {
        return {
          syncedCount: 0,
          failedCount: items.filter((i) => i.status === "failed").length,
          conflictCount: items.filter((i) => i.status === "conflict_locked")
            .length,
          remainingCount: items.length,
          stoppedOffline: true,
        };
      }
    }

    // Wake Firestore transport & reset any sleeping React Native backoff timers
    await wakeFirestoreNetwork(Boolean(options.forceWake));

    const targetIds = new Set(targets.map((target) => target.id));
    await persistAndEmit(
      uid,
      items.map((entry) =>
        targetIds.has(entry.id)
          ? { ...entry, status: "syncing" as const, lastError: null }
          : entry
      )
    );

    type JobOutcome =
      | { target: SyncQueueItem; kind: "synced" }
      | { target: SyncQueueItem; kind: "offline"; message: string }
      | {
          target: SyncQueueItem;
          kind: "error";
          status: "failed" | "conflict_locked";
          message: string;
        };

    const outcomes: JobOutcome[] = await Promise.all(
      targets.map(async (target): Promise<JobOutcome> => {
        try {
          await executeSyncJob(target);
          return { target, kind: "synced" };
        } catch (error) {
          if (isOfflineNetworkError(error)) {
            return {
              target,
              kind: "offline",
              message: getFirebaseAuthErrorMessage(error),
            };
          }
          const classified = classifyFailureStatus(error);
          return {
            target,
            kind: "error",
            status: classified.status,
            message: classified.message,
          };
        }
      })
    );

    const outcomeById = new Map<string, JobOutcome>();
    let syncedCount = 0;
    let stoppedOffline = false;

    for (const outcome of outcomes) {
      outcomeById.set(outcome.target.id, outcome);
      if (outcome.kind === "synced") {
        syncedCount += 1;
      } else if (outcome.kind === "offline") {
        stoppedOffline = true;
      }
    }

    if (stoppedOffline) {
      reportNetworkOffline();
    } else if (syncedCount > 0) {
      reportNetworkOnline();
    }

    const latestItems = outboxMemory.get(uid) ?? (await loadSyncOutbox(uid));
    const finishedAt = Date.now();
    const nextItems: SyncQueueItem[] = [];

    for (const entry of latestItems) {
      const outcome = outcomeById.get(entry.id);
      if (!outcome) {
        nextItems.push(entry);
        continue;
      }

      // Preserve newer user edits enqueued while this job was syncing
      if (entry.updatedAt > outcome.target.updatedAt) {
        nextItems.push(entry);
        continue;
      }

      if (outcome.kind === "synced") {
        continue;
      }

      if (outcome.kind === "offline") {
        nextItems.push({
          ...entry,
          status: "pending",
          attempts: entry.attempts + 1,
          updatedAt: finishedAt,
          lastError: outcome.message,
        });
        continue;
      }

      nextItems.push({
        ...entry,
        status: outcome.status,
        attempts: entry.attempts + 1,
        updatedAt: finishedAt,
        lastError: outcome.message,
      });
    }

    const persistedItems = await persistAndEmit(uid, nextItems);

    if (syncedCount > 0) {
      await saveLastSyncedAt(uid, finishedAt);
    }

    return {
      syncedCount,
      failedCount: persistedItems.filter((i) => i.status === "failed").length,
      conflictCount: persistedItems.filter(
        (i) => i.status === "conflict_locked"
      ).length,
      remainingCount: persistedItems.length,
      stoppedOffline,
    };
  })().finally(() => {
    activeFlushes.delete(uid);
  });

  activeFlushes.set(uid, runPromise);
  return runPromise;
}
