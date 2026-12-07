import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AppState, type AppStateStatus } from "react-native";
import { useAuth } from "@/context/auth-context";
import {
  getFirebaseAuthErrorMessage,
  isOfflineNetworkError,
} from "@/lib/authErrors";
import {
  buildAttendanceSessionId,
  buildOptimisticAttendanceDoc,
  getTodayDateKey,
  sanitizeAttendanceRecords,
  subscribeTodayAttendanceForClass,
  type AttendanceDoc,
  type AttendanceStatus,
} from "@/lib/attendanceService";
import {
  subscribeAssignedClasses,
  subscribeClassStudents,
  type ClassDoc,
  type StudentDoc,
} from "@/lib/classService";
import {
  checkInternetReachability,
  reportNetworkOffline,
} from "@/lib/networkStatus";
import {
  clearSafeCachedData,
  loadAttendanceDraftsMap,
  loadCachedAssignedClasses,
  loadCachedAttendanceMap,
  loadCachedStudentsMap,
  loadLastSyncedAt,
  saveAttendanceDraftsMap,
  saveCachedAssignedClasses,
  saveCachedAttendanceMap,
  saveCachedStudentsMap,
  saveLastSyncedAt,
  type AttendanceDraftsMap,
  type AttendanceSyncJob,
  type SyncJobStatus,
  type SyncQueueItem,
} from "@/lib/offlineStorage";
import {
  flushSyncOutbox,
  getOutboxSnapshot,
  removeSyncQueueItem,
  retrySyncQueueItem,
  subscribeSyncOutbox,
  upsertSyncQueueItem,
  type SyncFlushResult,
} from "@/lib/syncQueue";

export type { AttendanceStatus };

export interface StudentRosterItem {
  id: string;
  rollNo: string;
  name: string;
  guardianName: string;
  guardianPhone: string;
  status: AttendanceStatus;
}

export interface ClassSession {
  id: string;
  name: string;
  subject: string;
  section: string;
  time: string;
  room: string;
  studentCount: number;
  studentsLoaded: boolean;
  isMarked: boolean;
  isLocked: boolean;
  markedByName: string;
  syncStatus: SyncJobStatus | null;
  syncError: string | null;
  students: StudentRosterItem[];
  rawClassDoc: ClassDoc;
  todaySession: AttendanceDoc | null;
}

interface ClassesContextValue {
  classes: ClassSession[];
  todayDateKey: string;
  isLoading: boolean;
  errorMessage: string | null;
  isOnline: boolean;
  isSyncing: boolean;
  pendingSyncCount: number;
  conflictCount: number;
  outboxItems: SyncQueueItem[];
  lastSyncedAt: number | null;
  recentSessions: AttendanceDoc[];
  getClassById: (classId: string) => ClassSession | undefined;
  saveClassAttendance: (
    classId: string,
    updatedStudents: StudentRosterItem[]
  ) => Promise<{ queuedOffline: boolean }>;
  getDraftForClass: (
    classId: string
  ) => Record<string, AttendanceStatus> | undefined;
  setDraftForClass: (
    classId: string,
    draft: Record<string, AttendanceStatus>
  ) => void;
  clearDraftForClass: (classId: string) => void;
  syncNow: (includeFailed?: boolean) => Promise<SyncFlushResult>;
  retrySyncItem: (itemId: string) => Promise<void>;
  discardSyncItem: (itemId: string) => Promise<void>;
  clearOfflineCache: () => Promise<void>;
}

const ClassesContext = createContext<ClassesContextValue | undefined>(undefined);

interface AssignedClassesState {
  uid: string;
  items: ClassDoc[];
  error: string | null;
  fromCache: boolean;
}

function stripUidFromStudentMap(
  teacherUid: string,
  map: Record<string, StudentDoc[]>
): Record<string, StudentDoc[]> {
  const result: Record<string, StudentDoc[]> = {};
  const prefix = `${teacherUid}::`;
  for (const [key, list] of Object.entries(map)) {
    if (key.startsWith(prefix)) {
      result[key.slice(prefix.length)] = list;
    }
  }
  return result;
}

