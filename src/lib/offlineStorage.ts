import AsyncStorage from "@react-native-async-storage/async-storage";
import { Timestamp } from "firebase/firestore";
import type { AttendanceDoc, AttendanceStatus } from "@/lib/attendanceService";
import type { ClassDoc, StudentDoc } from "@/lib/classService";
import type { AppControlSettings } from "@/lib/settingsService";
import type { UserProfile } from "@/lib/userService";

const STORAGE_PREFIX = "@student_att/v1";
const APP_SETTINGS_KEY = `${STORAGE_PREFIX}/app_control_settings`;
const MAX_CACHE_AGE_DAYS = 14;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface TeacherPreferences {
  remindersEnabled: boolean;
  dailySummaryEnabled: boolean;
  updatedAt: number;
}

export const DEFAULT_TEACHER_PREFERENCES: TeacherPreferences = {
  remindersEnabled: true,
  dailySummaryEnabled: true,
  updatedAt: 0,
};

export type SyncJobStatus =
  | "pending"
  | "syncing"
  | "failed"
  | "conflict_locked";

export interface AttendanceSyncJob {
  id: string;
  type: "attendance";
  teacherUid: string;
  date: string;
  classId: string;
  classDoc: ClassDoc;
  teacherName: string;
  records: Record<string, AttendanceStatus>;
  queuedAt: number;
  updatedAt: number;
  attempts: number;
  status: SyncJobStatus;
  lastError: string | null;
}

export interface ProfileNameSyncJob {
  id: string;
  type: "profile_name";
  teacherUid: string;
  name: string;
  email: string | null;
  queuedAt: number;
  updatedAt: number;
  attempts: number;
  status: SyncJobStatus;
  lastError: string | null;
}

export type SyncQueueItem = AttendanceSyncJob | ProfileNameSyncJob;

interface SerializedTimestamp {
  __type: "firestore_timestamp";
  seconds: number;
  nanoseconds: number;
}

interface CachedEnvelope<T> {
  updatedAt: number;
  data: T;
}

function userKey(uid: string, suffix: string): string {
  return `${STORAGE_PREFIX}/user_${uid}/${suffix}`;
}

function isStorageAvailable(): boolean {
  // On Expo Web SSR, window is undefined; guard AsyncStorage access cleanly.
  if (typeof navigator !== "undefined" && navigator.product === "ReactNative") {
    return true;
  }
  return typeof window !== "undefined";
}

function serializeValue<T>(value: T): unknown {
  return JSON.parse(
    JSON.stringify(value, (_key, fieldValue: unknown) => {
      if (fieldValue instanceof Timestamp) {
        return {
          __type: "firestore_timestamp",
          seconds: fieldValue.seconds,
          nanoseconds: fieldValue.nanoseconds,
        } satisfies SerializedTimestamp;
      }
      if (
        fieldValue &&
        typeof fieldValue === "object" &&
        "seconds" in fieldValue &&
        "nanoseconds" in fieldValue &&
        typeof (fieldValue as { seconds: unknown }).seconds === "number" &&
        typeof (fieldValue as { nanoseconds: unknown }).nanoseconds === "number"
      ) {
        const tsLike = fieldValue as { seconds: number; nanoseconds: number };
        return {
          __type: "firestore_timestamp",
          seconds: tsLike.seconds,
          nanoseconds: tsLike.nanoseconds,
        } satisfies SerializedTimestamp;
      }
      return fieldValue;
    })
  );
}

function deserializeValue<T>(rawJson: string): T {
  return JSON.parse(rawJson, (_key, fieldValue: unknown) => {
    if (
      fieldValue &&
      typeof fieldValue === "object" &&
      (fieldValue as SerializedTimestamp).__type === "firestore_timestamp"
    ) {
      const ts = fieldValue as SerializedTimestamp;
      return new Timestamp(ts.seconds, ts.nanoseconds);
    }
    return fieldValue;
  }) as T;
}

async function readStorage<T>(key: string): Promise<T | null> {
  if (!isStorageAvailable()) {
    return null;
  }
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) {
      return null;
    }
    return deserializeValue<T>(raw);
  } catch {
    return null;
  }
}

async function writeStorage<T>(key: string, value: T): Promise<void> {
  if (!isStorageAvailable()) {
    return;
  }
  try {
    const serialized = JSON.stringify(serializeValue(value));
    await AsyncStorage.setItem(key, serialized);
  } catch {
    // Ignore storage quota / serialization edge failures so UI never crashes
  }
}

