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
import { getFirebaseAuthErrorMessage } from "@/lib/authErrors";
import {
  getTodayDateKey,
  saveClassAttendanceToFirestore,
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
  students: StudentRosterItem[];
  rawClassDoc: ClassDoc;
  todaySession: AttendanceDoc | null;
}

interface ClassesContextValue {
  classes: ClassSession[];
  todayDateKey: string;
  isLoading: boolean;
  errorMessage: string | null;
  getClassById: (classId: string) => ClassSession | undefined;
  saveClassAttendance: (
    classId: string,
    updatedStudents: StudentRosterItem[]
  ) => Promise<void>;
}

const ClassesContext = createContext<ClassesContextValue | undefined>(undefined);

interface AssignedClassesState {
  uid: string;
  items: ClassDoc[];
  error: string | null;
}

export function ClassesProvider({ children }: { children: React.ReactNode }) {
  const { user, userProfile, displayName, isTeacherApproved } = useAuth();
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
  const [detailError, setDetailError] = useState<string | null>(null);

  const studentUnsubsRef = useRef<Map<string, () => void>>(new Map());
  const attendanceUnsubsRef = useRef<Map<string, () => void>>(new Map());

  // Refresh todayDateKey if app stays open across midnight
  useEffect(() => {
    const subscription = AppState.addEventListener(
      "change",
      (nextState: AppStateStatus) => {
        if (nextState === "active") {
          const current = getTodayDateKey();
          setTodayDateKey((prev) => (prev === current ? prev : current));
        }
      }
    );

    return () => {
      subscription.remove();
    };
  }, []);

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

  // Subscribe to classes assigned to the currently approved teacher
  useEffect(() => {
    if (!hasActiveTeacherSession) {
      cleanupAllDetailListeners();
      return;
    }

    const unsubscribe = subscribeAssignedClasses(
      teacherUid,
      (items) => {
        setClassesState({ uid: teacherUid, items, error: null });
        setDetailError(null);
      },
      (error) => {
        setClassesState({
          uid: teacherUid,
          items: [],
          error: getFirebaseAuthErrorMessage(error),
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

      if (!studentUnsubsRef.current.has(studentKey)) {
        const unsubStudents = subscribeClassStudents(
          classId,
          (students) => {
            setStudentsByKey((prev) => ({
              ...prev,
              [studentKey]: students,
            }));
            setStudentsLoadedByKey((prev) => ({
              ...prev,
              [studentKey]: true,
            }));
          },
          (error) => {
            setStudentsLoadedByKey((prev) => ({
              ...prev,
              [studentKey]: true,
            }));
            setDetailError(getFirebaseAuthErrorMessage(error));
          }
        );
        studentUnsubsRef.current.set(studentKey, unsubStudents);
      }

      if (!attendanceUnsubsRef.current.has(attendanceKey)) {
        const unsubAttendance = subscribeTodayAttendanceForClass(
          classId,
          todayDateKey,
          (session) => {
            setAttendanceByKey((prev) => ({
              ...prev,
              [attendanceKey]: session,
            }));
          },
          (error) => {
            setDetailError(getFirebaseAuthErrorMessage(error));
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

  const classes = useMemo<ClassSession[]>(() => {
    return assignedClasses.map((classDoc) => {
      const studentKey = `${teacherUid}::${classDoc.id}`;
      const attendanceKey = `${teacherUid}::${todayDateKey}::${classDoc.id}`;

      const roster = studentsByKey[studentKey] ?? [];
      const studentsLoaded = Boolean(studentsLoadedByKey[studentKey]);
      const todaySession = attendanceByKey[attendanceKey] ?? null;
      const isMarked = Boolean(todaySession);
      const isLocked = Boolean(todaySession?.isLocked);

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
        students,
        rawClassDoc: classDoc,
        todaySession,
      };
    });
  }, [
    assignedClasses,
    attendanceByKey,
    studentsByKey,
    studentsLoadedByKey,
    teacherUid,
    todayDateKey,
  ]);

  const getClassById = useCallback(
    (classId: string) => classes.find((item) => item.id === classId),
    [classes]
  );

  const saveClassAttendance = useCallback(
    async (classId: string, updatedStudents: StudentRosterItem[]) => {
      if (!teacherUid) {
        throw new Error("You must be signed in to save attendance.");
      }

      const targetClass = assignedClasses.find((item) => item.id === classId);
      if (!targetClass) {
        throw new Error(
          "This class is no longer assigned to you. Please refresh."
        );
      }

      const records: Record<string, AttendanceStatus> = {};
      for (const student of updatedStudents) {
        records[student.id] = student.status;
      }

      await saveClassAttendanceToFirestore({
        date: todayDateKey,
        classDoc: targetClass,
        teacherUid,
        teacherName,
        records,
      });
    },
    [assignedClasses, teacherName, teacherUid, todayDateKey]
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
        getClassById,
        saveClassAttendance,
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
