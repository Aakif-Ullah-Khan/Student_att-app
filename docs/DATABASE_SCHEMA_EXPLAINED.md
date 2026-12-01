# Database Schema Asaan Alfaz Me (Complete Guide)

Agar aapko pehle wala ER Diagram (`PK`, `FK`, `||--o{`) dekh kar samajh nahi aaya, to bilkul fikar na karein. Is document me hum **bilkul zero se, aasan misalon (examples) ke sath** samjhenge ke hamari Mobile App aur React Web Admin Panel ka database (**Cloud Firestore**) andar se kaisa dikhta hai aur kaise kaam karta hai.

---

## 1. Sab Se Pehle: Firestore Database Kaisa Hota Hai?

Agar aap ne SQL (tables/rows) dekha hai ya bilkul naya shuru kar rahe hain, to Firestore ko sirf **Folder aur File** ki tarah samjhein:

| Firestore Term | Asaan Matlab | Hamari App Ki Misal |
| --- | --- | --- |
| **Database** | Poori School Ki Almari | `student-att-2b306` (Firebase Project) |
| **Collection** | Ek bada **Folder** | `users`, `classes`, `attendance` |
| **Document** | Folder ke andar ek **Form / Card** | `Sir Ali` ka card, ya `Class 1` ka card |
| **Fields** | Form ke andar likhi hui **Details** | `name: "Ali"`, `email: "ali@school.edu"` |
| **Subcollection** | Ek Form ke andar ek **Chhota Folder** | `Class 1` ke card ke andar `students` ka folder |
| **PK (Primary Key)** | Har card ka apna **Unique ID** (jaise CNIC) | `uid`, `classId`, `studentId` |
| **FK (Foreign Key)** | Ek card me **Dusre Card ka ID** likhna (Link) | `Class 1` me `teacherId: "ali_uid"` likhna |

### Diagram Ke Symbols Ka Matlab:
- `PK` = Apna khud ka Unique ID (har document ka alag hota hai).
- `FK` = Kisi dusre document ka ID jo dono ko aapas me **jorta (link karta)** hai.
- `||--o{` = **1 se Bohat Saare (One-to-Many)** ka rishta:
  - Jaise **1 Teacher** ko **0, 1, ya 5 Classes** mil sakti hain.
  - Jaise **1 Class** ke andar **bohat saare Students** ho sakte hain.

---

## 2. Poora Database Ek Nazar Me (Folder Tree View)

Imagine karein ke aap ne Firebase Console me Cloud Firestore khola hai. Aapko screen par bilkul aisa folder structure dikhega:

```text
Firestore Database (student-att-2b306)
│
├── 📁 users                          (Saare Admins aur Teachers yahan honge)
│   ├── 📄 admin_001                  (Principal / Admin ka account)
│   ├── 📄 teacher_ali_101            (Teacher Ali - Approved)
│   └── 📄 teacher_sara_102           (Teacher Sara - Pending Approval)
│
├── 📁 classes                        (School ki saari classes yahan hongi)
│   ├── 📄 class-1                    (Class 1 - Mathematics -> teacherId: "teacher_ali_101")
│   │   └── 📁 students               (Class 1 ke andar us ke apne students ka folder!)
│   │       ├── 📄 stu_01             (Roll 101 - Ayesha Khan)
│   │       └── 📄 stu_02             (Roll 102 - Bilal Ahmed)
│   │
│   └── 📄 class-2                    (Class 2 - Science -> teacherId: null [Abhi kisi ko assign nahi])
│       └── 📁 students
│           └── 📄 stu_03             (Roll 201 - Hamza)
│
├── 📁 attendance                     (Har din ki hazri ki alag sheet!)
│   ├── 📄 2026-11-30_class-1         (30 Nov ko Class 1 ki attendance)
│   └── 📄 2026-11-29_class-1         (29 Nov ko Class 1 ki attendance)
│
├── 📁 settings                       (App ko control karne wale switches)
│   └── 📄 appControl                 (Signup ON/OFF, School Announcement, etc.)
│
└── 📁 auditLogs                      (Admin ne kab kya kiya, us ka record)
    ├── 📄 log_001                    ("Admin ne Teacher Ali ko approve kiya")
    └── 📄 log_002                    ("Admin ne Class 1 Teacher Ali ko assign ki")
```

