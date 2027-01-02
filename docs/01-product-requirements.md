# 01 · Product requirements

## 1. Purpose

Pulikkal Motor Driving School (since 2011) runs two branches. Today student records, fees, class counts, staff salary, petrol and WhatsApp messages are handled by hand. This system replaces that with one tool that:

- keeps each branch's data in its own database, never mixed;
- lets the owner see both branches from one place;
- tells every student on WhatsApp what they paid and what they still owe;
- shows how much money came in and went out each month.

## 2. Who uses it

| Role | Who | Devices | Can do |
|---|---|---|---|
| Super Admin (`super_admin`) | Owner | Web, `.exe`, Android | Everything in both branches; users; WhatsApp numbers, templates, limits |
| Branch Staff (`staff`) | Office staff of one branch | Web, `.exe`, Android | Everything inside their own branch, including money, discounts (D-095) and linking the branch's WhatsApp number (D-097) |
| Instructor (`instructor`) | Driving instructors | Android (mainly), web | See every current student of their branch; add or reduce a class; update a student's stage (D-092, D-136). Record a fee taken in cash or by UPI and add a student with the staff form, both on unless the owner switches them off for that instructor; add extra classes at the set fee when the owner switches it on (D-073, D-093, D-094, D-136). A fee they take is a request that staff or the Super Admin approve before it counts (D-133), and a student they add waits for approval before it is a student (D-136). No other money, no past students |
| Vehicle In-charge (`vehicle_incharge`) | The person who looks after the vehicles of one branch | Android (mainly), web | Enter the day's vehicle log: start and end km, fuel and other expenses, for today or yesterday. See own entries. Nothing else: no students, no fees, no other money, no search, no alerts (D-109, D-110) |

Students do not log in. They only receive WhatsApp messages.

Exact permissions: `12-security-and-permissions.md`.

## 3. Modules

