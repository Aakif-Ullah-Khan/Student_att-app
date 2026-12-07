# Offline-First Architecture & Feature Specification (`Student_att-app`)

This document outlines **every feature in the Student Attendance mobile app (`Student_att-app`) that can be made Offline-First**, which features must remain **Online-Only**, how local storage & auto-sync will work alongside the **React Web Admin Panel** (`student-att-2b306`), and the **implementation checklist awaiting your confirmation** before coding begins.

---

## 1. Current Online-Only Gaps Found in the Codebase

After auditing `src/`, the app currently relies on live Firestore connections in ways that break or lose state offline:

1. **Auth Approval Gate Breaks on Offline Cold Start (`src/context/auth-context.tsx`, `src/app/_layout.tsx`)**
   - Firebase Auth session (`user`) already persists in `AsyncStorage` (`src/lib/firebase.native.ts`), **but `userProfile` (`users/{uid}`) is not cached locally**.
   - On cold start without internet, `subscribeToUserProfile` fails -> `userProfile` stays `null` -> `isTeacherApproved` evaluates to `false`, kicking an already-approved teacher back to `/pending-approval` (`"Waiting for Verification"`).
2. **React Native Firestore SDK Uses Memory-Only Cache (`src/lib/firebase.native.ts`, `src/lib/firebase.ts`)**
   - On iOS and Android, the Firebase Web JS SDK (`firebase/firestore`) cannot use IndexedDB, so all queried documents (`classes`, `students`, `attendance`, `settings/appControl`) live in memory only and disappear when the app restarts.
   - On Web (`src/lib/firebase.ts`), `getFirestore(app)` currently uses default memory cache instead of `persistentLocalCache(...)`.
3. **Assigned Classes & Student Rosters Hang or Wipe Offline (`src/context/classes-context.tsx`)**
   - `ClassesProvider` shows a continuous loading spinner (`"Loading Assigned Classes"` / `"Loading students from Firestore..."`) when offline on startup, and listener errors reset `items: []`.
4. **Attendance Save Fails Offline & Drafts Are Lost (`src/lib/attendanceService.ts`, `src/app/(tabs)/home/[classId].tsx`)**
   - `saveClassAttendanceToFirestore` calls `await getDoc(sessionRef)` before writing, which rejects immediately when offline.
   - Marked statuses (`draftStatuses`) only live in React `useState` RAM, so closing the app before tapping Save loses all unsaved roll-call changes.
5. **Settings Preferences Reset on Restart (`src/app/(tabs)/profile/index.tsx`, `src/app/(tabs)/profile/editprofile.tsx`)**
   - `remindersEnabled` and `dailySummaryEnabled` (`useState(true)`) are not saved locally and reset every launch.
   - Editing profile display name (`updateDisplayName`) requires immediate network access and fails offline.
6. **Admin Settings & Announcements Fallback to Defaults (`src/lib/settingsService.ts`)**
   - Until `settings/appControl` responds online, `enableLateStatus`, `allowSignup`, and the Admin announcement banner reset to `DEFAULT_APP_SETTINGS`.
7. **No Offline Status Banner or Pending Sync Indicator**
   - The app shows generic `"Service is temporarily unavailable"` errors instead of distinguishing **Offline Cached Mode**, **Saved Offline (Pending Sync)**, **Syncing...**, and **Admin Locked Conflict**.

---

## 2. Offline-First vs. Online-Only Feature Breakdown

### A. Core Features That Will Work 100% Offline-First

