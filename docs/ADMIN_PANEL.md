# Admin Panel Architecture & Feature Specification

This document outlines the complete feature set, role-based access control, Firestore data model, security rules, and Expo Router screen architecture for adding an **Admin Panel** to the **Student Attendance** app.

---

## 1. Current Foundation in the Codebase

The app already includes core pieces needed to support an Admin role:

- **Roles (`src/lib/roles.ts`)**: `UserRole = "teacher" | "admin"` with `DEFAULT_ROLE = "teacher"`.
- **Auth & Role Resolution (`src/context/auth-context.tsx`)**: Reads the user's Firestore profile (`users/{uid}`) and Firebase custom claims; resolves `role` to `"admin"` when `profile.role === "admin"` or `claims.admin === true`.
- **Protected Navigation (`src/app/_layout.tsx`)**: Uses Expo Router `<Stack.Protected>` to separate unauthenticated (`(aut)`) and authenticated (`(tabs)`) flows.
- **Teacher Flow (`src/app/(tabs)/`)**: Currently displays class cards (`home/index.tsx`), dynamic student rosters (`home/[classId].tsx`), and synced user profile screens (`profile/`).

---

## 2. Core Admin Control Features

### A. Teacher Assignment to Classes (Admin-Only)
- **Create & Manage Classes**: Admin can create new classes (e.g., *Class 1*, *Class 2*, *Class 3*), edit class details (name, subject, room, time slot), or archive inactive classes.
- **Assign / Reassign Teachers**: Admin selects a registered teacher from the `users` collection and assigns them to one or more classes (`teacherId`, `teacherName`).
- **Substitute Teacher Support**: Admin can temporarily reassign a class to another teacher when the regular teacher is on leave.
- **Teacher Dashboard Sync**: Teachers only see classes where `teacherId === currentUser.uid` on their Home screen (`(tabs)/home`).

### B. Student Roster Management (Admin-Only)
- **Add Students to a Class**: Only Admin can add new students (`name`, `rollNo`, `guardianPhone`, `status`) to any class.
- **Edit / Transfer / Remove Students**: Admin can edit student details, move a student from one class to another (e.g., *Class 1* → *Class 2*), or mark a student inactive/archived without losing past attendance history.
- **Bulk Student Import**: Optional CSV / paste-list import so Admin can add 30–50 students to a class at once instead of one-by-one.
- **Teacher Restriction**: Teachers can view students and mark attendance (`present`, `absent`, `late`), but **cannot** add, edit, or delete students.

### C. Teacher Account Control
- **Teacher Directory**: Searchable list of all registered teachers showing assigned classes count, account status (`active` / `disabled`), and last login.
- **Account Approval / Access Control**:
  - Toggle `isActive` (`true` / `false`) to suspend or enable a teacher without deleting historical attendance data.
  - Optional **Require Admin Approval** setting so newly signed-up teachers wait in `"pending"` status until Admin approves them.
- **Role Promotion**: Admin can promote a user to `"admin"` or switch them back to `"teacher"`.

---

## 3. Additional Best Features for the Admin Panel

### 1. Admin Live Overview Dashboard
- **Real-Time KPI Cards**:
  - Total Active Teachers
  - Total Classes & Total Enrolled Students
  - Today's Overall Attendance Rate (`%`)
  - Classes Pending Roll Call Today (live list of classes not yet marked by their assigned teacher)
- **Quick Actions**: One-tap shortcuts to *Create Class*, *Add Student*, *Assign Teacher*, or *View Today's Report*.

### 2. Attendance Monitoring, Overrides & Locking
- **Attendance History Explorer**: Filter attendance sessions by **Date**, **Class**, or **Teacher**.
- **Edit Window & Lock Policy**:
  - Teachers can only mark/edit attendance for **today** (or within a configurable window such as 24 hours).
  - Older records lock automatically (`isLocked: true`), and **only Admin** can unlock or correct historical attendance.
- **Low-Attendance Alerts**: Automatically flag students whose attendance drops below a configurable threshold (e.g. `< 75%`).
- **Reports & Export**: Generate daily/monthly attendance summaries per class or per student and export as **CSV / PDF**.