async function removeStorage(key: string): Promise<void> {
  if (!isStorageAvailable()) {
    return;
  }
  try {
    await AsyncStorage.removeItem(key);
  } catch {
    // No-op
  }
}

function parseDateKeyToEpoch(dateKey: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    return null;
  }
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(year, month - 1, day).getTime();
}

function isDateKeyExpired(dateKey: string): boolean {
  const epoch = parseDateKeyToEpoch(dateKey);
  if (epoch === null) {
    return false;
  }
  return Date.now() - epoch > MAX_CACHE_AGE_DAYS * MS_PER_DAY;
}

function extractDateKeyFromSessionKey(sessionKey: string): string {
  const underscoreIdx = sessionKey.indexOf("_");
  return underscoreIdx > 0 ? sessionKey.slice(0, underscoreIdx) : "";
}

// --- App Control Settings (Global) ---

export async function loadCachedAppSettings(): Promise<AppControlSettings | null> {
  const env = await readStorage<CachedEnvelope<AppControlSettings>>(
    APP_SETTINGS_KEY
  );
  return env?.data ?? null;
}

export async function saveCachedAppSettings(
  settings: AppControlSettings
): Promise<void> {
  await writeStorage<CachedEnvelope<AppControlSettings>>(APP_SETTINGS_KEY, {
    updatedAt: Date.now(),
    data: settings,
  });
}

// --- User Profile (Per UID) ---

export async function loadCachedUserProfile(
  uid: string
): Promise<UserProfile | null> {
  if (!uid) return null;
  const env = await readStorage<CachedEnvelope<UserProfile>>(
    userKey(uid, "user_profile")
  );
  return env?.data ?? null;
}

export async function saveCachedUserProfile(
  uid: string,
  profile: UserProfile
): Promise<void> {
  if (!uid) return;
  await writeStorage<CachedEnvelope<UserProfile>>(userKey(uid, "user_profile"), {
    updatedAt: Date.now(),
    data: profile,
  });
}

export async function clearCachedUserProfile(uid: string): Promise<void> {
  if (!uid) return;
  await removeStorage(userKey(uid, "user_profile"));
}

// --- Teacher Preferences (Per UID) ---

export async function loadTeacherPreferences(
  uid: string
): Promise<TeacherPreferences> {
  if (!uid) return DEFAULT_TEACHER_PREFERENCES;
  const stored = await readStorage<TeacherPreferences>(
    userKey(uid, "preferences")
  );
  if (!stored) {
    return DEFAULT_TEACHER_PREFERENCES;
  }
  return {
    remindersEnabled:
      typeof stored.remindersEnabled === "boolean"
        ? stored.remindersEnabled
        : true,
    dailySummaryEnabled:
      typeof stored.dailySummaryEnabled === "boolean"
        ? stored.dailySummaryEnabled
        : true,
    updatedAt: typeof stored.updatedAt === "number" ? stored.updatedAt : 0,
  };
}

export async function saveTeacherPreferences(
  uid: string,
  prefs: Omit<TeacherPreferences, "updatedAt">
): Promise<TeacherPreferences> {
  const next: TeacherPreferences = {
    ...prefs,
    updatedAt: Date.now(),
  };
  if (uid) {
    await writeStorage(userKey(uid, "preferences"), next);
  }
  return next;
}

// --- Assigned Classes & Student Rosters (Per UID) ---

export async function loadCachedAssignedClasses(
  uid: string
): Promise<ClassDoc[] | null> {
  if (!uid) return null;
  const env = await readStorage<CachedEnvelope<ClassDoc[]>>(
    userKey(uid, "assigned_classes")
  );
  return env?.data ?? null;
}

export async function saveCachedAssignedClasses(
  uid: string,
  classes: ClassDoc[]
): Promise<void> {
  if (!uid) return;
  await writeStorage<CachedEnvelope<ClassDoc[]>>(
    userKey(uid, "assigned_classes"),
    {
      updatedAt: Date.now(),
      data: classes,
    }
  );
}

export async function loadCachedStudentsMap(
  uid: string
): Promise<Record<string, StudentDoc[]>> {
  if (!uid) return {};
  const map = await readStorage<Record<string, StudentDoc[]>>(
    userKey(uid, "students_by_class")
  );
  return map ?? {};
}