| # | Feature | Current Screen / File | Offline-First Behavior |
|---|---|---|---|
| 1 | **Persistent Approved Teacher Session Launch** | `src/context/auth-context.tsx`, `src/app/_layout.tsx` | Cache verified `UserProfile` per `uid` in `AsyncStorage`. Previously approved & active teachers open directly into **Home** offline without being redirected to `/pending-approval`. |
| 2 | **Cached Assigned Classes Dashboard** | `src/context/classes-context.tsx`, `src/app/(tabs)/home/index.tsx` | Persist assigned `ClassDoc[]` per `teacherUid`. Dashboard cards, stats (`Assigned`, `Present Rate`, `Pending`), and next-pending button load instantaneously from disk cache offline. |
| 3 | **Offline Student Roster & Search (Read-Only)** | `src/lib/classService.ts`, `src/app/(tabs)/home/[classId].tsx` | Persist active `StudentDoc[]` per `{teacherUid, classId}`. Teachers can open any synced class, search students by name/roll number, and mark attendance offline while keeping Admin-only student edit restrictions intact. |
| 4 | **Offline Attendance Marking, Updating & Outbox Queue** | `src/lib/attendanceService.ts`, `src/context/classes-context.tsx`, `src/app/(tabs)/home/[classId].tsx` | Removing the blocking `getDoc()` check for offline saves: saves update local today-attendance cache immediately (optimistic UI showing `Queued`) and add a persistent job to an `AsyncStorage` **Sync Outbox Queue** that survives app restarts and auto-uploads when online. |
| 5 | **Auto-Saved Unsaved Attendance Drafts** | `src/app/(tabs)/home/[classId].tsx` | Persist `draftStatuses` per `{teacherUid, date, classId}` so partially marked attendance survives phone calls, switching apps, or app restarts. Draft clears automatically on Save or Reset. |
| 6 | **Midnight / Multi-Day Safe Syncing** | `src/context/classes-context.tsx`, `src/lib/attendanceService.ts` | Queued attendance stores its exact `date` (`YYYY-MM-DD`). Even if marked offline on Monday and synced online on Tuesday morning, it writes cleanly to `attendance/{Monday}_{classId}` (unless locked by Admin). |
| 7 | **Offline Profile Preferences & Settings Persistence** | `src/app/(tabs)/profile/index.tsx` | Persist `Class Reminders` and `Daily Attendance Summary` toggles per `uid` in `AsyncStorage` so changes apply immediately offline and survive app restarts. |
| 8 | **Queued Profile Display Name Updates** | `src/app/(tabs)/profile/editprofile.tsx`, `src/context/auth-context.tsx` | Update display name locally right away when offline and queue the Firebase Auth + `users/{uid}` sync job to run automatically once reconnected. |
| 9 | **Cached Admin App Control & Announcements** | `src/lib/settingsService.ts`, `src/app/(tabs)/home/index.tsx` | Cache `settings/appControl` locally so `enableLateStatus` (whether the *Late* pill appears), `lowAttendanceThreshold`, `attendanceLockHours`, and the school announcement banner stay accurate offline. |
| 10 | **Offline Indicator, Pending Sync Badges & Sync Center** | New banner/status UI + `Home`, `[classId]`, `Profile` | Clear status pills/banners showing **Offline Mode**, **Saved Offline · Pending Sync (N)**, **Synced**, or **Conflict / Locked**, plus manual **Sync Now** & pull-to-refresh. |
| 11 | **Web IndexedDB Persistence** | `src/lib/firebase.ts` | Enable Firestore `persistentLocalCache({ tabManager: persistentMultipleTabManager() })` on Web alongside the unified storage/outbox layer. |
| 12 | **Safe Sign-Out Guard & Avatar Caching** | `src/app/(tabs)/profile/index.tsx`, `src/components/UserAvatar.tsx` | Warn teachers before signing out if unsynced offline attendance is still queued (preventing accidental data loss). `UserAvatar` already caches images via `expo-image` (`memory-disk`) with local initials fallback. |

---

### B. Features That MUST Stay Online-Only (Security & Server Requirements)

These actions require live verification from Firebase Auth or Admin state and cannot safely be spoofed offline:

| Feature | Screen / File | Behavior While Offline |
|---|---|---|
| **First-Time Sign In** | `src/app/(aut)/login.tsx` | Requires Firebase Auth server password check. Offline users see a clear *"Internet connection required to sign in"* message. *(Once signed in at least once, subsequent offline launches stay logged in automatically.)* |
| **New Teacher Registration (Sign Up)** | `src/app/(aut)/signup.tsx` | Requires Firebase Auth account creation + creating `users/{uid}` (`pending`). Shows clear offline notice. |
| **Forgot Password / Reset Email** | `src/app/(aut)/forgotpass.tsx`, `src/app/(tabs)/profile/index.tsx` | Requires Firebase Auth to dispatch the email link. Shows friendly offline message / disables trigger with explanation when offline. |
| **First-Time Teacher Approval / Suspension Checks** | `src/app/pending-approval.tsx` | A teacher who was never approved online (`pending`, `rejected`, or `isActive: false`) **cannot** unlock offline. Refreshing status offline explains connectivity is needed to check Admin approval. |
| **Receiving Brand-New Classes or Students** | `src/app/(tabs)/home/` | Newly assigned classes or newly enrolled students added by Admin in the Web Admin Panel appear as soon as the device goes online and syncs. |

