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
import { DEFAULT_ROLE, type UserRole } from "@/lib/roles";

export const USERS_COLLECTION = "users";

export type ApprovalStatus = "pending" | "approved" | "rejected";

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  role: UserRole;
  approvalStatus: ApprovalStatus;
  isActive: boolean;
  rejectionReason?: string;
  approvedBy?: string | null;
  approvedAt?: Timestamp | null;
  phone?: string;
  department?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface CreateUserProfileInput {
  uid: string;
  name: string;
  email: string;
  role?: UserRole;
}

function normalizeApprovalStatus(
  rawStatus: unknown,
  role: UserRole,
  rawIsActive: unknown
): ApprovalStatus {
  if (
    rawStatus === "pending" ||
    rawStatus === "approved" ||
    rawStatus === "rejected"
  ) {
    return rawStatus;
  }

  if (role === "admin") {
    return "approved";
  }

  return rawIsActive === true ? "approved" : "pending";
}

export function mapUserProfileSnapshot(
  uid: string,
  data: Record<string, unknown>
): UserProfile {
  const role: UserRole = data.role === "admin" ? "admin" : DEFAULT_ROLE;
  const approvalStatus = normalizeApprovalStatus(
    data.approvalStatus,
    role,
    data.isActive
  );
  const isActive =
    typeof data.isActive === "boolean"
      ? data.isActive
      : role === "admin";

  return {
    uid: typeof data.uid === "string" ? data.uid : uid,
    name: typeof data.name === "string" ? data.name : "",
    email: typeof data.email === "string" ? data.email : "",
    role,
    approvalStatus,
    isActive,
    rejectionReason:
      typeof data.rejectionReason === "string" ? data.rejectionReason : "",
    approvedBy:
      typeof data.approvedBy === "string" ? data.approvedBy : null,
    approvedAt: (data.approvedAt as Timestamp | undefined) ?? null,
    phone: typeof data.phone === "string" ? data.phone : "",
    department: typeof data.department === "string" ? data.department : "",
    createdAt: (data.createdAt as Timestamp | undefined) ?? null,
    updatedAt: (data.updatedAt as Timestamp | undefined) ?? null,
  };
}

/**
 * Saves a newly registered teacher's profile in Firestore at `users/{uid}`
 * with pending approval and inactive status until approved by an Admin.
 */
export async function saveUserProfile({
  uid,
  name,
  email,
  role = DEFAULT_ROLE,
}: CreateUserProfileInput): Promise<void> {
  const userRef = doc(db, USERS_COLLECTION, uid);
  await setDoc(userRef, {
    uid,
    name: name.trim(),
    email: email.trim().toLowerCase(),
    role,
    approvalStatus: "pending",
    isActive: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

/**
 * Fetches a user's profile document from Firestore by their Firebase Auth UID.
 */
export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const userRef = doc(db, USERS_COLLECTION, uid);
  const snapshot = await getDoc(userRef);

  if (!snapshot.exists()) {
    return null;
  }

  return mapUserProfileSnapshot(snapshot.id, snapshot.data());
}

/**
 * Subscribes to live changes on `users/{uid}` so admin approvals or suspensions take effect immediately.
 */
export function subscribeToUserProfile(
  uid: string,
  onData: (profile: UserProfile | null, meta: { fromCache: boolean }) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const userRef = doc(db, USERS_COLLECTION, uid);
  return onSnapshot(
    userRef,
    (snapshot) => {
      if (!snapshot.metadata.fromCache) {
        reportNetworkOnline();
      }
      if (!snapshot.exists()) {
        onData(null, { fromCache: snapshot.metadata.fromCache });
        return;
      }
      onData(mapUserProfileSnapshot(snapshot.id, snapshot.data()), {
        fromCache: snapshot.metadata.fromCache,
      });
    },
    (error) => {
      onError?.(error);
    }
  );
}

/**
 * Updates the user's name in Firestore at `users/{uid}` within teacher self-update rules.
 */
export async function updateUserProfileName(
  uid: string,
  name: string,
  fallbackEmail?: string | null
): Promise<void> {
  const userRef = doc(db, USERS_COLLECTION, uid);
  try {
    await updateDoc(userRef, {
      name: name.trim(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    const code =
      error &&
      typeof error === "object" &&
      "code" in error &&
      typeof (error as { code?: unknown }).code === "string"
        ? (error as { code: string }).code
        : "";
    if (code === "not-found") {
      await saveUserProfile({
        uid,
        name,
        email: fallbackEmail ?? "",
        role: DEFAULT_ROLE,
      });
      return;
    }
    throw error;
  }
}