function stripUidFromAttendanceMap(
  teacherUid: string,
  map: Record<string, AttendanceDoc | null>
): Record<string, AttendanceDoc | null> {
  const result: Record<string, AttendanceDoc | null> = {};
  const prefix = `${teacherUid}::`;
  for (const [key, docValue] of Object.entries(map)) {
    if (!key.startsWith(prefix)) continue;
    const rest = key.slice(prefix.length);
    const sepIndex = rest.indexOf("::");
    if (sepIndex <= 0) continue;
    const datePart = rest.slice(0, sepIndex);
    const classIdPart = rest.slice(sepIndex + 2);
    result[buildAttendanceSessionId(datePart, classIdPart)] = docValue;
  }
  return result;
}

export function ClassesProvider({ children }: { children: React.ReactNode }) {
  const {
    user,
    userProfile,
    displayName,
    isTeacherApproved,
    isOnline,
    refreshUserProfile,
  } = useAuth();
  const teacherUid = user?.uid ?? "";
  const teacherName =
    userProfile?.name || displayName || user?.displayName || "Teacher";
  const hasActiveTeacherSession = Boolean(isTeacherApproved && teacherUid);

  const [todayDateKey, setTodayDateKey] = useState<string>(() =>
    getTodayDateKey()
  );
  const [classesState, setClassesState] = useState<AssignedClassesState | null>(
    null
  );
  const [studentsByKey, setStudentsByKey] = useState<
    Record<string, StudentDoc[]>
  >({});
  const [studentsLoadedByKey, setStudentsLoadedByKey] = useState<
    Record<string, boolean>
  >({});
  const [attendanceByKey, setAttendanceByKey] = useState<
    Record<string, AttendanceDoc | null>
  >({});
  const [draftsBySession, setDraftsBySession] = useState<AttendanceDraftsMap>(
    {}
  );
  const [outboxItems, setOutboxItems] = useState<SyncQueueItem[]>([]);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);

  const studentUnsubsRef = useRef<Map<string, () => void>>(new Map());
  const attendanceUnsubsRef = useRef<Map<string, () => void>>(new Map());
  const studentsByKeyRef = useRef(studentsByKey);
  const attendanceByKeyRef = useRef(attendanceByKey);
  const draftsRef = useRef(draftsBySession);
  const outboxRef = useRef(outboxItems);
  const hasLiveClassesRef = useRef<string | null>(null);

  useEffect(() => {
    studentsByKeyRef.current = studentsByKey;
  }, [studentsByKey]);

  useEffect(() => {
    attendanceByKeyRef.current = attendanceByKey;
  }, [attendanceByKey]);

  useEffect(() => {
    draftsRef.current = draftsBySession;
  }, [draftsBySession]);

  useEffect(() => {
    outboxRef.current = outboxItems;
  }, [outboxItems]);

  const syncNow = useCallback(
    async (includeFailed = false): Promise<SyncFlushResult> => {
      if (!hasActiveTeacherSession || !teacherUid) {
        return {
          syncedCount: 0,
          failedCount: 0,
          conflictCount: 0,
          remainingCount: 0,
          stoppedOffline: false,
        };
      }

      const reachable = await checkInternetReachability();
      const snapshot = getOutboxSnapshot(teacherUid);
      if (!reachable) {
        return {
          syncedCount: 0,
          failedCount: snapshot.filter((i) => i.status === "failed").length,
          conflictCount: snapshot.filter(
            (i) => i.status === "conflict_locked"
          ).length,
          remainingCount: snapshot.length,
          stoppedOffline: true,
        };
      }

      const result = await flushSyncOutbox(teacherUid, { includeFailed });
      if (result.syncedCount > 0) {
        const updatedLastSync = await loadLastSyncedAt(teacherUid);
        setLastSyncedAt(updatedLastSync ?? Date.now());
        void refreshUserProfile().catch(() => {});
      }
      return result;
    },
    [hasActiveTeacherSession, refreshUserProfile, teacherUid]
  );

  // Refresh todayDateKey & trigger sync when returning to foreground
  useEffect(() => {
    const subscription = AppState.addEventListener(
      "change",
      (nextState: AppStateStatus) => {
        if (nextState === "active") {
          const current = getTodayDateKey();
          setTodayDateKey((prev) => (prev === current ? prev : current));
          if (hasActiveTeacherSession && outboxRef.current.length > 0) {
            void syncNow(false);
          }
        }
      }
    );

    return () => {
      subscription.remove();
    };
  }, [hasActiveTeacherSession, syncNow]);

  const cleanupAllDetailListeners = useCallback(() => {
    for (const unsub of studentUnsubsRef.current.values()) {
      unsub();
    }
    studentUnsubsRef.current.clear();

    for (const unsub of attendanceUnsubsRef.current.values()) {
      unsub();
    }
    attendanceUnsubsRef.current.clear();
  }, []);

  // Hydrate persistent cache & subscribe to outbox when active teacher session starts
  useEffect(() => {
    if (!hasActiveTeacherSession || !teacherUid) {
      hasLiveClassesRef.current = null;
      return;
    }

    let cancelled = false;

    const unsubOutbox = subscribeSyncOutbox(teacherUid, (items) => {
      if (!cancelled) {
        setOutboxItems(items);
      }
    });

    void (async () => {
      const [
        cachedClasses,
        cachedStudents,
        cachedAttendance,
        cachedDrafts,
        cachedLastSync,
      ] = await Promise.all([
        loadCachedAssignedClasses(teacherUid),
        loadCachedStudentsMap(teacherUid),
        loadCachedAttendanceMap(teacherUid),
        loadAttendanceDraftsMap(teacherUid),
        loadLastSyncedAt(teacherUid),
      ]);

      if (cancelled) return;

      if (
        cachedClasses !== null &&
        hasLiveClassesRef.current !== teacherUid
      ) {
        setClassesState({
          uid: teacherUid,
          items: cachedClasses,
          error: null,
          fromCache: true,
        });
      }

      if (Object.keys(cachedStudents).length > 0) {
        setStudentsByKey((prev) => {
          const next = { ...prev };
          for (const [classId, list] of Object.entries(cachedStudents)) {
            const key = `${teacherUid}::${classId}`;
            if (!next[key]) {
              next[key] = list;
            }
          }
          return next;
        });
        setStudentsLoadedByKey((prev) => {
          const next = { ...prev };
          for (const classId of Object.keys(cachedStudents)) {
            const key = `${teacherUid}::${classId}`;
            if (!next[key]) {
              next[key] = true;
            }
          }
          return next;
        });
      }

      if (Object.keys(cachedAttendance).length > 0) {
        setAttendanceByKey((prev) => {
          const next = { ...prev };
          for (const [sessionId, sessionDoc] of Object.entries(
            cachedAttendance
          )) {
            const sepIndex = sessionId.indexOf("_");
            if (sepIndex <= 0) continue;
            const datePart = sessionId.slice(0, sepIndex);
            const classIdPart = sessionId.slice(sepIndex + 1);
            const key = `${teacherUid}::${datePart}::${classIdPart}`;
            if (next[key] === undefined) {
              next[key] = sessionDoc;
            }
          }
          return next;
        });
      }

      setDraftsBySession(cachedDrafts);
      setLastSyncedAt(cachedLastSync);
    })();

    return () => {
      cancelled = true;
      unsubOutbox();
    };
  }, [hasActiveTeacherSession, teacherUid]);

  // Auto-flush outbox whenever connectivity transitions online with pending items
  const hasPendingOutbox = useMemo(
    () => outboxItems.some((item) => item.status === "pending"),
    [outboxItems]
  );

  useEffect(() => {
    if (!hasActiveTeacherSession || !isOnline || !hasPendingOutbox) {
      return;
    }
    void flushSyncOutbox(teacherUid).then(async (result) => {
      if (result.syncedCount > 0) {
        const updated = await loadLastSyncedAt(teacherUid);
        setLastSyncedAt(updated ?? Date.now());
      }
    });
  }, [hasActiveTeacherSession, hasPendingOutbox, isOnline, teacherUid]);

  // Subscribe to classes assigned to the currently approved teacher
  useEffect(() => {
    if (!hasActiveTeacherSession) {
      cleanupAllDetailListeners();
      return;
    }

    const unsubscribe = subscribeAssignedClasses(
      teacherUid,
      (items) => {
        hasLiveClassesRef.current = teacherUid;
        setClassesState({
          uid: teacherUid,
          items,
          error: null,
          fromCache: false,
        });
        setDetailError(null);
        void saveCachedAssignedClasses(teacherUid, items);
        const now = Date.now();
        setLastSyncedAt(now);
        void saveLastSyncedAt(teacherUid, now);
      },
      (error) => {
        const offlineErr = isOfflineNetworkError(error);
        if (offlineErr) {
          reportNetworkOffline();
        }
        setClassesState((prev) => {
          const existingItems = prev?.uid === teacherUid ? prev.items : [];
          const hasExistingCache =
            prev?.uid === teacherUid &&
            (existingItems.length > 0 || prev.fromCache);
          return {
            uid: teacherUid,
            items: existingItems,
            error:
              offlineErr && hasExistingCache
                ? null
                : getFirebaseAuthErrorMessage(error),
            fromCache: true,
          };
        });
      }
    );

    return () => {
      unsubscribe();
    };
  }, [cleanupAllDetailListeners, hasActiveTeacherSession, teacherUid]);

  const classesLoaded =
    hasActiveTeacherSession && classesState?.uid === teacherUid;
  const assignedClasses = useMemo(
    () => (classesLoaded && classesState ? classesState.items : []),
    [classesLoaded, classesState]
  );

  // Reconcile per-class student and today-attendance listeners
  useEffect(() => {
    if (!hasActiveTeacherSession) {
      cleanupAllDetailListeners();
      return;
    }

    const desiredStudentKeys = new Set(
      assignedClasses.map((item) => `${teacherUid}::${item.id}`)
    );
    const desiredAttendanceKeys = new Set(
      assignedClasses.map((item) => `${teacherUid}::${todayDateKey}::${item.id}`)
    );

    for (const [key, unsub] of studentUnsubsRef.current.entries()) {
      if (!desiredStudentKeys.has(key)) {
        unsub();
        studentUnsubsRef.current.delete(key);
      }
    }

    for (const [key, unsub] of attendanceUnsubsRef.current.entries()) {
      if (!desiredAttendanceKeys.has(key)) {
        unsub();
        attendanceUnsubsRef.current.delete(key);
      }
    }

    for (const classDoc of assignedClasses) {
      const classId = classDoc.id;
      const studentKey = `${teacherUid}::${classId}`;
      const attendanceKey = `${teacherUid}::${todayDateKey}::${classId}`;
      const sessionId = buildAttendanceSessionId(todayDateKey, classId);

      if (!studentUnsubsRef.current.has(studentKey)) {
        const unsubStudents = subscribeClassStudents(
          classId,
          (students) => {
            const nextMap = {
              ...studentsByKeyRef.current,
              [studentKey]: students,
            };
            studentsByKeyRef.current = nextMap;
            setStudentsByKey(nextMap);
            setStudentsLoadedByKey((prev) => ({
              ...prev,
              [studentKey]: true,
            }));
            void saveCachedStudentsMap(
              teacherUid,
              stripUidFromStudentMap(teacherUid, nextMap)
            );
          },
          (error) => {
            const offlineErr = isOfflineNetworkError(error);
            if (offlineErr) {
              reportNetworkOffline();
            }
            const hasCachedRoster = Boolean(
              studentsByKeyRef.current[studentKey]
            );
            setStudentsLoadedByKey((prev) => ({
              ...prev,
              [studentKey]: true,
            }));
            if (!offlineErr || !hasCachedRoster) {
              setDetailError(getFirebaseAuthErrorMessage(error));
            }
          }
        );
        studentUnsubsRef.current.set(studentKey, unsubStudents);
      }

      if (!attendanceUnsubsRef.current.has(attendanceKey)) {
        const unsubAttendance = subscribeTodayAttendanceForClass(
          classId,
          todayDateKey,
          (session) => {
            // Do not overwrite an un-synced local offline save with stale server state
            const hasPendingOrSyncingJob = getOutboxSnapshot(teacherUid).some(
              (job) =>
                job.type === "attendance" &&
                job.id === sessionId &&
                (job.status === "pending" || job.status === "syncing")
            );
            if (hasPendingOrSyncingJob && session?.isLocked !== true) {
              return;
            }

            const nextMap = {
              ...attendanceByKeyRef.current,
              [attendanceKey]: session,
            };
            attendanceByKeyRef.current = nextMap;
            setAttendanceByKey(nextMap);
            const protectedIds = new Set(
              getOutboxSnapshot(teacherUid).map((item) => item.id)
            );
            void saveCachedAttendanceMap(
              teacherUid,
              stripUidFromAttendanceMap(teacherUid, nextMap),
              protectedIds
            );
          },
          (error) => {
            const offlineErr = isOfflineNetworkError(error);
            if (offlineErr) {
              reportNetworkOffline();
            }
            const hasCachedAttendance =
              attendanceByKeyRef.current[attendanceKey] !== undefined;
            if (!offlineErr && !hasCachedAttendance) {
              setDetailError(getFirebaseAuthErrorMessage(error));
            }
          }
        );
        attendanceUnsubsRef.current.set(attendanceKey, unsubAttendance);
      }
    }
  }, [
    assignedClasses,
    cleanupAllDetailListeners,
    hasActiveTeacherSession,
    teacherUid,
    todayDateKey,
  ]);

  useEffect(() => {
    return () => {
      cleanupAllDetailListeners();
    };
  }, [cleanupAllDetailListeners]);

  const attendanceJobsBySessionId = useMemo(() => {
    const map = new Map<string, AttendanceSyncJob>();
    for (const item of outboxItems) {
      if (item.type === "attendance") {
        map.set(item.id, item);
      }
    }
    return map;
  }, [outboxItems]);

  const classes = useMemo<ClassSession[]>(() => {
    return assignedClasses.map((classDoc) => {
      const studentKey = `${teacherUid}::${classDoc.id}`;
      const attendanceKey = `${teacherUid}::${todayDateKey}::${classDoc.id}`;
      const sessionId = buildAttendanceSessionId(todayDateKey, classDoc.id);

      const roster = studentsByKey[studentKey] ?? [];
      const studentsLoaded = Boolean(studentsLoadedByKey[studentKey]);
      const serverSession = attendanceByKey[attendanceKey] ?? null;
      const queuedJob = attendanceJobsBySessionId.get(sessionId);

      const optimisticSession =
        queuedJob &&
        (queuedJob.status === "pending" || queuedJob.status === "syncing") &&
        !serverSession?.isLocked
          ? buildOptimisticAttendanceDoc({
              date: queuedJob.date,
              classDoc: queuedJob.classDoc,
              teacherUid: queuedJob.teacherUid,
              teacherName: queuedJob.teacherName,
              records: queuedJob.records,
            })
          : null;

      const todaySession = optimisticSession ?? serverSession;
      const isMarked = Boolean(todaySession);
      const isLocked = Boolean(serverSession?.isLocked ?? todaySession?.isLocked);

      const students: StudentRosterItem[] = roster.map((student) => {
        const recordedStatus = todaySession?.records[student.id];
        const status: AttendanceStatus =
          recordedStatus === "present" ||
          recordedStatus === "absent" ||
          recordedStatus === "late"
            ? recordedStatus
            : "present";

        return {
          id: student.id,
          rollNo: student.rollNo,
          name: student.name,
          guardianName: student.guardianName,
          guardianPhone: student.guardianPhone,
          status,
        };
      });

      return {
        id: classDoc.id,
        name: classDoc.name,
        subject: classDoc.subject,
        section: classDoc.section,
        time: classDoc.time,
        room: classDoc.room,
        studentCount: studentsLoaded ? roster.length : classDoc.studentCount,
        studentsLoaded,
        isMarked,
        isLocked,
        markedByName: todaySession?.markedByName ?? "",
        syncStatus: queuedJob?.status ?? null,
        syncError: queuedJob?.lastError ?? null,
        students,
        rawClassDoc: classDoc,
        todaySession,
      };
    });
  }, [
    assignedClasses,
    attendanceByKey,
    attendanceJobsBySessionId,
    studentsByKey,
    studentsLoadedByKey,
    teacherUid,
    todayDateKey,
  ]);

  const recentSessions = useMemo<AttendanceDoc[]>(() => {
    const list: AttendanceDoc[] = [];
    for (const [key, docVal] of Object.entries(attendanceByKey)) {
      if (key.startsWith(`${teacherUid}::`) && docVal) {
        list.push(docVal);
      }
    }
    return list.sort((a, b) => b.date.localeCompare(a.date));
  }, [attendanceByKey, teacherUid]);

  const getClassById = useCallback(
    (classId: string) => classes.find((item) => item.id === classId),
    [classes]
  );

  const getDraftForClass = useCallback(
    (classId: string) => {
      const sessionId = buildAttendanceSessionId(todayDateKey, classId);
      return draftsBySession[sessionId];
    },
    [draftsBySession, todayDateKey]
  );

  const setDraftForClass = useCallback(
    (classId: string, draft: Record<string, AttendanceStatus>) => {
      if (!teacherUid) return;
      const sessionId = buildAttendanceSessionId(todayDateKey, classId);
      const next = { ...draftsRef.current };
      if (Object.keys(draft).length === 0) {
        delete next[sessionId];
      } else {
        next[sessionId] = draft;
      }
      draftsRef.current = next;
      setDraftsBySession(next);
      void saveAttendanceDraftsMap(teacherUid, next);
    },
    [teacherUid, todayDateKey]
  );

  const clearDraftForClass = useCallback(
    (classId: string) => {
      setDraftForClass(classId, {});
    },
    [setDraftForClass]
  );

  const saveClassAttendance = useCallback(
    async (
      classId: string,
      updatedStudents: StudentRosterItem[]
    ): Promise<{ queuedOffline: boolean }> => {
      if (!teacherUid) {
        throw new Error("You must be signed in to save attendance.");
      }

      const targetClass = assignedClasses.find((item) => item.id === classId);
      if (!targetClass) {
        throw new Error(
          "This class is no longer assigned to you. Please refresh."
        );
      }

      const attendanceKey = `${teacherUid}::${todayDateKey}::${classId}`;
      if (attendanceByKeyRef.current[attendanceKey]?.isLocked) {
        throw new Error(
          "Attendance for this date has been locked by your administrator."
        );
      }

      const rawRecords: Record<string, AttendanceStatus> = {};
      for (const student of updatedStudents) {
        rawRecords[student.id] = student.status;
      }
      const records = sanitizeAttendanceRecords(rawRecords);
      const sessionId = buildAttendanceSessionId(todayDateKey, classId);

      // 1. Optimistic local state + cache + clear draft
      const optimisticDoc = buildOptimisticAttendanceDoc({
        date: todayDateKey,
        classDoc: targetClass,
        teacherUid,
        teacherName,
        records,
      });

      const nextAttendanceMap = {
        ...attendanceByKeyRef.current,
        [attendanceKey]: optimisticDoc,
      };
      attendanceByKeyRef.current = nextAttendanceMap;
      setAttendanceByKey(nextAttendanceMap);
      clearDraftForClass(classId);

      // 2. Durable outbox enqueue BEFORE trying network so crash/offline never loses data
      const now = Date.now();
      const job: AttendanceSyncJob = {
        id: sessionId,
        type: "attendance",
        teacherUid,
        date: todayDateKey,
        classId,
        classDoc: targetClass,
        teacherName,
        records,
        queuedAt: now,
        updatedAt: now,
        attempts: 0,
        status: "pending",
        lastError: null,
      };

      const updatedOutbox = await upsertSyncQueueItem(teacherUid, job);
      const protectedIds = new Set(updatedOutbox.map((item) => item.id));
      await saveCachedAttendanceMap(
        teacherUid,
        stripUidFromAttendanceMap(teacherUid, nextAttendanceMap),
        protectedIds
      );

      // 3. Flush immediately if online
      const reachable = await checkInternetReachability();
      if (!reachable) {
        return { queuedOffline: true };
      }

      const flushResult = await flushSyncOutbox(teacherUid);
      const remainingJob = getOutboxSnapshot(teacherUid).find(
        (item) => item.id === sessionId
      );

      if (flushResult.stoppedOffline || remainingJob?.status === "pending") {
        return { queuedOffline: true };
      }

      if (
        remainingJob &&
        (remainingJob.status === "conflict_locked" ||
          remainingJob.status === "failed")
      ) {
        throw new Error(
          remainingJob.lastError ||
            "Attendance could not be synced to Firestore."
        );
      }

      const updatedSyncTime = await loadLastSyncedAt(teacherUid);
      setLastSyncedAt(updatedSyncTime ?? Date.now());
      return { queuedOffline: false };
    },
    [
      assignedClasses,
      clearDraftForClass,
      teacherName,
      teacherUid,
      todayDateKey,
    ]
  );

  const retrySyncItem = useCallback(
    async (itemId: string) => {
      if (!teacherUid) return;
      await retrySyncQueueItem(teacherUid, itemId);
      await syncNow(false);
    },
    [syncNow, teacherUid]
  );

  const discardSyncItem = useCallback(
    async (itemId: string) => {
      if (!teacherUid) return;
      await removeSyncQueueItem(teacherUid, itemId);
    },
    [teacherUid]
  );

  const clearOfflineCache = useCallback(async () => {
    if (!teacherUid) return;
    await clearSafeCachedData(teacherUid);
  }, [teacherUid]);

  const pendingSyncCount = useMemo(
    () =>
      outboxItems.filter(
        (item) => item.status === "pending" || item.status === "syncing"
      ).length,
    [outboxItems]
  );

  const conflictCount = useMemo(
    () =>
      outboxItems.filter(
        (item) =>
          item.status === "conflict_locked" || item.status === "failed"
      ).length,
    [outboxItems]
  );

  const isSyncing = useMemo(
    () => outboxItems.some((item) => item.status === "syncing"),
    [outboxItems]
  );

  const isLoading = hasActiveTeacherSession && !classesLoaded;
  const errorMessage =
    hasActiveTeacherSession
      ? (classesState?.uid === teacherUid ? classesState.error : null) ??
        detailError
      : null;

  return (
    <ClassesContext.Provider
      value={{
        classes,
        todayDateKey,
        isLoading,
        errorMessage,
        isOnline,
        isSyncing,
        pendingSyncCount,
        conflictCount,
        outboxItems,
        lastSyncedAt,
        recentSessions,
        getClassById,
        saveClassAttendance,
        getDraftForClass,
        setDraftForClass,
        clearDraftForClass,
        syncNow,
        retrySyncItem,
        discardSyncItem,
        clearOfflineCache,
      }}
    >
      {children}
    </ClassesContext.Provider>
  );
}

export function useClasses(): ClassesContextValue {
  const context = useContext(ClassesContext);
  if (!context) {
    throw new Error("useClasses must be used within a ClassesProvider.");
  }
  return context;
}