Bas **ye 6 folders** hain! Is ke ilawa kuch bhi nahi hai. Ab aaiye har folder ko detail se dekhte hain.

---

## 3. Har Collection Ki Detail (Misalon Ke Sath)

### Folder 1: `users` (Admins aur Teachers)

**Ye kya hai?**  
Jab bhi koi mobile app se Sign Up karta hai (ya Admin account banta hai), us ki details `users` folder me save hoti hain. Document ka ID wahi hota hai jo Firebase Auth deta hai (`uid`).

**Misal (Jab naya teacher "Ali" Mobile App se Sign Up karta hai):**
```json
{
  "uid": "teacher_ali_101",
  "name": "Ali Raza",
  "email": "ali@school.edu",
  "role": "teacher",
  "approvalStatus": "pending",
  "isActive": false,
  "rejectionReason": "",
  "approvedBy": null,
  "approvedAt": null,
  "createdAt": "2026-11-30 10:00 AM",
  "updatedAt": "2026-11-30 10:00 AM"
}
```

**Har Field Ka Matlab:**

| Field | Kya Save Hota Hai | Kyun Zaroori Hai? |
| --- | --- | --- |
| `uid` | `"teacher_ali_101"` | Firebase Auth ka unique ID. Is se pata chalta hai ye kaunsa user hai. |
| `name` | `"Ali Raza"` | App aur Admin panel me naam dikhane ke liye. |
| `email` | `"ali@school.edu"` | Login email dikhane aur search karne ke liye. |
| `role` | `"teacher"` ya `"admin"` | Faisla karta hai user Teacher hai (Mobile App) ya Admin (Web Panel). Signup par hamesha `"teacher"` hota hai. |
| `approvalStatus` | `"pending"` / `"approved"` / `"rejected"` | Jab teacher naya account banaye to `"pending"` hota hai. Jab tak `"approved"` na ho, app **locked** rehti hai. |
| `isActive` | `true` ya `false` | Naye signup par `false` hota hai. Admin approve kare to `true` ho jata hai. Agar baad me kisi teacher ko suspend/block karna ho to Admin ise `false` kar sakta hai. |
| `rejectionReason` | `"Wrong staff email"` | Agar Admin kisi fake account ko reject kare to wajah likh sakta hai. |
| `approvedBy` | `"admin_001"` | Kis Admin ne is teacher ko approve kiya (Admin ka `uid`). |
| `approvedAt` | Time | Kis waqt approve kiya gaya. |

> **Sawal: `approvalStatus` aur `isActive` dono alag kyun hain?**  
> - `approvalStatus` batata hai ke **naya account verify hua ya nahi** (`pending` -> `approved` / `rejected`).  
> - `isActive` batata hai ke **approved teacher abhi active hai ya suspend kar diya gaya hai** (`true` / `false`). Is se purane teacher ko suspend karte waqt us ka purana attendance record delete nahi hota!

---

### Folder 2: `classes` (School Ki Classes)

**Ye kya hai?**  
School me jitni bhi classes hain (`Class 1`, `Class 2`, etc.), wo is folder me banti hain. **Classes sirf Admin bana sakta hai** (Web Panel se).

**Misal (Admin ne Class 1 banayi aur Teacher Ali ko assign kar di):**
```json
{
  "id": "class-1",
  "name": "Class 1",
  "subject": "Mathematics",
  "section": "A",
  "room": "Room 101",
  "time": "08:30 AM – 09:30 AM",
  "teacherId": "teacher_ali_101",
  "teacherName": "Ali Raza",
  "studentCount": 30,
  "isArchived": false,
  "createdBy": "admin_001",
  "createdAt": "2026-11-30 10:15 AM",
  "updatedAt": "2026-11-30 10:20 AM"
}
```

**Har Field Ka Matlab:**