### 3. App Feature Control Center (Remote Feature Toggles)
Store a `settings/appControl` document in Firestore so Admin can control app behavior dynamically without releasing a new app update:
- **Allow Teacher Self-Signup** (`allowSignup: boolean`): Disable open signup on `(aut)/signup.tsx` when onboarding is closed.
- **Require Admin Approval** (`requireTeacherApproval: boolean`): Hold new teacher accounts until Admin activates them.
- **Allow Profile Name Editing** (`allowProfileEdit: boolean`): Lock/unlock `editprofile.tsx` for teachers.
- **Enable "Late" Status** (`enableLateStatus: boolean`): Choose between 2-state (*Present / Absent*) or 3-state (*Present / Absent / Late*) roll call.
- **Past Attendance Lock Hours** (`attendanceLockHours: number`): Control how long teachers can edit submitted attendance.
- **Announcement Banner** (`announcement: { enabled, title, message }`): Broadcast an important school notice on the Teacher Home screen.

### 4. Academic Calendar & Holidays
- Admin can mark holidays or exam days in `holidays/{date}`.
- On marked holidays, classes are automatically exempted from *"Pending Attendance"* alerts.

### 5. Audit Logs (Accountability)
- Automatically record sensitive Admin actions in `auditLogs/{logId}`:
  - *"Admin assigned Class 2 to Ayesha Khan"*
  - *"Admin added student Roll #107 to Class 1"*
  - *"Admin modified Class 3 attendance for 2026-11-27"*
  - *"Admin disabled Teacher account"*

---

## 4. Recommended Firestore Database Schema

Keep everything cleanly structured in Cloud Firestore so both the Admin Panel and Teacher screens stay fast and synchronized:

### `users/{uid}` (Existing collection — extend fields)
```json
{
  "uid": "firebase_auth_uid",
  "name": "John Doe",
  "email": "john@school.edu",
  "role": "teacher",
  "isActive": true,
  "approvalStatus": "approved",
  "createdAt": "Timestamp",
  "updatedAt": "Timestamp"
}
```
> **Note**: Keep `role` as `"teacher"` by default on signup, and `"admin"` for admin accounts.

### `classes/{classId}`
```json
{
  "id": "class-1",
  "name": "Class 1",
  "subject": "Mathematics",
  "room": "Room 101",
  "time": "08:30 AM – 09:30 AM",
  "teacherId": "teacher_uid_or_null",
  "teacherName": "John Doe",
  "studentCount": 32,
  "isArchived": false,
  "createdAt": "Timestamp",
  "updatedAt": "Timestamp"
}
```

### `classes/{classId}/students/{studentId}`
*(Using a subcollection under each class keeps queries fast and scoped cleanly per class.)*
```json
{
  "id": "student_doc_id",
  "classId": "class-1",
  "rollNo": "101",
  "name": "Ayesha Khan",
  "guardianPhone": "+92 300 1234567",
  "isActive": true,
  "createdBy": "admin_uid",
  "createdAt": "Timestamp",
  "updatedAt": "Timestamp"
}
```