---

## 3. Proposed Offline-First Architecture & Data Flow

```mermaid
flowchart LR
    UI["Screens (Home, Roster, Profile, Edit Profile)"]
    Ctx["AuthContext & ClassesContext"]
    MemCache["Local Cache Layer (AsyncStorage per UID)"]
    Outbox["Persistent Sync Outbox Queue (AsyncStorage)"]
    Net["Connectivity & AppState Monitor"]
    FB["Firebase Auth + Cloud Firestore"]

    UI --> Ctx
    Ctx <-->|"Instant Hydrate + Write-Through"| MemCache
    Ctx -->|"Offline Save / Profile Edit"| Outbox
    Net -->|"Online Restored / Foreground / Sync Now"| Outbox
    Outbox -->|"Conflict Check + setDoc / updateDoc"| FB
    FB -->|"Live onSnapshot Reconciliation"| Ctx
```

### Offline Attendance Save & Sync Lifecycle

```mermaid
sequenceDiagram
    participant T as Teacher (Mobile App)
    participant Local as Local Cache + Outbox (AsyncStorage)
    participant Net as Connectivity / Sync Worker
    participant FS as Cloud Firestore + Rules

    Note over T,Local: Device is Offline in Classroom
    T->>Local: Tap Save Attendance (2026-12-07_class-1)
    Local->>Local: Check cached isLocked != true
    Local->>Local: Save optimistic AttendanceDoc + enqueue job (pending)
    Local-->>T: UI shows "Saved Offline · Pending Sync" (Draft cleared)

    Note over T,FS: Teacher Leaves Classroom -> Internet Returns
    Net->>Local: Trigger Auto-Sync (network restored / foreground / manual)
    Local->>FS: Read attendance/2026-12-07_class-1
    alt Server doc has isLocked === true
        FS-->>Local: Locked by Admin
        Local->>Local: Mark item as "conflict_locked" (do NOT overwrite)
        Local-->>T: Alert/Badge: "Locked by Admin — could not upload"
    else Permission denied (class unassigned/archived)
        FS-->>Local: permission-denied
        Local->>Local: Mark item as "failed" with reason
    else Unlocked or does not exist
        Local->>FS: setDoc / updateDoc with serverTimestamp()
        FS-->>Local: Committed
        Local->>Local: Remove from Outbox, mark "Synced"
    end
```

---

## 4. Key Technical Design Rules & Edge Cases

1. **Per-User Cache Isolation (`teacherUid` Namespacing)**
   - All local storage keys (`userProfile`, `assignedClasses`, `students`, `attendance`, `drafts`, `outbox`, `preferences`) will be namespaced by `uid` (for example `@student_att/v1/user_{uid}/...`) so switching accounts on the same phone never leaks classes or drafts between teachers.
2. **Cache Pruning**
   - Cached daily attendance snapshots and drafts older than **14 days** (that are no longer in the pending Outbox Queue) are pruned automatically so `AsyncStorage` stays lightweight.
3. **Sync Conflict & Admin Authority Protection**
   - **Rule 1 — Admin Lock Always Wins**: If an Admin locked `attendance/{date}_{classId}` (`isLocked: true`) before the teacher came back online, the sync worker stops updating that record, preserves the teacher's queued data locally for review, and flags it clearly as **Locked by Admin**.
   - **Rule 2 — Server Unassignment**: If Admin unassigned the class or disabled the teacher (`approvalStatus !== "approved"` / `isActive === false`), Firestore rules reject the write; the sync worker catches `permission-denied` instead of looping forever.
   - **Rule 3 — Read-Only Students**: Student additions/edits/removals continue to come strictly from Admin (`onSnapshot` -> local cache refresh when online).