export async function saveCachedStudentsMap(
  uid: string,
  studentsByClass: Record<string, StudentDoc[]>
): Promise<void> {
  if (!uid) return;
  await writeStorage(userKey(uid, "students_by_class"), studentsByClass);
}

// --- Attendance Session Cache (Per UID, auto-pruned past 14 days unless queued) ---

export async function loadCachedAttendanceMap(
  uid: string
): Promise<Record<string, AttendanceDoc | null>> {
  if (!uid) return {};
  const map = await readStorage<Record<string, AttendanceDoc | null>>(
    userKey(uid, "attendance_by_session")
  );
  return map ?? {};
}

export async function saveCachedAttendanceMap(
  uid: string,
  attendanceBySession: Record<string, AttendanceDoc | null>,
  protectedIds: Set<string> = new Set()
): Promise<void> {
  if (!uid) return;
  const pruned: Record<string, AttendanceDoc | null> = {};
  for (const [sessionId, sessionDoc] of Object.entries(attendanceBySession)) {
    const dateKey = extractDateKeyFromSessionKey(sessionId);
    if (!protectedIds.has(sessionId) && dateKey && isDateKeyExpired(dateKey)) {
      continue;
    }
    pruned[sessionId] = sessionDoc;
  }
  await writeStorage(userKey(uid, "attendance_by_session"), pruned);
}

// --- Auto-Saved Unsaved Drafts (Per UID) ---

export type AttendanceDraftsMap = Record<string, Record<string, AttendanceStatus>>;

export async function loadAttendanceDraftsMap(
  uid: string
): Promise<AttendanceDraftsMap> {
  if (!uid) return {};
  const map = await readStorage<AttendanceDraftsMap>(
    userKey(uid, "attendance_drafts")
  );
  return map ?? {};
}

export async function saveAttendanceDraftsMap(
  uid: string,
  draftsMap: AttendanceDraftsMap
): Promise<void> {
  if (!uid) return;
  const pruned: AttendanceDraftsMap = {};
  for (const [sessionId, records] of Object.entries(draftsMap)) {
    const dateKey = extractDateKeyFromSessionKey(sessionId);
    if (dateKey && isDateKeyExpired(dateKey)) {
      continue;
    }
    if (Object.keys(records).length > 0) {
      pruned[sessionId] = records;
    }
  }
  await writeStorage(userKey(uid, "attendance_drafts"), pruned);
}

// --- Persistent Sync Outbox Queue (Per UID) ---

export async function loadSyncOutbox(uid: string): Promise<SyncQueueItem[]> {
  if (!uid) return [];
  const items = await readStorage<SyncQueueItem[]>(userKey(uid, "sync_outbox"));
  if (!Array.isArray(items)) {
    return [];
  }
  // Reset any stale "syncing" flags left behind if app crashed mid-upload.
  return items.map((item) =>
    item.status === "syncing" ? { ...item, status: "pending" } : item
  );
}

export async function saveSyncOutbox(
  uid: string,
  items: SyncQueueItem[]
): Promise<void> {
  if (!uid) return;
  await writeStorage(userKey(uid, "sync_outbox"), items);
}

// --- Sync Metadata ---

export async function loadLastSyncedAt(uid: string): Promise<number | null> {
  if (!uid) return null;
  const val = await readStorage<number>(userKey(uid, "last_synced_at"));
  return typeof val === "number" ? val : null;
}

export async function saveLastSyncedAt(
  uid: string,
  timestamp: number
): Promise<void> {
  if (!uid) return;
  await writeStorage(userKey(uid, "last_synced_at"), timestamp);
}

/**
 * Clears non-essential cached read data for a user while preserving any pending
 * offline outbox items and unsaved drafts so nothing is ever lost accidentally.
 */
export async function clearSafeCachedData(uid: string): Promise<void> {
  if (!uid) return;
  const outbox = await loadSyncOutbox(uid);
  const protectedIds = new Set(outbox.map((item) => item.id));
  const attendanceMap = await loadCachedAttendanceMap(uid);

  await Promise.all([
    removeStorage(userKey(uid, "assigned_classes")),
    removeStorage(userKey(uid, "students_by_class")),
    saveCachedAttendanceMap(uid, attendanceMap, protectedIds),
  ]);
}