### `attendance/{date_classId}` (e.g. `2026-11-27_class-1`)
```json
{
  "id": "2026-11-27_class-1",
  "date": "2026-11-27",
  "classId": "class-1",
  "className": "Class 1",
  "teacherId": "teacher_uid",
  "markedByUid": "teacher_uid",
  "markedByName": "John Doe",
  "isLocked": false,
  "summary": {
    "present": 28,
    "absent": 2,
    "late": 2,
    "total": 32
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

### `settings/appControl`
```json
{
  "allowSignup": true,
  "requireTeacherApproval": false,
  "allowProfileEdit": true,
  "enableLateStatus": true,
  "attendanceLockHours": 24,
  "lowAttendanceThreshold": 75,
  "announcement": {
    "enabled": false,
    "title": "",
    "message": ""
  },
  "updatedAt": "Timestamp"
}
```

### `auditLogs/{logId}`
```json
{
  "action": "ASSIGN_TEACHER",
  "actorUid": "admin_uid",
  "actorName": "Principal Admin",
  "targetId": "class-1",
  "details": "Assigned Class 1 to John Doe",
  "createdAt": "Timestamp"
}
```

---

## 5. Firestore Security Rules Blueprint

Enforce Admin-only permissions directly in Firestore Rules so client UI restrictions cannot be bypassed:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isSignedIn() {
      return request.auth != null;
    }

    function currentUserDoc() {
      return get(/databases/$(database)/documents/users/$(request.auth.uid)).data;
    }

    function isAdmin() {
      return isSignedIn() && (
        request.auth.token.admin == true ||
        request.auth.token.role == "admin" ||
        currentUserDoc().role == "admin"
      );
    }

    function isTeacherAssignedToClass(classId) {
      return isSignedIn() &&
        get(/databases/$(database)/documents/classes/$(classId)).data.teacherId == request.auth.uid;
    }

    // Users collection
    match /users/{userId} {
      allow read: if isSignedIn() && (request.auth.uid == userId || isAdmin());
      allow create: if isSignedIn()
        && request.auth.uid == userId
        && request.resource.data.role == "teacher";
      // Teachers can update their own name only; only Admin can change role or isActive
      allow update: if isAdmin() || (
        isSignedIn()
        && request.auth.uid == userId
        && request.resource.data.role == resource.data.role
        && request.resource.data.isActive == resource.data.isActive
      );
      allow delete: if isAdmin();
    }

    // Classes & Students (Admin-only writes; assigned Teacher can read)
    match /classes/{classId} {
      allow read: if isAdmin() || isTeacherAssignedToClass(classId);
      allow create, update, delete: if isAdmin();

      match /students/{studentId} {
        allow read: if isAdmin() || isTeacherAssignedToClass(classId);
        allow create, update, delete: if isAdmin();
      }
    }

    // Attendance records
    match /attendance/{sessionId} {
      allow read: if isAdmin() || isTeacherAssignedToClass(resource.data.classId);
      allow create: if isAdmin() || isTeacherAssignedToClass(request.resource.data.classId);
      allow update: if isAdmin() || (
        isTeacherAssignedToClass(resource.data.classId)
        && resource.data.isLocked == false
      );
      allow delete: if isAdmin();
    }

    // App feature flags & audit logs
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

---

## 6. Recommended Expo Router Structure

Split the authenticated experience cleanly using `<Stack.Protected>` inside `src/app/_layout.tsx`:

```text
src/app/
  _layout.tsx                  # Guards (aut), (tabs) [teacher], and (admin) [admin]
  index.tsx                    # Redirects based on role -> /home or /admin/dashboard
  (aut)/                       # Login, Signup, Forgot Password
  (tabs)/                      # Existing Teacher experience
    home/
      index.tsx                # Shows only classes assigned to the logged-in teacher
      [classId].tsx            # Mark Present / Absent / Late (reads students from Firestore)
    profile/
  (admin)/                     # Admin Panel tab group
    _layout.tsx                # Bottom tabs: Dashboard | Classes | Teachers | Settings
    dashboard.tsx              # Live stats, pending roll calls, low-attendance alerts
    classes/
      _layout.tsx
      index.tsx                # Create/edit classes & assign/reassign teachers
      [classId].tsx            # Admin student manager (add/edit/transfer/remove students)
    teachers.tsx               # View teachers, approve/disable accounts, inspect load
    reports.tsx                # Attendance filter by date/class/teacher & CSV export
    settings.tsx               # App feature toggles, lock hours, announcements, audit log
```

### Root Guard Pattern in `src/app/_layout.tsx`

```tsx
<Stack screenOptions={{ headerShown: false }}>
  <Stack.Protected guard={!user} redirectTo="/">
    <Stack.Screen name="(aut)" />
  </Stack.Protected>

  <Stack.Protected guard={Boolean(user) && role === "teacher"} redirectTo="/login">
    <Stack.Screen name="(tabs)" />
  </Stack.Protected>

  <Stack.Protected guard={Boolean(user) && role === "admin"} redirectTo="/login">
    <Stack.Screen name="(admin)" />
  </Stack.Protected>

  <Stack.Protected guard={Boolean(user)} redirectTo="/login">
    <Stack.Screen name="index" />
  </Stack.Protected>
</Stack>
```

---

## 7. Phased Implementation Roadmap

| Phase | Scope | Key Deliverables |
| --- | --- | --- |
| **Phase 1** | Role Routing & Security | Add `(admin)` route group, guard by `role === "admin"` in `src/app/_layout.tsx`, and deploy Firestore Security Rules. |
| **Phase 2** | Class & Teacher Assignment | Build Firestore `classService.ts`, Admin Class CRUD screen, and Teacher Assignment picker; filter Teacher Home screen to assigned classes only. |
| **Phase 3** | Admin Student Roster | Build Admin `[classId]` student manager (Add/Edit/Transfer/Deactivate students + optional CSV import) synced with `classes/{classId}/students`. |
| **Phase 4** | Live Firestore Attendance | Replace local `INITIAL_CLASSES` state in `ClassesContext` with real Firestore reads/writes to `attendance/{date_classId}`. |
| **Phase 5** | Controls, Reports & Audits | Build `settings/appControl` feature toggles, attendance lock window, low-attendance alerts, CSV export, and `auditLogs`. |
