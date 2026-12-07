import {
  doc,
  onSnapshot,
  type Timestamp,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { reportNetworkOnline } from "@/lib/networkStatus";

const SETTINGS_COLLECTION = "settings";
const APP_CONTROL_DOC_ID = "appControl";

export interface AppAnnouncement {
  enabled: boolean;
  title: string;
  message: string;
}

export interface AppControlSettings {
  allowSignup: boolean;
  enableLateStatus: boolean;
  attendanceLockHours: number;
  lowAttendanceThreshold: number;
  announcement: AppAnnouncement;
  updatedBy?: string;
  updatedAt?: Timestamp | null;
}

export const DEFAULT_APP_SETTINGS: AppControlSettings = {
  allowSignup: true,
  enableLateStatus: true,
  attendanceLockHours: 24,
  lowAttendanceThreshold: 75,
  announcement: {
    enabled: false,
    title: "",
    message: "",
  },
};

/**
 * Listens to `settings/appControl` configured by the Web Admin Panel.
 */
export function subscribeAppSettings(
  onData: (settings: AppControlSettings) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, SETTINGS_COLLECTION, APP_CONTROL_DOC_ID),
    (snapshot) => {
      if (!snapshot.metadata.fromCache) {
        reportNetworkOnline();
      }
      if (!snapshot.exists()) {
        onData(DEFAULT_APP_SETTINGS);
        return;
      }

      const data = snapshot.data();
      const rawAnnouncement =
        data.announcement && typeof data.announcement === "object"
          ? (data.announcement as Partial<AppAnnouncement>)
          : undefined;

      onData({
        allowSignup:
          typeof data.allowSignup === "boolean" ? data.allowSignup : true,
        enableLateStatus:
          typeof data.enableLateStatus === "boolean"
            ? data.enableLateStatus
            : true,
        attendanceLockHours:
          typeof data.attendanceLockHours === "number"
            ? data.attendanceLockHours
            : 24,
        lowAttendanceThreshold:
          typeof data.lowAttendanceThreshold === "number"
            ? data.lowAttendanceThreshold
            : 75,
        announcement: {
          enabled: Boolean(rawAnnouncement?.enabled),
          title:
            typeof rawAnnouncement?.title === "string"
              ? rawAnnouncement.title
              : "",
          message:
            typeof rawAnnouncement?.message === "string"
              ? rawAnnouncement.message
              : "",
        },
        updatedBy:
          typeof data.updatedBy === "string" ? data.updatedBy : undefined,
        updatedAt: (data.updatedAt as Timestamp | undefined) ?? null,
      });
    },
    (error) => {
      onError?.(error);
    }
  );
}
