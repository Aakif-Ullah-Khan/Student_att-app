import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Timestamp,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { reportNetworkOnline } from "@/lib/networkStatus";
import type { ClassDoc } from "@/lib/classService";

export const ATTENDANCE_COLLECTION = "attendance";

export type AttendanceStatus = "present" | "absent" | "late";

export interface AttendanceSummary {
  present: number;
  absent: number;
  late: number;
  total: number;
}

export interface AttendanceDoc {
  id: string;
  date: string;
  classId: string;
  className: string;
  subject: string;
  teacherId: string;
  markedByUid: string;
  markedByName: string;
  isLocked: boolean;
  summary: AttendanceSummary;
  records: Record<string, AttendanceStatus>;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

/**
 * Returns local calendar date in YYYY-MM-DD format (matches Admin Panel formatters).
 */
export function getTodayDateKey(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function buildAttendanceSessionId(date: string, classId: string): string {
  return `${date}_${classId}`;
}

export function computeAttendanceSummary(
  records: Record<string, AttendanceStatus>
): AttendanceSummary {
  const values = Object.values(records);
  let present = 0;
  let absent = 0;
  let late = 0;

  for (const status of values) {
    if (status === "present") present += 1;
    else if (status === "absent") absent += 1;
    else if (status === "late") late += 1;
  }

  return {
    present,
    absent,
    late,
    total: values.length,
  };
}

function mapAttendanceDoc(
  id: string,
  data: Record<string, unknown>
): AttendanceDoc {
  const rawRecords =
    data.records && typeof data.records === "object"
      ? (data.records as Record<string, AttendanceStatus>)
      : {};
  const computed = computeAttendanceSummary(rawRecords);
  const rawSummary =
    data.summary && typeof data.summary === "object"
      ? (data.summary as Partial<AttendanceSummary>)
      : undefined;

  return {
    id: typeof data.id === "string" ? data.id : id,
    date: typeof data.date === "string" ? data.date : "",
    classId: typeof data.classId === "string" ? data.classId : "",
    className: typeof data.className === "string" ? data.className : "",
    subject: typeof data.subject === "string" ? data.subject : "",
    teacherId: typeof data.teacherId === "string" ? data.teacherId : "",
    markedByUid:
      typeof data.markedByUid === "string" ? data.markedByUid : "",
    markedByName:
      typeof data.markedByName === "string" ? data.markedByName : "",
    isLocked: Boolean(data.isLocked),
    summary: {
      present:
        typeof rawSummary?.present === "number"
          ? rawSummary.present
          : computed.present,
      absent:
        typeof rawSummary?.absent === "number"
          ? rawSummary.absent
          : computed.absent,
      late:
        typeof rawSummary?.late === "number"
          ? rawSummary.late
          : computed.late,
      total:
        typeof rawSummary?.total === "number"
          ? rawSummary.total
          : computed.total,
    },
    records: rawRecords,
    createdAt: (data.createdAt as Timestamp | undefined) ?? null,
    updatedAt: (data.updatedAt as Timestamp | undefined) ?? null,
  };
}

/**
 * Subscribes to a single class's attendance doc (`attendance/{YYYY-MM-DD_classId}`).
 * Firestore rules explicitly allow `get` on non-existent docs for assigned teachers.
 */
export function subscribeTodayAttendanceForClass(
  classId: string,
  date: string,
  onData: (session: AttendanceDoc | null) => void,
  onError: (error: unknown) => void
): Unsubscribe {
  const sessionId = buildAttendanceSessionId(date, classId);
  return onSnapshot(
    doc(db, ATTENDANCE_COLLECTION, sessionId),
    (snapshot) => {
      if (!snapshot.metadata.fromCache) {
        reportNetworkOnline();
      }
      if (!snapshot.exists()) {
        onData(null);
        return;
      }
      onData(mapAttendanceDoc(snapshot.id, snapshot.data()));
    },
    onError
  );
}

export interface SaveClassAttendanceInput {
  date: string;
  classDoc: ClassDoc;
  teacherUid: string;
  teacherName: string;
  records: Record<string, AttendanceStatus>;
}

export function sanitizeAttendanceRecords(
  records: Record<string, AttendanceStatus>
): Record<string, AttendanceStatus> {
  const sanitized: Record<string, AttendanceStatus> = {};
  for (const [studentId, status] of Object.entries(records)) {
    if (
      studentId &&
      (status === "present" || status === "absent" || status === "late")
    ) {
      sanitized[studentId] = status;
    }
  }
  return sanitized;
}

/**
 * Builds a local optimistic AttendanceDoc so UI reflects offline saves instantaneously.
 */
export function buildOptimisticAttendanceDoc({
  date,
  classDoc,
  teacherUid,
  teacherName,
  records,
}: SaveClassAttendanceInput): AttendanceDoc {
  const sessionId = buildAttendanceSessionId(date, classDoc.id);
  const sanitizedRecords = sanitizeAttendanceRecords(records);

  return {
    id: sessionId,
    date,
    classId: classDoc.id,
    className: (classDoc.name.trim() || "Class").slice(0, 100),
    subject: (classDoc.subject.trim() || "General").slice(0, 100),
    teacherId: teacherUid,
    markedByUid: teacherUid,
    markedByName: (teacherName.trim() || "Teacher").slice(0, 100),
    isLocked: false,
    summary: computeAttendanceSummary(sanitizedRecords),
    records: sanitizedRecords,
    createdAt: null,
    updatedAt: null,
  };
}

/**
 * Creates or updates `attendance/{date}_{classId}` strictly following the shared Firestore security rules.
 */
export async function saveClassAttendanceToFirestore({
  date,
  classDoc,
  teacherUid,
  teacherName,
  records,
}: SaveClassAttendanceInput): Promise<void> {
  const sessionId = buildAttendanceSessionId(date, classDoc.id);
  const sessionRef = doc(db, ATTENDANCE_COLLECTION, sessionId);

  const sanitizedRecords = sanitizeAttendanceRecords(records);

  const summary = computeAttendanceSummary(sanitizedRecords);
  const safeClassName = (classDoc.name.trim() || "Class").slice(0, 100);
  const safeSubject = (classDoc.subject.trim() || "General").slice(0, 100);
  const safeMarkerName = (teacherName.trim() || "Teacher").slice(0, 100);

  const existingSnap = await getDoc(sessionRef);
  if (existingSnap.exists()) {
    const existingData = existingSnap.data();
    if (existingData.isLocked === true) {
      throw new Error(
        "Attendance for this date has been locked by your administrator."
      );
    }

    await updateDoc(sessionRef, {
      className: safeClassName,
      subject: safeSubject,
      markedByUid: teacherUid,
      markedByName: safeMarkerName,
      isLocked: false,
      summary,
      records: sanitizedRecords,
      updatedAt: serverTimestamp(),
    });
    return;
  }

  await setDoc(sessionRef, {
    id: sessionId,
    date,
    classId: classDoc.id,
    className: safeClassName,
    subject: safeSubject,
    teacherId: teacherUid,
    markedByUid: teacherUid,
    markedByName: safeMarkerName,
    isLocked: false,
    summary,
    records: sanitizedRecords,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}