| # | Module | Summary |
|---|---|---|
| M1 | Sign-in and branches | Google sign-in button, and beside it sign-in with a Gmail address or a user ID and a password, with "Forgot password" by email (D-115), or with a 6-digit code emailed to the Gmail address (D-131). The Super Admin may give a new person a starting password and reset a password; the person is then asked to choose their own, and changes it when they like (D-121); a login page per branch; Super Admin switches between branches |
| M2 | Students | Three types (Learning + Licence, Learning, Licence Only; D-090); single and bulk add; students added by instructors wait for the office's approval (D-136); profile; date of birth taken at joining and the application number before the tests (D-105); licence stages; learner's test date (D-106); learner's test passed; test date; licence number; past students kept by instructor (D-091); archive; delete with all records, after the student's code and a reason are typed (D-120) |
| M3 | Classes | 25 road + 5 ground (H and 8 tracks) classes × 4 hours for Learning students, both numbers set per branch and per student (D-147); +1, −1 with reason, naming the kind; extra classes at a fee per licence class; full history |
| M4 | Fees | Part payments, receipts, cancel with reason, refunds, balance, dues list, reminders; discounts given by staff (D-095); fees taken by instructors, with the cash they hold until the office receives it; the branch UPI QR |
| M5 | Groups | Batch periods with a male and a female WhatsApp group that staff make on the school's phone and register by pasting their invite links; a new student is placed in the group of their gender when enrolled, with nothing asked; the student added to the WhatsApp group by the school's number, within a daily limit; the link sent by itself when WhatsApp does not allow the add; "Check who joined", "Add on WhatsApp", a contacts file and "Mark as added" for the rest (D-113, D-103, D-096) |
| M6 | Road Safety Class | Mandatory class with messages in its WhatsApp groups (D-143) and attendance |
| M7 | Money | Expenses by category, petrol log, other income; the vehicle log, one entry for each vehicle and day, seen by vehicle and by driver (D-110) |
| M8 | Staff and salary | Staff list, monthly payable, salary, advance and bonus payments |
| M9 | Dashboards and reports | Branch dashboard with the learner's tests and driving tests of the next 7 days (D-107), Super Admin overview of both branches, reports with CSV and Excel export (D-111) and print |
| M10 | WhatsApp automation | Linked numbers (each branch's staff link their own, D-097), templates in Malayalam, automatic and manual messages, a reminder the day before the learner's test and the driving test (D-107), safety limits, message log |
| M11 | Administration | Users, branches, settings, the permissions of each instructor (D-093), audit history |
| M12 | Paperwork jobs | A register of the vehicle paperwork done for customers, who need not be students: kind of work with a standard fee, agreed fee, payments, balance and status. The money counts in the branch's other income (D-108) |
| M13 | Push notifications and app updates | The Android app tells each person that something needs them: tests, the WhatsApp number, cash taken and students added by instructors (D-133, D-136), overdue fees, a daily summary for the owner. The text holds a count, never a name or an amount, and nothing is sent between 21:00 and 07:00 (D-119). The Android app and the `.exe` update themselves (D-118) |

## 4. User stories

Each story lists the rules (`BR-…`, file 04 or 06) and screens (`SCR-…`, file 09) that deliver it.

### 4.1 Super Admin

| ID | Story | Delivered by |
|---|---|---|
| US-A1 | I sign in, with Google or with my password (D-115), and see both branches side by side: students, income, expenses, net, pending fees | `EP-ADM-07`, `SCR-ADMIN-OVERVIEW` |
| US-A2 | I open either branch and work in it exactly as its staff would | `SCR-SHELL` branch switcher |
| US-A3 | I add a staff member's Gmail, choose one of the four roles and the branch, and can switch the account off at any time | `EP-ADM-05`, `EP-ADM-06`, `SCR-ADMIN-USERS` |
| US-A4 | I link a WhatsApp number by scanning a QR code and choose which branch uses which number | `BR-WA-01..04`, `SCR-ADMIN-WA` |
| US-A5 | I edit the wording of every WhatsApp message in Malayalam, preview it, and switch each one on or off | `BR-WA-20..24`, `SCR-WA-TEMPLATES` |
| US-A6 | I set limits (per hour, per day, gap, hours) so the number is not banned, and I can pause everything with one switch | `BR-WA-30..38`, `SCR-ADMIN-WA` |
| US-A7 | I see every cancelled payment and refund with who did it and why | `EP-REP-01` kind `voids`, `SCR-REPORTS` |
| US-A8 | I see who changed what and when | `EP-AUD-01`, `SCR-AUDIT` |
| US-A9 | For each instructor I switch on or off: taking fees, adding extra classes, and adding students of each type. Taking fees and adding students are on for every instructor until I switch them off (D-136) | `BR-STU-18`, `SCR-STAFF-DETAIL` |
| US-A10 | When I add a person I can give them a starting password, and when someone cannot sign in I reset their password. I tell them the password; they are signed out everywhere and asked to choose their own at the next sign-in. I never see anyone's password, and I see only whether one is set and whether the account is locked (D-121) | `EP-ADM-05`, `EP-ADM-06`, `SCR-ADMIN-USERS` |

### 4.2 Branch Staff

| ID | Story | Delivered by |
|---|---|---|
| US-S1 | I add a student as Learning + Licence, Learning or Licence Only in under a minute | `BR-STU-01..06`, `SCR-STUDENT-FORM` |
| US-S2 | I add many students at once from an Excel or CSV file and see which rows are wrong before saving | `BR-IMP-01..09`, `SCR-BULK-IMPORT` |
| US-S3 | I record a payment and the student gets a WhatsApp message with the amount, total paid and balance | `BR-FEE-02..05`, `SCR-PAYMENT-FORM` |
| US-S4 | I cancel a wrong payment with a reason; the student is told | `BR-FEE-06` |
| US-S5 | I see who still owes money, sorted by how close their test is, and remind one student or all of them | `BR-FEE-10..14`, `SCR-DUES` |
| US-S6 | I add a student, or approve one an instructor added, and the student is put in the right group and added to it in WhatsApp, without my choosing a group | `BR-STU-01`, `BR-GRP-03..04`, D-113, D-136 |
| US-S7 | I make the Boys and Girls groups on the school's phone and type a start and end date and the two invite links | `BR-GRP-01..02`, `SCR-GROUPS` |
| US-S8 | I create a Road Safety Class, its WhatsApp groups are told at once and reminded (D-143), and I tick who came | `BR-SAF-01..10`, `SCR-SAFETY` |
| US-S9 | I enter an expense or a petrol bill with a photo | `BR-TXN-01..07`, `SCR-MONEY` |
| US-S10 | I pay a salary or an advance and see what is still pending for each staff member | `BR-SAL-01..06`, `SCR-STAFF` |
| US-S11 | I see this month's income, expenses and net for my branch | `BR-DSH-01..06`, `SCR-DASH` |
| US-S12 | I print a receipt, download it as a PDF, or share it | `SCR-RECEIPT`, D-125 |
| US-S13 | When a student wants more classes, at joining or after the last class, I add them and their fee is added at the set fee per class, which I can change for that student; the student is told | `BR-CLS-11`, `SCR-STUDENT-PROFILE` |
| US-S14 | I see the cash each instructor has taken and not yet handed in, and I mark it received when they give it to me (only cash from before D-133; a newer collection is handed over when I approve it) | `BR-FEE-17`, `SCR-PAYMENTS` |
| US-S26 | I see the fees that instructors have taken and sent for approval, and I approve each one (it then counts, the student gets the receipt with its PDF on WhatsApp, and cash is marked received) or reject it with a reason | `BR-FEE-19`, `SCR-PAYMENTS`, D-133, D-134 |
| US-S27 | When an instructor adds a student, my phone tells me and my dashboard shows the student first, under "To approve", with the fees waiting there too. I check the details, correct anything and give a discount if I decide to, then approve: only then does the student get a code, a group and the welcome on WhatsApp, and the money the instructor took waits beside it for my approval. Or I reject with a reason, and nothing is sent to the student (D-136) | `BR-STU-19`, `BR-STU-23`, `BR-DSH-09`, `BR-PSH-02`, `SCR-DASH`, `SCR-STUDENT-FORM` |
| US-S15 | I upload our UPI QR picture once, and it is shown whenever someone takes a fee by UPI | `BR-FEE-16`, `SCR-SETTINGS` |
| US-S16 | I give a student a discount with a reason, and it is recorded who gave it | `BR-FEE-18`, `SCR-STUDENT-FORM`, `SCR-STUDENT-PROFILE` |
| US-S17 | Years later I find a past student by licence number, joining date or instructor and see the whole record | `BR-STU-15..16`, `SCR-PAST-STUDENTS` |
| US-S18 | I save a group's new members to the school phone as contacts, add them in WhatsApp myself, and send the link only to those I could not add | `BR-GRP-04`, `BR-GRP-06`, `BR-GRP-11`, `SCR-GROUP-DETAIL` |
| US-S19 | I connect our branch's WhatsApp number myself, and connect it again if WhatsApp logs it out | `BR-WA-07`, `SCR-WA-LOG` |
| US-S20 | I enter a paperwork job for a customer, take part payments, and move it from received to submitted at the RTO, finished and delivered, or cancel it with a reason | `BR-JOB-01..08`, `SCR-JOBS`, `SCR-JOB-FORM`, `MOB-JOBS`, `MOB-JOB` |
| US-S21 | I see each day's vehicle log with the km run, fuel and other expenses, by vehicle and by driver, and I cancel a wrong entry with a reason | `BR-VEH-06`, `BR-VEH-08`, `SCR-MONEY`, `MOB-MONEY` |
| US-S22 | I keep the list of our vehicles and the kinds of paperwork with their fees | `BR-VEH-01`, `BR-JOB-01`, `SCR-SETTINGS` |
| US-S23 | On a student's page I see three things, classes, payment and licence, each with one button for what comes next; I undo a wrong licence step; and I am told who failed the test, who passed, and whose licence was issued this week (D-116) | `04` section 1 "The next step on the screens", `BR-DSH-07`, `SCR-STUDENT-PROFILE`, `MOB-STUDENT-PROFILE` |
| US-S24 | I delete a student who was entered by mistake, entered twice, or who has left, with everything recorded for them: I type the student's code and a reason, I am told it cannot be undone, and the owner is told (D-120). A student I want to keep I archive, as before | `BR-STU-22`, `EP-STU-22`, `SCR-STUDENT-PROFILE`, `MOB-STUDENT-PROFILE` |
| US-S25 | On the student list, the profile and the group page I see at once whether each student is in the WhatsApp group, has only been sent the link, or is in no group; a boy in a Girls group (or the reverse) is marked in red; one button puts every student who is waiting for a group into it, and one button brings in everyone who has not joined yet; the dashboard and one push a day tell me how many have not joined (D-129) | `BR-GRP-05`, `BR-GRP-15..17`, `BR-DSH-07`, `BR-PSH-02`, `SCR-STUDENTS`, `SCR-STUDENT-PROFILE`, `SCR-GROUP-DETAIL` |

### 4.3 Instructor

| ID | Story | Delivered by |
|---|---|---|
| US-I1 | I see every current student of my branch with their class count, so I can teach anyone without waiting for the office to give them to me (D-136) | `BR-STU-13`, `SCR-MY-STUDENTS`, `MOB-MY-STUDENTS` |
| US-I2 | After a class I tap +1 once and it is saved with my name and the time | `BR-CLS-02`, `MOB-CLASS-TAP` |
| US-I3 | If I tapped by mistake I reduce by one and give a reason | `BR-CLS-04` |
| US-I4 | When a student pays me in cash or by UPI, I send it for approval, and the office is told; after approval the student gets the WhatsApp receipt (unless the owner has switched this off for me) | `BR-FEE-15`, `BR-STU-18`, `MOB-CLASS-TAP`, `SCR-MY-STUDENTS` |
| US-I5 | When a student asks for an extra class, I add it and its fee is added to the student's fee (if the owner has switched this on for me) | `BR-CLS-11`, `BR-STU-18`, `MOB-CLASS-TAP`, `SCR-MY-STUDENTS` |
| US-I6 | I move a student's licence forward myself with one button for the next step (learner's test applied, learner's test passed, driving test date, test passed or failed, licence issued), and I undo a wrong tap (D-116) | `BR-STU-17`, `04` section 1 "The next step on the screens", `MOB-CLASS-TAP`, `SCR-MY-STUDENTS` |
| US-I7 | I add a new student with the same details the office takes, and the money I take; the student waits for the office's approval, and I see them under "Waiting for approval" until then (D-136) | `BR-STU-19`, `MOB-ENROL`, `SCR-MY-STUDENTS`, `SCR-DASH-INSTRUCTOR` |

### 4.4 Vehicle In-charge

| ID | Story | Delivered by |
|---|---|---|
| US-V1 | At the end of the day I enter each vehicle's start km, end km, the fuel I bought and any other expense, and it is counted in the branch's expenses at once | `BR-VEH-02..05`, `MOB-VEHICLE-LOG`, `SCR-VEHICLE-LOG` |
| US-V2 | I see my own entries, and nothing else of the school | `BR-VEH-08`, `12` §2 |

### 4.5 Everyone who signs in (D-115)

| ID | Story | Delivered by |
|---|---|---|
| US-P1 | Besides the Google button, I sign in by typing my Gmail address or my user ID, and my password | `EP-AUTH-07`, `SCR-LOGIN`, `MOB-LOGIN` |
| US-P2 | I set my own password and my own user ID, and change them when I like. Nobody else sets my user ID and nobody ever sees my password. When the owner gave me a starting password or reset mine, the app asks me to choose my own before anything else, on the web and on the phone (D-121) | `EP-AUTH-10`, `EP-AUTH-11`, the profile menu and the "Choose your own password" dialog of `SCR-SHELL`, `MOB-MORE` |
| US-P3 | When I forget my password I ask for a link by email, or I sign in with Google and set a new one, or I ask the owner to reset it (D-121) | `EP-AUTH-08`, `EP-AUTH-09`, `EP-ADM-06`, `SCR-FORGOT-PASSWORD`, `SCR-RESET-PASSWORD`, `MOB-FORGOT-PASSWORD`, `SCR-ADMIN-USERS` |
| US-P4 | In the `.exe` I type my password in the app's own window and no browser opens; the Google button works in the `.exe` and in the Android app from Google Play (D-117) | `EP-AUTH-07`, `EP-AUTH-01`, `11` section 5, `MOB-LOGIN` |
| US-P5 | My Android app and my `.exe` get fixes by themselves. The phone never restarts the app while I work: it tells me "Update ready" and I restart when I like (D-118) | `10` section 13, `MOB-MORE`, `11` section 10 |
| US-P6 | On my Android phone the Back button never closes the app by surprise: it goes one screen back, then to my Home tab, and the app closes only when I press Back again after "Press Back again to exit" (D-122) | `10` section 5 |

### 4.6 Push notifications on Android (D-119)

| ID | Story | Delivered by |
|---|---|---|
| US-N1 | As branch staff, my phone tells me when a student failed or passed the test or got the licence, when our WhatsApp number stopped, when an instructor took cash or added a student for approval (D-133, D-136), which tests are tomorrow and that fees are overdue, for my branch only | `BR-PSH-02`, `BR-PSH-05`, `EP-PUSH-01` |
| US-N2 | As an instructor, my phone tells me whether the office approved or rejected the fees I sent, when a student I added was rejected, and how many of the branch's students have the test tomorrow (D-136) | `BR-PSH-02`, `BR-PSH-05` |
| US-N3 | As the owner, I get one summary of both branches each evening, and I am told at once about a refund, a cancelled payment, a deleted student (D-120), a password reset and a locked account | `BR-PSH-02` |
| US-N4 | As the Vehicle In-charge, I am reminded in the evening when I have not entered today's vehicle log | `BR-PSH-02` |
| US-N5 | A notification never shows a student's name, a phone number or an amount, and none comes at night: what happened after 21:00 arrives at 07:00 as one line | `BR-PSH-03`, `BR-PSH-07` |
| US-N6 | I am asked once whether I want alerts, I can say "Not now", and I can switch each kind off in the Android settings | `MOB-MORE`, `10` section 15 |

## 5. Requirements that apply everywhere

| ID | Requirement |
|---|---|
| NFR-1 | A branch user can never read or change another branch's data. Proven by an automated test for every route (`T-ISO-…`) |
| NFR-2 | Money and class counts can always be traced: nothing is edited silently or deleted. One exception (D-120): a whole student may be deleted with their rows, by staff or the Super Admin, after the student's code and a reason are typed; the audit log keeps who deleted whom, when and why, with the totals that went |
| NFR-3 | A payment, expense or class entry is saved even when WhatsApp is down |
| NFR-4 | Every screen works from 360 px to 1920 px wide with no sideways scrolling |
| NFR-5 | Screens appear within 2 seconds on a 4G phone; a tap gives visible feedback within 100 ms |
| NFR-6 | All apps need internet. When offline they say so and never queue a money or class change silently |
| NFR-7 | Runs on free plans (Cloudflare) plus one small VPS; documented behaviour when a free limit is near |
| NFR-8 | The interface is in English. WhatsApp messages are in Malayalam |
| NFR-9 | Weekly backups, and a restore that has been tried before go-live |
| NFR-10 | Usable with keyboard only on desktop; text contrast at least 4.5:1; touch targets at least 44 px on phones |

## 6. Out of scope for the first build

| Item | Note |
|---|---|
| Student login or student app | Students only receive WhatsApp |
| Insurance and service reminders for vehicles; a full vehicle register | A short list of the branch's vehicles (number, name, fuel) serves the vehicle log (D-110), and petrol entries carry a vehicle number; nothing more |
| Class timetable and slot booking | Only the count of completed classes is tracked |
| Staff leave and attendance | — |
| Official WhatsApp Cloud API | The sending code sits behind a provider interface so it can be added |
| iOS app | Same Android code base later |
| Offline mode | — |
| Dark theme | Light only (D-033) |
| Reading or answering replies from students | Replies arrive on the phone as normal |
| Online fee payment | Payments are recorded by staff |

## 7. Success checks at go-live

1. A staff member of one branch cannot open any record of the other branch, by any route.
2. Recording a payment produces a WhatsApp message on a real phone within the safety limits.
3. For a sample week, the dashboard's income and expenses equal a hand count.
4. The existing student list is imported with opening paid amounts and class counts, and the totals match the school's own sheet.
5. An instructor completes "open app, find student, +1 class" in under 10 seconds.