| Field | Kya Save Hota Hai | Kyun Zaroori Hai? |
| --- | --- | --- |
| `id` | `"class-1"` | Har class ka unique ID. |
| `name`, `subject`, `section`, `room`, `time` | `"Class 1"`, `"Math"`, `"Room 101"` | Teacher ke Home card par aur Admin table me dikhane ke liye. |
| `teacherId` | `"teacher_ali_101"` ya `null` | **Sab se important link (FK)!** Mobile app check karti hai: *"Sirf woh classes dikhao jahan `teacherId == mera UID` ho."* Agar `null` hai to kisi teacher ko nahi dikhegi. |
| `teacherName` | `"Ali Raza"` | Sirf naam jaldi dikhane ke liye taake har baar `users` collection dubara na padhni pade. |
| `studentCount` | `30` | Class card par foran `"30 Students"` dikhane ke liye (har baar saare students count karne ki zaroorat nahi padti). |
| `isArchived` | `false` | Agar class khatam ho jaye (jaise saal khatam), to delete karne ke bajaye `isArchived: true` kar dein taake purani attendance safe rahe. |
| `createdBy` | `"admin_001"` | Kis Admin ne ye class banayi. |

---

### Folder 3: `classes/{classId}/students` (Class Ke Andar Students)

**Ye kya hai?**  
Har class ke card ke andar ek chhota folder (`students`) hota hai. Us me us class ke saare bachon (students) ka record hota hai.

**Misal (`classes/class-1/students/stu_01`):**
```json
{
  "id": "stu_01",
  "classId": "class-1",
  "rollNo": "101",
  "name": "Ayesha Khan",
  "guardianName": "Tariq Khan",
  "guardianPhone": "+92 300 1234567",
  "isActive": true,
  "createdBy": "admin_001",
  "createdAt": "2026-11-30 10:18 AM",
  "updatedAt": "2026-11-30 10:18 AM"
}
```

**Ye Itna Khaas Kyun Hai?**
1. **Sirf Admin Control**: Firestore Rules ke zariye Teacher ko yahan **add, edit, ya delete karne ki bilkul permission nahi** hoti. Teacher sirf list dekh sakta hai (`read-only`).
2. **Tez Loading**: Jab Teacher Mobile App me `Class 1` par click karta hai, to sirf `Class 1` ke students load hote hain — poori school ke students nahi.
3. **History Safe**: Agar koi student school chhod jaye to Admin `isActive: false` kar sakta hai. Purani attendance reports me us ka naam kharab nahi hoga.

---

### Folder 4: `attendance` (Rozana Ki Hazri)

**Ye kya hai?**  
Har roz har class ki ek nayi **Attendance Sheet** is folder me save hoti hai.

**Document ID Ka Formula:** `DATE_CLASSID`  
Maslan: `2026-11-30_class-1` (30 November 2026 ki Class 1 ki hazri).

> **Ye formula kyun rakha?**  
> Taake **ek hi din me ek class ki 2 baar galti se alag sheets na ban jayen**! Agar Teacher dubara save karega to usi din ki usi sheet ko update karega. Aur kal (1 Dec) ko nayi sheet banegi `2026-12-01_class-1` naam se — is tarah har din ka record alag mehfooz rehta hai!

**Misal (`attendance/2026-11-30_class-1`):**
```json
{
  "id": "2026-11-30_class-1",
  "date": "2026-11-30",
  "classId": "class-1",
  "className": "Class 1",
  "subject": "Mathematics",
  "teacherId": "teacher_ali_101",
  "markedByUid": "teacher_ali_101",
  "markedByName": "Ali Raza",
  "isLocked": false,
  "summary": {
    "present": 27,
    "absent": 2,
    "late": 1,
    "total": 30
  },
  "records": {
    "stu_01": "present",
    "stu_02": "absent",
    "stu_03": "late"
  },
  "createdAt": "2026-11-30 08:45 AM",
  "updatedAt": "2026-11-30 08:45 AM"
}
```

**Har Field Ka Matlab:**