4. **Offline-Queued `serverTimestamp()` Handling**
   - Queued local records track client `queuedAt` (`ISO string` / epoch ms) for UI display (`"Saved offline at 9:15 AM"`), and attach Firestore `serverTimestamp()` only when writing to Firestore during online sync.
5. **Connectivity Detection Strategy (Confirmation Needed Below)**
   - **Option A (Recommended — Official Expo Module `expo-network`)**: Installs `expo-network` via `npx expo install expo-network` for instant native OS reachability detection (`isConnected && isInternetReachable`) + Web `navigator.onLine`. *Note: Because `expo-network` contains native code and is not currently in `ios/Podfile.lock`, custom dev builds / APKs will need a fresh native build (`npx expo run:ios|android` or EAS build) — Expo Go already includes it.*
   - **Option B (Zero Native Rebuild)**: Uses `AppState`, Firestore listener status/errors, Web `navigator.onLine`, and lightweight network reachability checks without adding any new native dependency.

---

## 5. Implementation Scope Summary (Files Planned)

When confirmed, changes will follow the existing codebase conventions (`src/lib/`, `src/context/`, `src/components/`, `src/app/`):

- **New Modules**:
  - `src/lib/offlineStorage.ts` — Typed `AsyncStorage` cache helpers, per-UID key scoping, preference persistence, and cache cleanup.
  - `src/lib/syncQueue.ts` — Persistent Outbox Queue engine (enqueue attendance / profile name updates, retry backoff, conflict handling, status listeners).
  - `src/lib/networkStatus.ts` — Unified online/offline + `"Sync Now"` hook/manager (using Option A or Option B per your choice).
  - `src/components/SyncStatusBanner.tsx` — Reusable offline & pending-sync banner / pill (using `LiquidGlassSurface` on iOS) + Sync Queue summary modal/drawer if items need attention.
- **Updated Modules**:
  - `src/lib/firebase.ts` — Add Web `persistentLocalCache` + `persistentMultipleTabManager()`.
  - `src/context/auth-context.tsx` — Cache/hydrate `UserProfile` + `AppControlSettings`, offline queued `updateDisplayName`, safe sign-out check.
  - `src/context/classes-context.tsx` — Hydrate cached classes/students/attendance, keep cached data on offline errors, write-through optimistic attendance + auto-sync queue integration, expose `pendingSyncCount`, `syncState`, `syncNow()`, `lastSyncedAt`.
  - `src/lib/attendanceService.ts` — Split pure Firestore commit logic so queued saves work cleanly without blocking offline `getDoc()`.
  - `src/app/(tabs)/home/index.tsx` — Show offline/sync banner, per-class `Saved Offline · Queued` badge, pull-to-refresh / manual Sync button.
  - `src/app/(tabs)/home/[classId].tsx` — Persist unsaved `draftStatuses`, show queued/synced status badge, allow offline save cleanly.
  - `src/app/(tabs)/profile/index.tsx` & `editprofile.tsx` — Persist preference switches offline, show Pending Sync & Offline Cache row (+ 3-dot menu *Sync Now* / *Clear Synced Cache*), warn before sign-out if unsynced queue items exist, support offline queued name edits.
  - `src/app/(aut)/login.tsx`, `signup.tsx`, `forgotpass.tsx`, `src/app/pending-approval.tsx` — Friendly offline awareness messages for online-only actions.

---

## 6. Please Confirm Before Implementation

Please reply to confirm these **3 decisions** so we can start building right away:

1. **Feature List**: Do you want **all 12 Offline-First features** in Section 2A (including offline draft saving, offline attendance queue + auto-sync, persistent profile settings toggles, offline Edit Profile name queue, and Admin settings/announcement cache)?
2. **Connectivity Detection**: Should we install **`expo-network`** (Option A — instant native OS offline detection, requires rebuilding dev client/APK if you use custom native builds instead of Expo Go) OR keep **Zero Native Rebuild** (Option B — pure JS + Firestore listener/network check)?
3. **Optional Extras** (Yes / No for each):
   - Show a **"Pending Sync Queue" details view** (accessible from the Sync banner / Profile 3-dot menu) listing exact classes/dates waiting to upload or locked by Admin?
   - Cache the **last 7–14 days of synced attendance summaries** locally so teachers can inspect recent past attendance offline?
