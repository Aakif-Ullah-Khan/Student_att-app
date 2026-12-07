import {
  collection,
  onSnapshot,
  query,
  where,
  type Timestamp,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { reportNetworkOnline } from "@/lib/networkStatus";

export const CLASSES_COLLECTION = "classes";
export const STUDENTS_SUBCOLLECTION = "students";

export interface ClassDoc {
  id: string;
  name: string;
  subject: string;
  section: string;
  room: string;
  time: string;
  teacherId: string | null;
  teacherName: string;
  studentCount: number;
  isArchived: boolean;
  createdBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface StudentDoc {
  id: string;
  classId: string;
  rollNo: string;
  name: string;
  guardianName: string;
  guardianPhone: string;
  isActive: boolean;
  createdBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

const naturalCollator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});

export function compareNatural(a: string, b: string): number {
  return naturalCollator.compare(a.trim(), b.trim());
}

function mapClassDoc(id: string, data: Record<string, unknown>): ClassDoc {
  return {
    id: typeof data.id === "string" ? data.id : id,
    name: typeof data.name === "string" ? data.name : "Untitled Class",
    subject: typeof data.subject === "string" ? data.subject : "General",
    section: typeof data.section === "string" ? data.section : "",
    room: typeof data.room === "string" ? data.room : "",
    time: typeof data.time === "string" ? data.time : "",
    teacherId: typeof data.teacherId === "string" ? data.teacherId : null,
    teacherName:
      typeof data.teacherName === "string" ? data.teacherName : "",
    studentCount:
      typeof data.studentCount === "number" ? data.studentCount : 0,
    isArchived: Boolean(data.isArchived),
    createdBy: typeof data.createdBy === "string" ? data.createdBy : "",
    createdAt: (data.createdAt as Timestamp | undefined) ?? null,
    updatedAt: (data.updatedAt as Timestamp | undefined) ?? null,
  };
}

function mapStudentDoc(
  id: string,
  classId: string,
  data: Record<string, unknown>
): StudentDoc {
  return {
    id: typeof data.id === "string" ? data.id : id,
    classId: typeof data.classId === "string" ? data.classId : classId,
    rollNo: typeof data.rollNo === "string" ? data.rollNo : "",
    name: typeof data.name === "string" ? data.name : "",
    guardianName:
      typeof data.guardianName === "string" ? data.guardianName : "",
    guardianPhone:
      typeof data.guardianPhone === "string" ? data.guardianPhone : "",
    isActive: data.isActive !== false,
    createdBy: typeof data.createdBy === "string" ? data.createdBy : "",
    createdAt: (data.createdAt as Timestamp | undefined) ?? null,
    updatedAt: (data.updatedAt as Timestamp | undefined) ?? null,
  };
}

/**
 * Subscribes in real time to non-archived classes assigned to a specific teacher (`teacherId === teacherUid`).
 */
export function subscribeAssignedClasses(
  teacherUid: string,
  onData: (classes: ClassDoc[]) => void,
  onError: (error: unknown) => void
): Unsubscribe {
  const classesQuery = query(
    collection(db, CLASSES_COLLECTION),
    where("teacherId", "==", teacherUid),
    where("isArchived", "==", false)
  );

  return onSnapshot(
    classesQuery,
    (snapshot) => {
      if (!snapshot.metadata.fromCache) {
        reportNetworkOnline();
      }
      const items = snapshot.docs.map((docSnap) =>
        mapClassDoc(docSnap.id, docSnap.data())
      );
      items.sort((a, b) => {
        const byName = compareNatural(a.name, b.name);
        if (byName !== 0) return byName;
        const bySection = compareNatural(a.section, b.section);
        if (bySection !== 0) return bySection;
        return compareNatural(a.subject, b.subject);
      });
      onData(items);
    },
    onError
  );
}

/**
 * Subscribes in real time (read-only) to active students inside `classes/{classId}/students`.
 */
export function subscribeClassStudents(
  classId: string,
  onData: (students: StudentDoc[]) => void,
  onError: (error: unknown) => void
): Unsubscribe {
  const studentsQuery = query(
    collection(db, CLASSES_COLLECTION, classId, STUDENTS_SUBCOLLECTION),
    where("isActive", "==", true)
  );

  return onSnapshot(
    studentsQuery,
    (snapshot) => {
      if (!snapshot.metadata.fromCache) {
        reportNetworkOnline();
      }
      const items = snapshot.docs.map((docSnap) =>
        mapStudentDoc(docSnap.id, classId, docSnap.data())
      );
      items.sort((a, b) => {
        const byRoll = compareNatural(a.rollNo, b.rollNo);
        return byRoll !== 0 ? byRoll : compareNatural(a.name, b.name);
      });
      onData(items);
    },
    onError
  );
}