| Field | Kya Save Hota Hai | Kyun Zaroori Hai? |
| --- | --- | --- |
| `date` | `"2026-11-30"` | Admin Web Panel me date filter lagane ke liye (`YYYY-MM-DD`). |
| `classId` | `"class-1"` | Kis class ki hazri hai. |
| `markedByUid` & `markedByName` | `"teacher_ali_101"`, `"Ali Raza"` | Pata chale ke hazri kis teacher (ya admin) ne lagayi. |
| `isLocked` | `false` ya `true` | Agar `true` ho jaye (jaise purani date lock ho gayi), to Teacher usay edit nahi kar sakta — **sirf Admin** unlock ya edit kar sakta hai. |
| `summary` | `{ present: 27, absent: 2, late: 1, total: 30 }` | Dashboard par foran percentage aur numbers dikhane ke liye. |
| `records` | `{ "stu_01": "present", "stu_02": "absent" }` | **Asli hazri!** Har Student ke ID ke samne us din ka status (`present`, `absent`, `late`). |

> **Sawal: `records` ko student document ke andar kyun nahi rakha?**  
> Kyunki agar student document me `status: "present"` rakhte, to kal jab teacher dubara hazri lagata to aaj ka record mit jata! Yahan **har din ki alag attendance sheet** banti hai, is liye mahine ke aakhir me aap kisi bhi student ki 30 din ki attendance report nikal sakte hain.

---

### Folder 5: `settings` (Remote App Control)

**Ye kya hai?**  
Is me sirf ek document hota hai: `settings/appControl`. Admin Web Panel se aap app ke rules bina naya app update kiye change kar sakte hain:

```json
{
  "allowSignup": true,
  "enableLateStatus": true,
  "attendanceLockHours": 24,
  "lowAttendanceThreshold": 75,
  "announcement": {
    "enabled": true,
    "title": "Exam Notice",
    "message": "Kal saare teachers 8:00 AM par hazir hon."
  }
}
```
- `allowSignup: false` kar dein to Mobile App par naye teachers ka Signup band ho jayega.
- `enableLateStatus: false` kar dein to sirf Present/Absent dikhega (Late chhup jayega).
- `announcement` ON kar dein to saare teachers ke Home screen par notice dikh jayega.

---

### Folder 6: `auditLogs` (Admin Activity History)

**Ye kya hai?**  
Security aur hisab-kitab ke liye. Jab bhi Admin Web Panel se koi bara kaam kare (teacher approve kare, class assign kare, student delete kare, ya purani attendance edit kare), ek record yahan save ho jata hai:

```json
{
  "action": "ASSIGN_TEACHER",
  "actorUid": "admin_001",
  "actorName": "Principal Admin",
  "targetType": "class",
  "targetId": "class-1",
  "details": "Assigned Class 1 to teacher Ali Raza",
  "createdAt": "2026-11-30 10:20 AM"
}
```
Ise koi edit ya delete nahi kar sakta — sirf Admin dekh sakta hai.

---

## 4. Asli Kahani: Step-by-Step Database Kaise Chalta Hai?

Ab ek **real-life kahani** ke zariye dekhte hain ke shuru se aakhir tak database me kya hota hai:

### Step 1: Naya Teacher "Ali" Mobile App Par Sign Up Karta Hai
1. Ali app par apna Name, Email, Password dalta hai.
2. Firebase Auth us ka account bana kar ek `uid` deta hai (`"teacher_ali_101"`).
3. Mobile App Firestore me `users/teacher_ali_101` document banati hai:
   - `role: "teacher"`
   - `approvalStatus: "pending"`
   - `isActive: false`
4. **Result**: Ali ke mobile par sirf **"Waiting for Admin Approval"** screen aati hai. Us ko koi class ya student nahi dikhta.

---

### Step 2: Admin Web Panel Par Login Karta Hai Aur Ali Ko Approve Karta Hai
1. Admin apne React Web Panel par login karta hai (`users/admin_001` me `role: "admin"` hai).
2. Web Panel par **"Pending Teachers (1)"** me `Ali Raza` nazar aata hai.
3. Admin **Approve** button dabata hai.
4. Web Panel `users/teacher_ali_101` ko update karti hai:
   - `approvalStatus: "approved"`
   - `isActive: true`
   - `approvedBy: "admin_001"`
