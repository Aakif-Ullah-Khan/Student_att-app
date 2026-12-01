# Complete Architecture & Implementation Guide: Student Attendance App + React Web Admin Panel

This document provides a **complete, start-to-end technical analysis and implementation blueprint** for connecting the existing **Expo / React Native Teacher App** (`Student_att-app`) and a new **React Web Admin Panel** to the **same Firebase project (`student-att-2b306`)**.

---

## Table of Contents

1. [Current App Analysis (`Student_att-app`)](#1-current-app-analysis-student_att-app)
2. [Target System Requirements & Rules](#2-target-system-requirements--rules)
3. [End-to-End Architecture & Flow Diagrams](#3-end-to-end-architecture--flow-diagrams)
   - [3.1 Overall System Architecture](#31-overall-system-architecture)
   - [3.2 Mobile App Flow (Teacher Lifecycle)](#32-mobile-app-flow-teacher-lifecycle)
   - [3.3 React Web Admin Panel Flow (Admin Lifecycle)](#33-react-web-admin-panel-flow-admin-lifecycle)
   - [3.4 Real-Time Sync & Permission Sequence](#34-real-time-sync--permission-sequence)
   - [3.5 Database Schema & Data Flow Diagrams](#35-database-schema--data-flow-diagrams)
4. [Shared Firebase Setup & Firestore Schema (`student-att-2b306`)](#4-shared-firebase-setup--firestore-schema-student-att-2b306)
   - [4.1 Firebase Services Checklist](#41-firebase-services-checklist)
   - [4.2 Firestore Collections & Document Schemas](#42-firestore-collections--document-schemas)
   - [4.3 Firestore Security Rules (`firestore.rules`)](#43-firestore-security-rules-firestorerules)
   - [4.4 Required Firestore Indexes (`firestore.indexes.json`)](#44-required-firestore-indexes-firestoreindexesjson)
   - [4.5 Bootstrapping the First Admin Account](#45-bootstrapping-the-first-admin-account)
5. [Mobile App Updates Required (`Student_att-app`)](#5-mobile-app-updates-required-student_att-app)
6. [React Web Admin Panel: Step-by-Step Build Guide](#6-react-web-admin-panel-step-by-step-build-guide)
   - [6.1 Tech Stack & Project Setup](#61-tech-stack--project-setup)
   - [6.2 Connecting the Same Firebase Config](#62-connecting-the-same-firebase-config)
   - [6.3 Recommended Folder Structure](#63-recommended-folder-structure)
   - [6.4 Admin Authentication & Route Guard](#64-admin-authentication--route-guard)
   - [6.5 Core Pages & Features Breakdown](#65-core-pages--features-breakdown)
7. [End-to-End Testing & Verification Checklist](#7-end-to-end-testing--verification-checklist)
8. [Deployment Checklist (Firebase Hosting + Rules)](#8-deployment-checklist-firebase-hosting--rules)

---

## 1. Current App Analysis (`Student_att-app`)

### Tech Stack Observed in the Codebase
- **Framework**: Expo SDK 58 (`expo ~58.0.26`), React Native `0.88.1`, React `19.3.0`, Expo Router `~58.0.32` (`package.json`)
- **Firebase SDK**: `firebase ^13.4.0`
- **Firebase Project**: `student-att-2b306` configured in `src/lib/firebaseConfig.ts`
  - Web & SSR initialization: `src/lib/firebase.ts`
  - React Native initialization (with `AsyncStorage` persistence & `experimentalForceLongPolling: true`): `src/lib/firebase.native.ts`

### What Already Works
1. **Authentication Flow (`src/app/(aut)/` + `src/context/auth-context.tsx`)**:
   - `login.tsx`: Email/password sign-in, Remember Me toggle, Forgot Password link.
   - `signup.tsx`: Teacher registration (`teacherName`, `email`, `password`) using `createUserWithEmailAndPassword` and saving a user doc to Firestore `users/{uid}` via `saveUserProfile` (`src/lib/userService.ts`). Rolls back the Auth user if Firestore write fails.
   - `forgotpass.tsx`: Password reset email flow.
2. **Role Foundation (`src/lib/roles.ts`)**:
   - Defines `UserRole = "teacher" | "admin"` and `DEFAULT_ROLE = "teacher"`.
   - `resolveUserRole()` checks `profile?.role === "admin"` or Firebase custom claims (`role === "admin"` / `admin === true`).
3. **Route Protection (`src/app/_layout.tsx`)**:
   - Uses `<Stack.Protected>` to separate `(aut)` (logged out) and `(tabs)` (logged in).
4. **Teacher UI (`src/app/(tabs)/`)**:
   - `home/index.tsx`: Teacher greeting, Pending Classes banner, summary stats (`Classes`, `Present Rate`, `Pending`), and list of class cards.
   - `home/[classId].tsx`: Student roster search, `All Present` quick button, 3-state attendance selector (`Present`, `Absent`, `Late`), and `Save Attendance` button. Importantly, **there is no UI for adding, editing, or deleting students**.
   - `profile/index.tsx` & `profile/editprofile.tsx`: View profile, edit name (`users/{uid}`), send password reset email, sign out.

### Critical Gaps Found (Must Fix Before Production)

| # | Current Behavior in Codebase | Why It Conflicts With Target Requirements | Required Fix |
| --- | --- | --- | --- |
| **1** | **Instant Access After Signup**: `src/app/_layout.tsx` only checks `guard={Boolean(user)}`. `saveUserProfile` only stores `uid, name, email, role, createdAt, updatedAt`. | Any newly signed-up teacher can immediately enter `(tabs)/home` without admin verification/approval. | Add `approvalStatus: "pending"` and `isActive: false` on signup, listen to `users/{uid}` in real time, and route unapproved teachers to a locked **Pending Approval** screen. |
| **2** | **Hardcoded Mock Classes & Students**: `src/context/classes-context.tsx` loads `INITIAL_CLASSES` from `src/data/classes.ts` (4 mock classes, 24 mock students) and saves attendance only in React memory. | Newly created teachers automatically see mock classes; attendance is lost on app reload; admin changes in Firestore will never appear in the app. | Replace `INITIAL_CLASSES` with live Firestore queries filtered by `teacherId == currentUser.uid`, read students from `classes/{classId}/students`, and save attendance to `attendance/{date_classId}`. |
| **3** | **No Empty-State UI for Unassigned Teachers**: `home/index.tsx` assumes `classes` always has items. | Approved teachers with 0 assigned classes need a clear message instead of a blank list and dead `Take Attendance` button. | Show a clean empty state (*"No classes assigned yet — contact your administrator"*) and disable the action button when `classes.length === 0`. |
| **4** | **No Firestore Security Rules in Repo**: No `firestore.rules` file exists in the repository. | Without server-side rules, any authenticated user could bypass the UI and write to classes, students, or change their own `role`/`approvalStatus`. | Deploy strict `firestore.rules` enforcing Admin-only writes on `classes`, `students`, and teacher approval fields. |
| **5** | **Local-Only Profile Switches**: `remindersEnabled` and `dailySummaryEnabled` in `profile/index.tsx` only use `useState(true)`. | Preferences do not persist across sessions. | Optional: persist preferences under `users/{uid}.preferences` or remove unused toggles until push notifications are added. |
| **6** | **Admin Role on Mobile App**: Currently `RootNavigator` lets `role === "admin"` enter the teacher `(tabs)` group. | Admin management will live on the **React Web Admin Panel**, not the mobile teacher app (unless you explicitly want both). | Decide whether Admins signing into mobile are shown an info screen directing them to the Web Admin Portal, or allowed read-only access. |

> **Note on `docs/ADMIN_PANEL.md`**: An earlier spec in `docs/ADMIN_PANEL.md` proposed building an `(admin)` tab group inside the Expo app. Since your architecture uses a **separate React Web Admin Panel**, use **this guide** as the primary blueprint while reusing the shared Firestore schema concepts.

---

## 2. Target System Requirements & Rules

1. **Teacher Signup (Mobile App)**:
   - Teacher creates an account with Name, Email, and Password.
   - Account is created with `role: "teacher"`, `approvalStatus: "pending"`, `isActive: false`, and **0 assigned classes**.
   - Teacher is immediately blocked from Home, Classes, Students, and Attendance until an Admin approves them.
2. **Teacher Approval (React Web Admin Panel)**:
   - Admin views all pending teachers in the Web Admin Panel.
   - Admin clicks **Approve** -> sets `approvalStatus: "approved"` and `isActive: true` (or **Reject / Disable** if unauthorized).
   - Mobile app detects the status update (live via `onSnapshot` or on Refresh/Login) and unlocks the Teacher Home screen.
3. **Class Creation & Teacher Assignment (Admin-Only)**:
   - Admin creates, edits, or archives classes in the Web Admin Panel.
   - Admin assigns (or reassigns) a class to a specific approved teacher (`teacherId`, `teacherName`).
   - Teacher's mobile app displays **only** classes where `teacherId === currentUser.uid` and `isArchived === false`.
4. **Student Roster Management (Admin-Only)**:
   - Admin adds, edits, transfers, or deletes/deactivates students inside any class.
   - Teachers have **zero permission** (both in Mobile UI and in Firestore Security Rules) to add, edit, or delete students.
   - Teachers can **only view** the student roster of their assigned classes and **mark attendance** (`present`, `absent`, `late`).
5. **Shared Firebase Backend**:
   - Both the Expo Mobile App and the React Web Admin Panel connect to Firebase Project **`student-att-2b306`**.

---

## 3. End-to-End Architecture & Flow Diagrams

### 3.1 Overall System Architecture

```mermaid
flowchart LR
    subgraph Mobile["Expo Mobile App (Teacher Portal)"]
        MAuth["Login / Signup / Forgot Password"]
        MPend["Pending / Suspended Gate Screen"]
        MHome["Teacher Home (Assigned Classes Only)"]
        MAtt["Roll Call Screen (Mark Present / Absent / Late)"]
    end

    subgraph Firebase["Shared Firebase Project: student-att-2b306"]
        FAuth["Firebase Authentication (Email/Password)"]
        FRules["Firestore Security Rules (RBAC Enforcement)"]
        subgraph DB["Cloud Firestore"]
            U["users/{uid}"]
            C["classes/{classId}"]
            S["classes/{classId}/students/{studentId}"]
            A["attendance/{date_classId}"]
            CFG["settings/appControl"]
            LOG["auditLogs/{logId}"]
        end
        FRules --- DB
    end

    subgraph Web["React Web Admin Panel"]
        WAuth["Admin Login & Role Guard"]
        WDash["Overview Dashboard & KPIs"]
        WTeach["Teacher Approval & Account Control"]
        WClass["Class CRUD & Teacher Assignment"]
        WStud["Student Roster CRUD (Add/Edit/Delete)"]
        WRep["Attendance History, Overrides & CSV Export"]
    end

    MAuth <--> FAuth
    WAuth <--> FAuth

    MAuth --> FRules
    MPend <-->|"onSnapshot users/{uid}"| FRules
    MHome <-->|"Query teacherId == uid"| FRules
    MAtt <-->|"Read students / Write attendance"| FRules

    WDash <--> FRules
    WTeach <-->|"Approve / Suspend Teacher"| FRules
    WClass <-->|"Create Class / Assign teacherId"| FRules
    WStud <-->|"Add / Edit / Delete Students"| FRules
    WRep <-->|"Read / Override / Lock Attendance"| FRules
```

---

### 3.2 Mobile App Flow (Teacher Lifecycle)

```mermaid
flowchart TD
    Start(["App Opens"]) --> Init{"Firebase Auth Initializing?"}
    Init -->|"Yes"| Splash["Show Loading / Splash Screen"]
    Init -->|"No"| HasUser{"Is User Signed In?"}

    HasUser -->|"No"| AuthStack["Auth Stack: Login / Signup / Forgot Password"]
    AuthStack -->|"New Teacher Signs Up"| CreateAuth["Create Firebase Auth User"]
    CreateAuth --> CreateUserDoc["Create users/{uid}: role='teacher', approvalStatus='pending', isActive=false"]
    CreateUserDoc --> CheckProfile

    AuthStack -->|"Existing User Logs In"| CheckProfile{"Fetch / Listen to users/{uid}"}

    HasUser -->|"Yes"| CheckProfile
    CheckProfile -->|"role == 'admin'"| AdminMobile["Show 'Use Web Admin Portal' Notice + Sign Out"]
    CheckProfile -->|"approvalStatus == 'pending'"| PendingScreen["Locked: Pending Admin Approval Screen (Refresh / Sign Out only)"]
    CheckProfile -->|"approvalStatus == 'rejected' OR isActive == false"| BlockedScreen["Locked: Account Rejected or Suspended Screen (Sign Out)"]

    PendingScreen -->|"Admin Approves in Web Panel (Live onSnapshot)"| ApprovedGate
    CheckProfile -->|"approvalStatus == 'approved' AND isActive == true"| ApprovedGate["Enter Teacher Tabs: (tabs)"]

    ApprovedGate --> HomeScreen["Home Screen: Listen to classes where teacherId == uid"]
    HomeScreen --> HasClasses{"Assigned Classes > 0?"}
    HasClasses -->|"No"| EmptyState["Show Empty State: No Classes Assigned Yet"]
    HasClasses -->|"Yes"| ClassCards["Show Assigned Class Cards & Today Status"]

    ClassCards -->|"Tap Class"| StudentList["Load Read-Only Students + Today attendance/{YYYY-MM-DD_classId}"]
    StudentList --> MarkAtt["Teacher Marks Present / Absent / Late (No Student Add/Edit/Delete)"]
    MarkAtt --> SaveAtt["Save to Firestore: attendance/{YYYY-MM-DD_classId}"]
    SaveAtt --> ClassCards
```

---

### 3.3 React Web Admin Panel Flow (Admin Lifecycle)

```mermaid
flowchart TD
    WStart(["Open Web Admin Panel"]) --> WLogin["Admin Login Screen"]
    WLogin --> WAuthCheck{"Auth + users/{uid}: role == 'admin' and isActive == true?"}

    WAuthCheck -->|"No (Teacher or Unauthorized)"| WDeny["Sign Out Immediately + Show Access Denied"]
    WAuthCheck -->|"Yes"| WShell["Admin Layout (Sidebar + Topbar)"]

    WShell --> Dashboard["Dashboard: KPIs, Pending Approvals, Pending Roll Calls"]
    WShell --> Teachers["Teachers Management"]
    WShell --> Classes["Classes & Assignment"]
    WShell --> Students["Student Roster Management"]
    WShell --> Attendance["Attendance Monitor & Reports"]
    WShell --> Settings["App Settings & Audit Logs"]

    Teachers --> TQueue["Filter: Pending | Approved | Suspended/Rejected"]
    TQueue -->|"Approve"| TApprove["Update users/{uid}: approvalStatus='approved', isActive=true"]
    TQueue -->|"Reject / Disable"| TDisable["Update users/{uid}: rejected or isActive=false"]

    Classes --> CCreate["Create / Edit / Archive Class"]
    CCreate --> CAssign["Select Approved Teacher -> Update classes/{classId}.teacherId"]

    Students --> SSelect["Select Class -> classes/{classId}/students"]
    SSelect --> SActions["Admin Only: Add Student / Bulk CSV / Edit / Transfer / Delete"]
    SActions --> SSync["Batch Update Student Doc + Update classes/{classId}.studentCount"]

    Attendance --> AFilter["Filter by Date / Class / Teacher"]
    AFilter --> AOverride["View Breakdown / Lock or Unlock / Admin Correction / Export CSV"]
```

---

### 3.4 Real-Time Sync & Permission Sequence

```mermaid
sequenceDiagram
    actor T as Teacher (Mobile App)
    participant FB as Firebase Auth & Firestore
    actor A as Admin (React Web Panel)

    T->>FB: Sign up (Name, Email, Password)
    FB-->>T: Auth UID created + users/{uid} (pending, isActive=false)
    Note over T: Mobile App locks on Pending Approval screen

    A->>FB: Admin logs in (verified role == "admin")
    FB-->>A: Real-time listener shows new Pending Teacher
    A->>FB: Click "Approve" -> update users/{uid} (approved, isActive=true)
    FB-->>T: onSnapshot pushes approval -> Teacher Home unlocks (0 classes)

    A->>FB: Create Class "Class 1" + Add 30 Students in classes/class-1/students
    A->>FB: Assign "Class 1" to Teacher UID (classes/class-1.teacherId = uid)
    FB-->>T: onSnapshot pushes "Class 1" to Teacher Home Screen

    T->>FB: Open "Class 1" (read-only students) & Save Today's Attendance
    Note over T,FB: Firestore Rules block any write to classes/ or students/ by Teacher
    FB-->>A: Real-time attendance report updates on Web Dashboard
```

---

### 3.5 Database Schema & Data Flow Diagrams

#### A. Firestore Entity-Relationship Schema (`erDiagram`)
Shows every collection/subcollection, document keys, field types, and foreign-key relationships in `student-att-2b306`:

```mermaid
erDiagram
    USERS {
        string uid PK
        string name
        string email
        string role "teacher | admin"
        string approvalStatus "pending | approved | rejected"
        boolean isActive
        string rejectionReason
        string approvedBy FK
        timestamp approvedAt
        timestamp createdAt
        timestamp updatedAt
    }

    CLASSES {
        string id PK
        string name
        string subject
        string section
        string room
        string time
        string teacherId FK "nullable"
        string teacherName
        number studentCount
        boolean isArchived
        string createdBy FK
        timestamp createdAt
        timestamp updatedAt
    }

    STUDENTS {
        string id PK
        string classId FK
        string rollNo
        string name
        string guardianName
        string guardianPhone
        boolean isActive
        string createdBy FK
        timestamp createdAt
        timestamp updatedAt
    }

    ATTENDANCE {
        string id PK "YYYY-MM-DD_classId"
        string date
        string classId FK
        string className
        string subject
        string teacherId FK
        string markedByUid FK
        string markedByName
        boolean isLocked
        map summary "present, absent, late, total"
        map records "studentId to status"
        timestamp createdAt
        timestamp updatedAt
    }

    SETTINGS_APP_CONTROL {
        string docId PK "appControl"
        boolean allowSignup
        boolean enableLateStatus
        number attendanceLockHours
        number lowAttendanceThreshold
        map announcement "enabled, title, message"
        string updatedBy FK
        timestamp updatedAt
    }

    AUDIT_LOGS {
        string logId PK
        string action
        string actorUid FK
        string actorName
        string targetType
        string targetId
        string details
        timestamp createdAt
    }

    USERS ||--o{ CLASSES : "assigned via teacherId"
    USERS ||--o{ CLASSES : "createdBy (Admin)"
    CLASSES ||--o{ STUDENTS : "subcollection classes/{classId}/students"
    CLASSES ||--o{ ATTENDANCE : "daily session per classId"
    USERS ||--o{ ATTENDANCE : "markedByUid (Teacher or Admin)"
    USERS ||--o{ STUDENTS : "createdBy (Admin only)"
    USERS ||--o{ AUDIT_LOGS : "actorUid (Admin)"
    USERS ||--o{ SETTINGS_APP_CONTROL : "updatedBy (Admin)"
```

#### B. Database Schema Data-Flow Diagram (Write & Read Paths)
Shows **who writes**, **what triggers updates**, and **who reads** each Firestore collection:

```mermaid
flowchart LR
    subgraph Actors["Client Apps"]
        TeacherApp["Mobile App: Teacher"]
        AdminWeb["React Web: Admin"]
    end

    subgraph Auth["Firebase Auth"]
        FAuth["Email/Password UID"]
    end

    subgraph Firestore["Cloud Firestore Collections (student-att-2b306)"]
        U["users/{uid} (role, approvalStatus, isActive)"]
        C["classes/{classId} (teacherId, studentCount, isArchived)"]
        S["classes/{classId}/students/{studentId} (rollNo, name, isActive)"]
        A["attendance/{YYYY-MM-DD_classId} (records, summary, isLocked)"]
        CFG["settings/appControl (allowSignup, enableLateStatus, announcement)"]
        LOG["auditLogs/{logId} (immutable admin trail)"]
    end

    TeacherApp -->|"1. Sign Up"| FAuth
    FAuth -->|"2. Create pending doc (isActive=false)"| U
    AdminWeb -->|"3. Approve or Suspend Teacher"| U
    U -->|"4. onSnapshot unlocks Mobile App"| TeacherApp

    AdminWeb -->|"5. Create Class & Assign teacherId"| C
    C -->|"6. Query where teacherId == uid"| TeacherApp

    AdminWeb -->|"7. Add / Edit / Delete / Transfer (Batch)"| S
    S -.->|"8. Atomic studentCount +/- 1"| C
    S -->|"9. Read-Only Roster (Write Denied)"| TeacherApp

    TeacherApp -->|"10. Save Today Roll Call (if unlocked)"| A
    AdminWeb -->|"11. Read Reports / Lock / Override"| A

    AdminWeb -->|"12. Update App Flags"| CFG
    CFG -->|"13. Read Flags & Banner"| TeacherApp
    AdminWeb -->|"14. Append Every Admin Action"| LOG
```

---

## 4. Shared Firebase Setup & Firestore Schema (`student-att-2b306`)

### 4.1 Firebase Services Checklist

In the [Firebase Console](https://console.firebase.google.com/) for project **`student-att-2b306`**:

1. **Authentication**:
   - Ensure **Email/Password** sign-in provider is enabled.
   - *(Optional)* Enable **Email Enumeration Protection** or keep standard behavior depending on your forgot-password UX.
   - Under **Authentication -> Settings -> Authorized domains**, add your Web Admin Panel domain once deployed (e.g., `localhost` is allowed by default; add `admin-yourdomain.web.app` or your custom domain).
2. **Cloud Firestore**:
   - Ensure Firestore is created and running in **Production Mode** (not Test Mode, so open read/write does not expire or stay public).
3. **Web App Configuration**:
   - The mobile app's `src/lib/firebaseConfig.ts` already contains a Web Firebase App config (`appId: "1:815292168596:web:0e72019c6964cd4ec9f781"`).
   - Your React Web Admin Panel can either reuse this exact `firebaseConfig` via `.env` variables, or you can click **Add App -> Web** in Firebase Console if you want a separate `appId` for analytics while still sharing the exact same Auth & Firestore database.

---

### 4.2 Firestore Collections & Document Schemas

#### 1. `users/{uid}` (Existing collection — extend fields)
```json
{
  "uid": "firebase_auth_uid",
  "name": "Ayesha Khan",
  "email": "ayesha@school.edu",
  "role": "teacher",
  "approvalStatus": "pending",
  "isActive": false,
  "rejectionReason": "",
  "approvedBy": null,
  "approvedAt": null,
  "phone": "",
  "department": "",
  "createdAt": "Timestamp",
  "updatedAt": "Timestamp"
}
```
- `role`: `"teacher"` | `"admin"`
- `approvalStatus`: `"pending"` | `"approved"` | `"rejected"`
- `isActive`: `boolean` (`false` on new teacher signup; `true` when approved; `false` if suspended by admin)

> **Why keep BOTH `approvalStatus` and `isActive`?**
> - `approvalStatus` tracks onboarding (`pending` -> `approved` or `rejected`).
> - `isActive` allows an Admin to temporarily suspend an already-approved teacher without deleting their historical attendance records or confusing them with brand-new signups.

#### 2. `classes/{classId}`
```json
{
  "id": "auto_or_slug_id",
  "name": "Class 1",
  "subject": "Mathematics",
  "section": "A",
  "room": "Room 101",
  "time": "08:30 AM – 09:30 AM",
  "teacherId": "teacher_uid_or_null",
  "teacherName": "Ayesha Khan",
  "studentCount": 30,
  "isArchived": false,
  "createdBy": "admin_uid",
  "createdAt": "Timestamp",
  "updatedAt": "Timestamp"
}
```

#### 3. `classes/{classId}/students/{studentId}` (Subcollection)
```json
{
  "id": "student_doc_id",
  "classId": "class-1",
  "rollNo": "101",
  "name": "Bilal Ahmed",
  "guardianName": "Tariq Ahmed",
  "guardianPhone": "+92 300 1234567",
  "isActive": true,
  "createdBy": "admin_uid",
  "createdAt": "Timestamp",
  "updatedAt": "Timestamp"
}
```
> **Design Tip on Student Roster**:
> - Keeping students under `classes/{classId}/students/{studentId}` makes loading a single class roster fast and allows clean Firestore Security Rules scoped to `classId`.
> - If you also want a global **"All Students Search"** page in the React Web Admin Panel, use Firestore's `collectionGroup(db, "students")` query (or store a class selector on the Students page).
> - **Transferring a Student** between classes: In a Firestore `writeBatch`, create the doc in the destination class's `students` subcollection, delete (or archive) it from the source class, and adjust `studentCount` on both class docs atomically.

#### 4. `attendance/{YYYY-MM-DD_classId}` (e.g., `2026-11-30_class-1`)
```json
{
  "id": "2026-11-30_class-1",
  "date": "2026-11-30",
  "classId": "class-1",
  "className": "Class 1",
  "subject": "Mathematics",
  "teacherId": "teacher_uid",
  "markedByUid": "teacher_uid",
  "markedByName": "Ayesha Khan",
  "isLocked": false,
  "summary": {
    "present": 27,
    "absent": 2,
    "late": 1,
    "total": 30
  },
  "records": {
    "student_doc_id_1": "present",
    "student_doc_id_2": "absent",
    "student_doc_id_3": "late"
  },
  "createdAt": "Timestamp",
  "updatedAt": "Timestamp"
}
```
- Deterministic document ID (`${date}_${classId}`) prevents duplicate attendance sessions for the same class on the same day.
- Notice `records` is a map of `{ [studentId]: "present" | "absent" | "late" }`. That means **student documents stay clean** and immutable from the teacher's perspective, while historical attendance for every date is preserved forever.

#### 5. `settings/appControl` (Optional Remote App Config)
```json
{
  "allowSignup": true,
  "enableLateStatus": true,
  "attendanceLockHours": 24,
  "lowAttendanceThreshold": 75,
  "announcement": {
    "enabled": false,
    "title": "",
    "message": ""
  },
  "updatedAt": "Timestamp",
  "updatedBy": "admin_uid"
}
```

#### 6. `auditLogs/{logId}` (Admin Accountability)
```json
{
  "action": "APPROVE_TEACHER",
  "actorUid": "admin_uid",
  "actorName": "Principal Admin",
  "targetType": "user",
  "targetId": "teacher_uid",
  "details": "Approved teacher account for Ayesha Khan",
  "createdAt": "Timestamp"
}
```

---

### 4.3 Firestore Security Rules (`firestore.rules`)

**This is the most critical security layer.** Even if someone inspects your mobile app or calls Firestore directly, these rules guarantee:
1. New signups **cannot** set themselves as `"admin"` or `"approved"`.
2. Unapproved or inactive teachers **cannot** read classes, students, or attendance.
3. Approved teachers **cannot** read classes not assigned to them.
4. Teachers **cannot** create, edit, or delete `classes` or `students` under any circumstances.
5. Teachers can **only** create/update `attendance` for classes currently assigned to them and not locked.

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    function isSignedIn() {
      return request.auth != null;
    }

    function userExists() {
      return isSignedIn()
        && exists(/databases/$(database)/documents/users/$(request.auth.uid));
    }

    function currentUserDoc() {
      return get(/databases/$(database)/documents/users/$(request.auth.uid)).data;
    }

    function isAdmin() {
      return isSignedIn() && (
        request.auth.token.admin == true ||
        request.auth.token.role == "admin" ||
        (
          userExists() &&
          currentUserDoc().role == "admin" &&
          currentUserDoc().isActive == true
        )
      );
    }

    function isApprovedActiveTeacher() {
      return userExists()
        && currentUserDoc().role == "teacher"
        && currentUserDoc().approvalStatus == "approved"
        && currentUserDoc().isActive == true;
    }

    function isTeacherAssignedToClass(classId) {
      return isApprovedActiveTeacher()
        && exists(/databases/$(database)/documents/classes/$(classId))
        && get(/databases/$(database)/documents/classes/$(classId)).data.teacherId == request.auth.uid
        && get(/databases/$(database)/documents/classes/$(classId)).data.isArchived == false;
    }

    // ---------------- USERS ----------------
    match /users/{userId} {
      allow read: if isAdmin() || (isSignedIn() && request.auth.uid == userId);

      // Mobile signup must strictly start as unapproved, inactive teacher
      allow create: if isSignedIn()
        && request.auth.uid == userId
        && request.resource.data.uid == userId
        && request.resource.data.role == "teacher"
        && request.resource.data.approvalStatus == "pending"
        && request.resource.data.isActive == false;

      // Teachers may update ONLY their own name/phone/updatedAt; never role/approval/active flags
      allow update: if isAdmin() || (
        isSignedIn()
        && request.auth.uid == userId
        && request.resource.data.uid == resource.data.uid
        && request.resource.data.email == resource.data.email
        && request.resource.data.role == resource.data.role
        && request.resource.data.approvalStatus == resource.data.approvalStatus
        && request.resource.data.isActive == resource.data.isActive
      );

      allow delete: if isAdmin();
    }

    // ---------------- CLASSES & STUDENTS ----------------
    match /classes/{classId} {
      // Teacher can list/get only classes assigned to them and not archived
      allow read: if isAdmin() || (
        isApprovedActiveTeacher()
        && resource.data.teacherId == request.auth.uid
        && resource.data.isArchived == false
      );

      // Strict Admin-only management of classes
      allow create, update, delete: if isAdmin();

      match /students/{studentId} {
        // Assigned approved teacher can only read students; NEVER create/update/delete
        allow read: if isAdmin() || isTeacherAssignedToClass(classId);
        allow create, update, delete: if isAdmin();
      }
    }

    // Support collectionGroup("students") in Web Admin Panel
    match /{path=**}/students/{studentId} {
      allow read: if isAdmin();
    }

    // ---------------- ATTENDANCE ----------------
    match /attendance/{sessionId} {
      allow read: if isAdmin() || isTeacherAssignedToClass(resource.data.classId);

      allow create: if isAdmin() || (
        isTeacherAssignedToClass(request.resource.data.classId)
        && request.resource.data.teacherId == request.auth.uid
        && request.resource.data.markedByUid == request.auth.uid
        && request.resource.data.isLocked == false
        && sessionId == request.resource.data.date + "_" + request.resource.data.classId
      );

      allow update: if isAdmin() || (
        isTeacherAssignedToClass(resource.data.classId)
        && resource.data.isLocked == false
        && request.resource.data.isLocked == false
        && request.resource.data.classId == resource.data.classId
        && request.resource.data.date == resource.data.date
        && request.resource.data.markedByUid == request.auth.uid
      );

      allow delete: if isAdmin();
    }

    // ---------------- SETTINGS & AUDIT LOGS ----------------
    match /settings/{docId} {
      allow read: if true;
      allow write: if isAdmin();
    }

    match /auditLogs/{logId} {
      allow read, create: if isAdmin();
      allow update, delete: if false;
    }
  }
}
```

> **Important Edge Case for `editprofile.tsx` in the Mobile App**:
> In `src/lib/userService.ts`, `updateUserProfileName` currently uses `setDoc(userRef, payload, { merge: true })`. If a user document somehow did not exist yet, `{ merge: true }` triggers a `create` rule check instead of `update`. Always ensure `users/{uid}` exists before editing, or use `updateDoc()` for profile edits so security rules cleanly evaluate `allow update`.

---

### 4.4 Required Firestore Indexes (`firestore.indexes.json`)

Firestore requires composite indexes for queries combining `where` + `orderBy` on different fields:

```json
{
  "indexes": [
    {
      "collectionGroup": "classes",
      "queryScope": "COLLECTION",
      "fields": [
        { "fieldPath": "teacherId", "order": "ASCENDING" },
        { "fieldPath": "isArchived", "order": "ASCENDING" },
        { "fieldPath": "name", "order": "ASCENDING" }
      ]
    },
    {
      "collectionGroup": "users",
      "queryScope": "COLLECTION",
      "fields": [
        { "fieldPath": "role", "order": "ASCENDING" },
        { "fieldPath": "approvalStatus", "order": "ASCENDING" },
        { "fieldPath": "createdAt", "order": "DESCENDING" }
      ]
    },
    {
      "collectionGroup": "students",
      "queryScope": "COLLECTION",
      "fields": [
        { "fieldPath": "isActive", "order": "ASCENDING" },
        { "fieldPath": "rollNo", "order": "ASCENDING" }
      ]
    },
    {
      "collectionGroup": "attendance",
      "queryScope": "COLLECTION",
      "fields": [
        { "fieldPath": "classId", "order": "ASCENDING" },
        { "fieldPath": "date", "order": "DESCENDING" }
      ]
    }
  ],
  "fieldOverrides": []
}
```

---

### 4.5 Bootstrapping the First Admin Account

Because public signup is locked to `role: "teacher"` and `approvalStatus: "pending"`, **no one can register as an Admin from the UI**. Create your first Admin manually once:

1. Open **Firebase Console -> Authentication -> Users -> Add User**.
2. Enter the Admin email & password (e.g., `admin@school.edu`) and copy the generated **User UID**.
3. Open **Cloud Firestore -> Start Collection -> `users`**.
4. Set the **Document ID** to the exact copied **UID**.
5. Add these fields:
   - `uid` (`string`): `<copied UID>`
   - `name` (`string`): `"System Admin"`
   - `email` (`string`): `"admin@school.edu"`
   - `role` (`string`): `"admin"`
   - `approvalStatus` (`string`): `"approved"`
   - `isActive` (`boolean`): `true`
   - `createdAt` (`timestamp`): current time
   - `updatedAt` (`timestamp`): current time
6. Now sign in with this account on the **React Web Admin Panel**. From inside the Admin Panel, this first admin can promote other users or manage everything else!

---

## 5. Mobile App Updates Required (`Student_att-app`)

Even though the Admin Panel will be a separate React web app, **`Student_att-app` must be updated** across 5 areas so the end-to-end flow works:

### Step 1: Extend User Profile & Real-Time Subscription (`src/lib/userService.ts`)
- Add `ApprovalStatus = "pending" | "approved" | "rejected"` and extend `UserProfile`:
  - `approvalStatus: ApprovalStatus`
  - `isActive: boolean`
  - `rejectionReason?: string`
- Update `saveUserProfile()` so every new signup explicitly writes:
  ```ts
  role: "teacher",
  approvalStatus: "pending",
  isActive: false,
  ```
- Add `subscribeToUserProfile(uid, callback)` using Firestore `onSnapshot` so when Admin clicks **Approve** in the Web Panel, the mobile app detects it automatically without requiring logout/login.
- Change `updateUserProfileName()` to use `updateDoc()` (only updating `name` and `updatedAt`) so it cleanly satisfies the Firestore `update` rule.

### Step 2: Enforce Approval State in `AuthContext` (`src/context/auth-context.tsx`)
- Replace one-time `getUserProfile()` on auth changes with a live `onSnapshot` subscription when `firebaseUser` is present.
- Expose derived booleans in `AuthContextValue`:
  - `approvalStatus`: `"pending" | "approved" | "rejected"`
  - `isActive`: `boolean`
  - `isTeacherApproved`: `role === "teacher" && approvalStatus === "approved" && isActive === true`
- Note: When `signUp()` completes, `user` is authenticated in Firebase Auth, `approvalStatus` is `"pending"`, so `RootNavigator` will immediately direct them to the **Pending Approval Screen** instead of `/home`.

### Step 3: Add Pending / Suspended Gate Screen & Guard `src/app/_layout.tsx`
Create a dedicated screen (for example `src/app/(gate)/pending.tsx` or `src/app/pending.tsx`) and update `<Stack.Protected>` in `src/app/_layout.tsx`:
- **Guard 1 (`!user`)** -> `(aut)` (Login, Signup, Forgot Password)
- **Guard 2 (`Boolean(user) && role === "admin"`)** -> Admin-on-mobile notice screen (*"Admin accounts must sign in on the Web Admin Portal"*, with Sign Out button)
- **Guard 3 (`Boolean(user) && role === "teacher" && !isTeacherApproved`)** -> Pending / Rejected / Suspended screen:
  - Shows status badge (`Pending Verification`, `Account Rejected`, or `Account Disabled`)
  - Displays rejection reason if present
  - Provides **"Check Status"** (`refreshUserProfile`) and **"Sign Out"** buttons
- **Guard 4 (`Boolean(user) && isTeacherApproved`)** -> `(tabs)` (Home & Profile)

### Step 4: Replace Mock `INITIAL_CLASSES` With Firestore Services
Create two new service files in `src/lib/`:
- **`src/lib/classService.ts`**:
  - `subscribeTeacherClasses(teacherUid, callback)`: Real-time `onSnapshot` query on `classes` where `teacherId == teacherUid` and `isArchived == false`.
  - `fetchClassStudents(classId)` / `subscribeClassStudents(classId)`: Read-only listener on `classes/{classId}/students` where `isActive == true`, ordered by `rollNo`.
- **`src/lib/attendanceService.ts`**:
  - `getTodayDateKey()`: Local date string in `YYYY-MM-DD` format (avoiding UTC off-by-one bugs near midnight!).
  - `subscribeTodayAttendance(classId, date, callback)`: Reads `attendance/${date}_${classId}` if already marked today.
  - `saveTodayAttendance(...)`: Writes/updates `attendance/${date}_${classId}` with `summary`, `records`, `markedByUid`, `markedByName`, `isLocked: false`, `updatedAt: serverTimestamp()`.
- Update `src/context/classes-context.tsx` to wrap these real Firestore listeners instead of `INITIAL_CLASSES` from `src/data/classes.ts`.

### Step 5: Update Home & Roster Screens (`src/app/(tabs)/home/`)
- **`home/index.tsx`**:
  - Add loading indicator while classes load from Firestore.
  - Add clean **Empty State** card when `classes.length === 0` (*"No classes assigned yet. Please wait for your Admin to assign classes to your account."*).
  - Hide or disable the `"Take Attendance"` button when `classes.length === 0`.
- **`home/[classId].tsx`**:
  - Load students from Firestore for `classId` and merge with today's saved `attendance` record (or default status before saving).
  - Keep **save button disabled** while saving or if `students.length === 0` or if today's attendance session has `isLocked === true` (with a clear *"Locked by Admin"* banner).
  - Confirm **zero** UI controls exist for adding, editing, or deleting students.

---

## 6. React Web Admin Panel: Step-by-Step Build Guide

Build the Admin Panel as a **separate repository / folder** (for example `Student_att-admin` alongside `Student_att-app`).

### 6.1 Tech Stack & Project Setup

Recommended modern React stack (fast, zero-config, compatible with Firebase Web SDK v13):
- **React + TypeScript + Vite**
- **Tailwind CSS v4** (or v3) for clean dashboard UI
- **React Router DOM (`react-router-dom`)** for protected admin routes
- **`firebase`** (use `^13.4.0` to match the mobile app's SDK version)
- **`lucide-react`** for crisp dashboard icons

#### Step 1: Create the React Web Project
Run these commands in the parent folder of `Student_att-app`:
```bash
npm create vite@latest student-att-admin -- --template react-ts
cd student-att-admin
npm install
npm install firebase react-router-dom lucide-react
```
Add Tailwind CSS following the official Vite guide (`tailwindcss` + `@tailwindcss/vite`), or use your preferred UI library (e.g., Tailwind + shadcn/ui).

---

### 6.2 Connecting the Same Firebase Config

#### Step 2: Create `.env` in `student-att-admin`
Use the **exact same Firebase credentials** from `Student_att-app/src/lib/firebaseConfig.ts` (`student-att-2b306`):

```env
VITE_FIREBASE_API_KEY=AIzaSyC3gPtxs7b6tSeYolmchx_ECUTdntDBe9Q
VITE_FIREBASE_AUTH_DOMAIN=student-att-2b306.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=student-att-2b306
VITE_FIREBASE_STORAGE_BUCKET=student-att-2b306.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=815292168596
VITE_FIREBASE_APP_ID=1:815292168596:web:0e72019c6964cd4ec9f781
VITE_FIREBASE_MEASUREMENT_ID=G-DBJ9Q4S2HN
```

#### Step 3: Initialize Firebase in `src/firebase/client.ts`
```ts
import { getApp, getApps, initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
```

---

### 6.3 Recommended Folder Structure

```text
student-att-admin/
├── .env
├── package.json
└── src/
    ├── main.tsx
    ├── App.tsx
    ├── firebase/
    │   └── client.ts                 # Shared Firebase app, auth, db
    ├── types/
    │   └── models.ts                 # Shared TS interfaces (UserProfile, ClassDoc, StudentDoc, AttendanceDoc)
    ├── context/
    │   └── AdminAuthContext.tsx      # Auth + strict role === "admin" & isActive check
    ├── guards/
    │   └── AdminRoute.tsx            # Redirects unauthenticated or non-admin users to /login
    ├── services/
    │   ├── teacherService.ts         # List/approve/reject/suspend teachers + audit log
    │   ├── classService.ts           # CRUD classes + assign/reassign teacherId
    │   ├── studentService.ts         # CRUD students inside classes/{classId}/students + batch studentCount
    │   ├── attendanceService.ts      # Query attendance by date/class/teacher, lock/unlock, admin edit, CSV export
    │   └── settingsService.ts        # App control toggles & audit logs
    ├── components/
    │   ├── Layout/
    │   │   ├── Sidebar.tsx
    │   │   └── Topbar.tsx
    │   ├── modals/
    │   │   ├── ClassFormModal.tsx
    │   │   ├── AssignTeacherModal.tsx
    │   │   ├── StudentFormModal.tsx
    │   │   └── BulkCsvImportModal.tsx
    │   └── common/
    │       ├── StatusBadge.tsx
    │       └── ConfirmDialog.tsx
    └── pages/
        ├── LoginPage.tsx
        ├── DashboardPage.tsx
        ├── TeachersPage.tsx
        ├── ClassesPage.tsx
        ├── ClassStudentsPage.tsx
        ├── AttendancePage.tsx
        └── SettingsPage.tsx
```

---

### 6.4 Admin Authentication & Route Guard

In `AdminAuthContext.tsx`:
1. Listen to `onAuthStateChanged(auth, ...)`.
2. When a user signs in, fetch `users/{uid}` from Firestore.
3. Verify **strictly**:
   - Document exists
   - `data.role === "admin"`
   - `data.isActive === true`
4. **If a teacher tries to log in on the Web Admin Panel**:
   - Immediately call `signOut(auth)` and display: *"Access denied. This portal is restricted to Administrators only."*
5. Do **NOT** render a public "Sign Up" page on the Admin Panel.

---

### 6.5 Core Pages & Features Breakdown

#### Page 1: Dashboard Overview (`/dashboard`)
- **Live KPI Cards** (powered by `onSnapshot`):
  - **Pending Teacher Approvals** (highlighted alert card linking straight to `/teachers?tab=pending`)
  - **Active Teachers**
  - **Total Active Classes** & **Total Enrolled Students**
  - **Today's Marked vs Pending Classes** & **Today's Attendance %**
- **Today's Roll Call Live Status Table**:
  - Lists every active class, its assigned teacher, whether attendance is `Marked` or `Pending` today, and Present/Absent/Late counts.

#### Page 2: Teachers Management & Approval Queue (`/teachers`)
- **Tabs**: `Pending Approval` | `Approved (Active)` | `Suspended / Rejected`
- **Search**: By teacher name or email.
- **Actions on Pending Teachers**:
  - **Approve Teacher**: Updates `users/{uid}` -> `{ approvalStatus: "approved", isActive: true, approvedBy: admin.uid, approvedAt: serverTimestamp(), updatedAt: serverTimestamp() }` + writes an `auditLogs` entry.
  - **Reject Teacher**: Prompts for optional `rejectionReason`, updates `{ approvalStatus: "rejected", isActive: false, rejectionReason, updatedAt: serverTimestamp() }`.
- **Actions on Approved Teachers**:
  - View list of classes currently assigned to this teacher.
  - **Suspend / Deactivate**: Sets `isActive: false` (immediately locks teacher out of mobile app). Option to unassign their classes at the same time.
  - **Reactivate**: Sets `isActive: true`.
- *(Optional Future Enhancement with Cloud Functions)*: Allow Admin to create a teacher account directly or permanently delete a teacher from Firebase Auth + Firestore (`client SDK` cannot delete another user's Firebase Auth account without Firebase Admin SDK in a Cloud Function).

#### Page 3: Classes & Teacher Assignment (`/classes`)
- **Create / Edit Class Modal**:
  - Fields: `name` (e.g., *Class 1*), `subject`, `section`, `room`, `time` (e.g., *08:30 AM – 09:30 AM*).
- **Assign / Change Teacher Modal**:
  - Dropdown lists **ONLY teachers where `role === "teacher"`, `approvalStatus === "approved"`, and `isActive === true`**.
  - Selecting a teacher updates `classes/{classId}` with `{ teacherId, teacherName, updatedAt }` + writes an `auditLogs` entry.
  - **Unassign Teacher**: Sets `teacherId: null`, `teacherName: ""` (immediately removes the class from that teacher's mobile Home screen).
- **Archive / Restore Class**:
  - Prefer `isArchived: true` instead of hard-deleting classes that already have attendance history.

#### Page 4: Student Roster Management (`/classes/:classId/students`)
*(Strict Admin-Only Feature — Teachers have NO access to modify students)*
- **Student Table**: Roll No, Full Name, Guardian Name, Guardian Phone, Status (`Active` / `Inactive`).
- **Add Single Student**:
  - Use a Firestore `writeBatch` to:
    1. Create `classes/{classId}/students/{newStudentId}` (`isActive: true`, `createdBy: admin.uid`, timestamps)
    2. Update `classes/{classId}` with `studentCount: increment(1)`
- **Edit Student**: Update name, roll number, guardian details, or active status.
- **Delete / Deactivate Student**:
  - Soft-deactivate (`isActive: false` + `studentCount: increment(-1)`) to keep historical attendance readable, OR hard-delete if newly added by mistake.
- **Transfer Student to Another Class**:
  - In one `writeBatch`, copy student doc into `classes/{targetClassId}/students`, remove from `classes/{sourceClassId}/students`, decrement source `studentCount`, increment target `studentCount`.
- **Bulk CSV Import**:
  - Parse CSV (`rollNo,name,guardianName,guardianPhone`), preview rows, and batch-write up to 400 students at a time.

#### Page 5: Attendance Monitoring, Overrides & Export (`/attendance`)
- **Filters**: Date picker (defaults to today), Class dropdown, Teacher dropdown.
- **Session Viewer**:
  - Shows Present / Absent / Late summary pills and every student's status for that date.
- **Admin Controls**:
  - **Lock / Unlock Attendance** (`isLocked: true/false`) so teachers can no longer edit past dates (or unlock temporarily for correction).
  - **Admin Override**: Admin can edit any student's attendance status on any date (`records[studentId]`) and recalculate `summary` + log in `auditLogs`.
- **CSV Export**: Export daily or monthly class attendance report directly in the browser.

#### Page 6: Settings & Audit Logs (`/settings`)
- Manage `settings/appControl`:
  - `allowSignup` (enable/disable teacher self-signup in mobile app)
  - `enableLateStatus` (toggle 3-state vs 2-state attendance)
  - `announcement` banner displayed on Teacher Home screen
- View chronological `auditLogs` table (who approved which teacher, who assigned which class, who edited students or attendance).

---

## 7. End-to-End Testing & Verification Checklist

Test every path in order before going live:

1. **Bootstrap Check**:
   - Confirm Admin can log into React Web Admin Panel.
   - Confirm a Teacher account **cannot** log into React Web Admin Panel (gets immediately signed out with Access Denied).
2. **New Teacher Signup Gate**:
   - Sign up as a new Teacher on the Expo mobile app.
   - Verify Firestore `users/{uid}` has `role: "teacher"`, `approvalStatus: "pending"`, `isActive: false`.
   - Verify the mobile app stays locked on the **Pending Approval** screen and **cannot** navigate to `/home` or view any classes/students.
3. **Admin Approval Sync**:
   - Approve the pending teacher from the React Web Admin Panel.
   - Verify the mobile app unlocks automatically (via `onSnapshot`) and displays **0 classes** (empty state).
4. **Class & Student Setup (Admin-Only)**:
   - Admin creates `Class 1`, adds 5 students via Web Admin Panel, and verifies `studentCount === 5`.
   - Admin assigns `Class 1` to the approved teacher.
   - Verify `Class 1` appears immediately on that teacher's mobile Home screen, and does **not** appear on another teacher's mobile app.
5. **Teacher Permission Restriction Test**:
   - Confirm the teacher mobile UI has no Add/Edit/Delete student actions.
   - Confirm Firestore Security Rules reject any attempt by a teacher token to write to `classes/{id}` or `classes/{id}/students/{id}`, or to update their own `role`/`approvalStatus`/`isActive`.
6. **Attendance Round-Trip**:
   - Teacher opens `Class 1` on mobile, marks students Present/Absent/Late, and taps **Save Attendance**.
   - Verify `attendance/{YYYY-MM-DD_class-1}` is created in Firestore and immediately visible in the React Web Admin Panel's Attendance Monitor.
7. **Teacher Suspension**:
   - Admin suspends the teacher (`isActive: false`) from Web Panel -> verify mobile app immediately locks the teacher out.

---

## 8. Deployment Checklist (Firebase Hosting + Rules)

1. Install Firebase CLI globally (if not installed):
   ```bash
   npm install -g firebase-tools
   firebase login
   ```
2. Deploy Firestore Security Rules & Indexes targeting `student-att-2b306`:
   ```bash
   firebase use student-att-2b306
   firebase deploy --only firestore:rules,firestore:indexes
   ```
3. Build and deploy the React Web Admin Panel to Firebase Hosting:
   ```bash
   cd student-att-admin
   npm run build
   firebase init hosting   # select existing project student-att-2b306, public dir: dist, SPA rewrite: Yes
   firebase deploy --only hosting
   ```
4. Re-test with production Hosting URL + Expo mobile build!