5. Sath hi `auditLogs` me ek entry save hoti hai.
6. **Result**: Ali ki mobile app real-time me update pakadti hai aur Home screen khul jati hai — lekin wahan likha aata hai **"Abhi koi class assign nahi hui"**.

---

### Step 3: Admin "Class 1" Banata Hai Aur Students Add Karta Hai
1. Admin Web Panel ke **Classes** page par ja kar `Class 1` banata hai -> `classes/class-1` create hota hai (`teacherId: null`, `studentCount: 0`).
2. Admin `Class 1` khol kar 2 students add karta hai:
   - `classes/class-1/students/stu_01` (`Ayesha Khan`, Roll `101`)
   - `classes/class-1/students/stu_02` (`Bilal Ahmed`, Roll `102`)
3. Sath hi `classes/class-1` me `studentCount` automatic `2` ho jata hai.
4. **Result**: Saare students safe tarike se sirf Admin side se add ho gaye.

---

### Step 4: Admin `Class 1` Teacher Ali Ko Assign Karta Hai
1. Admin `Class 1` par ja kar teacher dropdown me se **Ali Raza** ko select karta hai.
2. Web Panel `classes/class-1` me sirf 2 fields update karti hai:
   - `teacherId: "teacher_ali_101"`
   - `teacherName: "Ali Raza"`
3. **Result**: Turant Ali ki Mobile App ke Home screen par **`Class 1 (2 Students)`** show ho jati hai! (Aur kisi dusre teacher ko `Class 1` nahi dikhti kyunki `teacherId` sirf Ali ka hai).

---

### Step 5: Teacher Ali Class Ki Hazri (Attendance) Lagata Hai
1. Ali apne mobile par `Class 1` kholta hai -> App `classes/class-1/students` se Ayesha aur Bilal ke naam padhti hai (sirf dekhne ke liye — Ali unhe edit ya delete nahi kar sakta).
2. Ali mark karta hai: Ayesha = `present`, Bilal = `absent` aur **Save Attendance** dabata hai.
3. App Firestore me `attendance/2026-11-30_class-1` save karti hai:
   - `records: { "stu_01": "present", "stu_02": "absent" }`
   - `summary: { present: 1, absent: 1, late: 0, total: 2 }`
4. **Result**: Admin apne React Web Panel ke **Attendance Monitor** par live dekh leta hai ke aaj Class 1 ki hazri lag gayi (1 Present, 1 Absent).

---

### Step 6: Agar Teacher Hacking Ya Galti Se Student Delete Karne Ki Koshish Kare?
- Mobile App ke UI me student add/edit/delete ka koi button hi nahi hai.
- Aur agar koi chalaak banda code ya API se directly `classes/class-1/students/stu_01` ko delete ya edit karne ki koshish kare, to **Firestore Security Rules** usay turant **Permission Denied** de kar rok deti hain:
  - `allow create, update, delete: if isAdmin();` (Sirf Admin hi students ko chhed sakta hai).

---

## 5. Ek Chhota Summary Table (Kaun Kya Kar Sakta Hai?)

| Collection (Folder) | Teacher (Mobile App) | Admin (React Web Panel) |
| --- | --- | --- |
| `users` | Apna account banaye (`pending`), apna naam edit kare | Sab teachers dekhe, Approve / Reject / Suspend kare |
| `classes` | Sirf apni assigned classes **dekh** sakta hai | Classes banaye, edit kare, archive kare, Teacher assign kare |
| `classes/{id}/students` | Sirf assigned class ke students **dekh** sakta hai (Add/Edit/Delete **band**) | Students Add, Edit, Transfer, Delete, Bulk Import kare |
| `attendance` | Apni assigned class ki aaj ki hazri **save/update** kare (jab tak lock na ho) | Sab classes ki reports dekhe, Lock/Unlock kare, Edit/Override kare, CSV Export kare |
| `settings` | Sirf padh sakta hai (e.g. announcement) | Saari app settings ON/OFF aur change kare |
| `auditLogs` | Bilkul access nahi | Saara Admin history record dekh sakta hai |
