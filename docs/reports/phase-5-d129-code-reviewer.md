# Phase 5, D-129: code review (`P5-T33`, the `code-reviewer` part)

```
Task:        P5-T33 (code-reviewer): the D-129 code of P5-T27 to P5-T32 against the documents
Status:      done: 2 must fix, 7 should fix, 6 questions for the architect
Changed:     docs/reports/phase-5-d129-code-reviewer.md (this file, nothing else)
Tests:       packages/shared: npx vitest run src/group-rules.test.ts src/schemas/groups.test.ts → 23 passed
             packages/mock-api: npx vitest run src/routes/d129.test.ts → 18 passed
             a scratch probe of the mock, kept outside the repository → the two must-fix findings reproduced
Verified:    read the whole uncommitted diff (65 changed files, about 2,100 added lines) and the 14 new files
             (about 3,500 lines) against docs 03, 04, 05, 06, 07, 09, 12, 13, 14, 16 and 17
Not verified: the API suites (Workers pool) and the two end-to-end flows were not run again by me: the
             orchestrator's known state says each file passes alone. Layout, branch separation, roles and the
             WhatsApp limits belong to the other two reviewers. apps/mobile and apps/desktop are out of scope.
Deviations:  none
Needs:       contracts-builder: findings 1, 2, 4, 6. api-builder: finding 3. qa-tester: findings 5, 7, 8.
             web-builder: finding 9. architect: the six questions at the end.
```

Verdict: the server, the shared contract and the web screens do what the documents say. Every request and
response shape, error code, audit action, alert text, push text and screen text I compared is exact. The two
`must fix` findings are both in the mock API, where it disagrees with the documents and with the server.

---

## Findings

### 1. Matches the documents

**1. `must fix` · `packages/mock-api/src/routes/students.ts:264` · the mock's `group_id=none` still means "passed students in no group".**

- Document: `docs/05-api-reference.md:431`, settled by the D-129 document commit `29c728b`: "`group_id` (`none` for current students in no group, D-113)".
- Code: `if (q.group_id === 'none' && !(s.learners_passed_on !== null && s.group === null)) return false;`
- The server follows the document (`apps/api/src/modules/students/queries.ts:362-371`: no membership of a group that is not archived). So the same request gives different lists.
- What goes wrong: the alert `STUDENT_NO_GROUP` links to `/b/{slug}/students?group_id=none`. BR-DSH-07 (`docs/04-business-rules.md:260`) says of the students with no gender "their list rows read "Set gender"". In the mock the list behind the alert does not hold them.
- Reproduced on the `seed` data set as `staff.a@test`: `GET /api/alerts` answers `STUDENT_NO_GROUP` with count 8 and "8 current students are not in a WhatsApp group. 1 needs their gender set first."; `GET /api/students?group_id=none` answers one row, `PLK-00005`. A08 is not in it.
- Smallest fix: `if (q.group_id === 'none' && s.group !== null) return false;` (as `packages/mock-api/src/routes/payments.ts:424` already does), with one case in `packages/mock-api/src/routes/d129.test.ts`.
- Note for the orchestrator: D-129 did not touch this line; the document sentence it contradicts was settled under D-129, and P5-T31 says "the mock shows all of it".

**2. `must fix` · `packages/mock-api/src/derive.ts:137-143` · the mock gives a chip to a member of an archived group.**

- Document: BR-GRP-17, `docs/04-business-rules.md:157` (the sentence is in this working tree): "`no_group` when there is no `group_members` row, or the only group the student is in is archived". `docs/17-frontend-first.md:87` says the mock derives `group.state` "by the one shared function of BR-GRP-17".
- Code: `cloned.group = group && membership ? { id, name, ...deriveGroupState(...) } : null;` with no test of `group.archived`.
- The server answers `group: null` for the same student (`apps/api/src/modules/students/queries.ts:125-126`, `mappers.ts` `toStudentGroup`).
- Reproduced on `seed`: `PATCH /api/groups/1 { archived: true }`, then `GET /api/students` and `GET /api/students/2` answer A02 with `group: { id: 1, name: "Pulikkal Boys Dec 2026", state: "in_group", wrong_gender: false }`.
- Smallest fix: `group && membership && !group.archived`. `GROUP_WRONG_GENDER`, `GROUP_TO_ADD` and `group_mismatch` in the mock already leave archived groups out.

**3. `should fix` · `apps/api/src/modules/groups/service.ts:833-847` · `GENDER_REQUIRED` looks only at the students it would add or move.**

- Document: `docs/05-api-reference.md:524`: "`422 GENDER_REQUIRED` when any named student has no gender (the whole request is refused; D-129)".
- Code: a named student who is already a member of this group leaves the loop at line 833 (`continue`), before `toProcess`, and `noGender` (line 844) is built from `toProcess`.
- Input: a student with no gender who was put in the Boys group before D-129 (it was allowed then, `docs/16-decisions-log.md:210`), named together with A01 in `EP-GRP-05` for that group. The server adds A01 and answers 200; the mock (`packages/mock-api/src/routes/groups.ts:315-317`) refuses the whole request.
- `should fix`, not `must fix`: BR-GRP-05 itself says "can never be added or moved into a group", and this student is neither. Only old rows can meet it.
- Smallest fix: build `noGender` from every named student (before the `continue`), or the architect narrows `docs/05` and the mock follows.

**4. `should fix` · `packages/mock-api/src/routes/groups.ts:622-630` and `691-699` · the mock writes the activity row for a real call that did nothing.**

- The server writes `group.place_waiting` only when a student was placed (`service.ts:1605`) and `group.bring_in` only when an add or a link was queued (`service.ts:1808`). The mock appends the row on every real call ("Placed 0 waiting student(s) in …").
- The screens reach it only by a race (both buttons are disabled at 0). The documents do not say which is right: question 4.
- Smallest fix once decided: the same guard in the mock (`if (batch.length > 0)`, `if (adds.length + links.length > 0)`).

### 2. No more than asked

One small finding (9); nothing unasked was built.

**9. `should fix` · `apps/web/src/features/groups/components/bring-in.dialog.tsx:27-31` · two error texts are written a second time.**

- "This group has no invite link. Paste one first." and "No WhatsApp number is linked to this branch. Ask the owner." are already in `apps/web/src/features/groups/pages/group-detail.page.tsx:68-69`.
- Smallest fix: one exported map in `apps/web/src/features/groups/labels.ts`, used by both.

Checked and sound:

- `packages/shared/package.json`: the one changed line adds the export path `./group-rules`. It is not a dependency. The Worker needs it because the main entry of the shared package also holds the browser client.
- `apps/api/src/lib/group-rules.ts` is three lines: a re-export of `deriveGroupState` and `genderRequiredMessage`. There is no second copy of the rule. The server (`groups/service.ts:176`, `students/mappers.ts:148-159`), the mock (`derive.ts:142`, `270`) and the web (labels only) all go through `packages/shared/src/group-rules.ts`.
- No new endpoint, table, column, setting or option beyond `EP-GRP-12`, `EP-GRP-13` and `groups.auto_check`. No migration, as `docs/03-data-model.md:681` says.
- The helpers taken out of existing code have two users each: `queueEstimate` (`EP-GRP-08`, `EP-GRP-13`) and `releaseEndedAddKeyStatement` (`EP-GRP-10`, `EP-GRP-13`). `countGroupToAdd` is the one count behind the alert and the push, as `docs/04-business-rules.md:348` asks.
- Accepted, not findings: the typed overloads of `deriveGroupState` (the `null` case is what T-GRP-54 asks for), the conditional return type of `epGrp12` and `epGrp13` in `client.ts:1349-1377`, and the exported types `EpGrp12Response` and `EpGrp13Response` (`types.ts:701`, `705`) that nothing imports yet.

### 3. Structure

No finding. Each change is in its owner's folder (`docs/agents/README.md` section 2); `badge-tones.ts` is the case P5-T31 allows. Both new endpoints write members, messages, the audit row and the idempotency key in one `d1.batch()`; the add count goes to the central database after it, as BR-WA-52 accepts. The scheduler step sits inside the branch's `try/catch` and inside the "has a sender" block.

### 4. Correctness and care (tests)

Catalogue to test, all present:

| Case | Test |
|---|---|
| T-GRP-39 to 51, 53 | `apps/api/test/groups/d129.test.ts:218` to `806`, one `it` for each ID |
| T-GRP-52 | `apps/api/test/groups/auto-check.test.ts:115`, `217`, `234` |
| T-GRP-54 | `packages/shared/src/group-rules.test.ts:32` |
| T-GRP-55 | `packages/shared/src/schemas/groups.test.ts:266` and the D-129 cases of `students.test.ts`, `settings.test.ts`, `permissions.test.ts`, `errors.test.ts` |
| T-PSH-16 | `apps/api/test/push/groups-not-joined.test.ts:152`, `223` |
| T-MOCK-09 | `packages/mock-api/src/routes/d129.test.ts` (whole file) and `groups.test.ts` T-MOCK-01 |
| T-E2E-33, T-E2E-34 | `e2e/flows/t-e2e-33.spec.ts:59`, `e2e/flows/t-e2e-34.spec.ts:60` |
| T-GRP-20, T-GRP-25, T-DSH-07, T-DSH-12 (new counts) | `d129.test.ts:838`, `858`, `893`; `apps/api/test/dashboard/d116.test.ts` |

No catalogue case is without a test. Four smaller gaps:

**5. `should fix` · `apps/api/test/groups/d129.test.ts:915` · a test carries the ID of another case.**

- It is titled "T-GRP-56 (BR-GRP-16)" and proves that "Bring in" queues a new add after an add of today ended, and falls back to the link after one that was sent. `docs/13-testing-and-qa.md:371` gives T-GRP-56 to `EP-GRP-10` in `wa-add-retry.test.ts`. The "Bring in" case has no row.
- Smallest fix: a catalogue row of its own (`qa-tester`, `docs/13`) and that ID in the title.

**6. `should fix` · `packages/mock-api/src/routes/d129.test.ts:17` · no test is named T-MOCK-09.**

- The ID is only in the header comment; the `describe` blocks carry T-GRP IDs, which are the server's cases. The content of T-MOCK-09 is covered.
- Smallest fix: put `T-MOCK-09` in the titles of the mock's `describe` blocks.

**7. `should fix` · `e2e/flows/t-e2e-33.spec.ts:90-97` · "the buttons sit in two columns" is not asserted.**

- `docs/13-testing-and-qa.md:818` ends: "At 360 px the buttons sit in two columns". The block checks only the height of each button and sideways scrolling; its comment says "Two columns".
- On the screen, "Bring in", "Place waiting students" and "Check who joined" each take both columns (`col-span-2`, `apps/web/src/features/groups/pages/group-detail.page.tsx:652`, `663`, `673`), while `docs/09-web-app-screens.md:1005` says "buttons in a grid of two columns". I leave the layout verdict to `responsive-checker`.
- Smallest fix: assert the columns, or word the catalogue row as the screen is.

**8. `should fix` · `apps/api/test/groups/d129.test.ts:392-395` · T-GRP-42 does not read S's mark after the move.**

- `docs/13-testing-and-qa.md:357`: "S's mark is gone and the alert has count 1". Only the alert count is asserted.
- Smallest fix: one more line, `EP-STU-03` for S with `group.wrong_gender` false.

### 5. Readability

No finding. Names say what they hold (`notJoined`, `hasNotJoined`, `CALL_CAP`), comments give the rule ID and the reason, and no debug output, commented-out code or TODO was left.

---

## Checked and found sound

- **Shapes** (`docs/05` section 3): `MemberState`, `StudentGroup`, `GroupMismatch`, `BringInSkip`, `StudentListRow`; `state` and `wrong_gender` on `GroupMember`; both answers of `EP-GRP-12` (all six step keys) and `EP-GRP-13`; `group_mismatch` on `EP-STU-04`; `auto_check` optional in the request and always present in the answer of `EP-SET-01`. Schemas are strict. 138 endpoint IDs, 60 error codes, `GENDER_REQUIRED` 422, both new rows `super_admin` and `staff` only.
- **`EP-GRP-05`**: `GENDER_REQUIRED` before `CONFIRM_REQUIRED`, nothing written; the message is built by `genderRequiredMessage` (5 names, then "and {k} more"); `after.gender_mismatch` is always written and the summary ends "{n} of the other gender" only above 0.
- **`EP-GRP-12`**: current, not archived, no group, the group's gender, `enrol_date` then `id`, 200 a call, `count` before the cap, `source` `manual`, steps through `prepareBringMemberIntoGroup`, `WRONG_STATUS` for an archived group.
- **`EP-GRP-13`**: the order `WRONG_STATUS`, `GROUP_NOT_READY`, `WA_NO_SENDER`; members by `added_at` then `id`; the three rules in the order of BR-GRP-16; the cap counts queued members only; `remaining` is the members not looked at; the dry run writes nothing and estimates `adds` plus `links`.
- **Alerts**: codes, levels, counts, singular and plural texts and links of `GROUP_TO_ADD`, `GROUP_WRONG_GENDER` and `STUDENT_NO_GROUP` equal `docs/04` section 9, in the server and in the mock.
- **Daily check** (BR-WA-64): from 09:00 to before 21:00, once a day by the marker `groups.auto_check.{slug}`, only with a sender and the setting on, key `grpcheck:{group}:{YYYY-MM-DD-HH}`, `created_by` null, actor "Scheduler".
- **Daily push**: title "WhatsApp group", both bodies, channel `students`, path `/(staff)/groups`, key `push.daily.groups_not_joined.{slug}`, from 10:00 and before 21:00, staff of the branch and every active Super Admin, the marker written also at a count of 0.
- **Screen texts** equal `docs/09` word for word: "Bring in {n} not joined", "Place waiting students", "Wrong group", "To add", "In group", "Set gender", "Set gender first", both dialogs' lines and toasts, the two skip reasons, "Move {name} to {suggested}?" with "Not now" and "Move to {suggested}", "Saved. {name} stays in {current}: no group of the new gender covers {enrol_date}.", both `GENDER_MISMATCH` confirms, the Group card lines, and the Groups card of SCR-WA-SETTINGS. Badge tones equal `docs/07` section 8. No "First member" text is left.
- **Server and mock agree** on the derived state, the skip reasons, the counts, the 200 cap and `remaining`, apart from findings 1 to 4.

## Could not be checked

- The API suites and the two end-to-end flows were read, not run again (see the block at the top).
- Whether `apps/mobile` still builds against the changed `Student.group`: out of scope. No file there imports the removed `groupMemberState` or `GROUP_MEMBER_STATE_LABELS`.

---

## Questions for the architect (documents silent or in conflict; nothing was guessed)

1. **Is a current student whose only group is archived "in no group" for the alert and for "Place waiting students"?** BR-GRP-17 (`docs/04:157`) says such a student is `no_group` and that "an archived group is ignored for placement, alerts and this chip". The server's chip and its `group_id=none` list follow that. The count of `STUDENT_NO_GROUP` (`apps/api/src/modules/dashboard/alerts.service.ts:99`, `107`) and `EP-GRP-12` (`groups/service.ts:1530`) test "no `group_members` row at all", and the mock does the same. So such a student reads "No group", is in the list behind the alert, is not counted by the alert, and is not taken by "Place waiting students" (`group_members.student_id` is UNIQUE, so taking them would be a move).
2. **The label of the Group filter.** `docs/09:640` says "Passed with no group = `none`" and the web follows it (`students.page.tsx:393`). `docs/05:431` now says `none` is every current student in no group, and the server returns that. The label no longer says what the list holds.
3. **Is A10 a member of the Girls group in the seed?** `docs/13:80` lists A03 and A04 only, and T-E2E-33 (`docs/13:818`) adds A10 by hand. T-E2E-34 (`docs/13:819`) expects "To add" for A10 on a fresh list, and the mock's `seed` data set has her as a member (`packages/mock-api/src/seed.ts:1424-1437`) although `docs/17:107` calls it "exactly the seed of `13` section 2". On the server's seed she is in no group, so T-E2E-34 as written cannot hold on the real API.
4. **The audit row of a real call that placed or queued nobody.** BR-GRP-15 and BR-GRP-16 say "a real call … writes the audit row". The server writes none for an empty call; the mock writes one (finding 4).
5. **`docs/17:87`** says the real answers of the mock "write members, `add_member` and `group_invite` messages". The mock has no `add_member` message: a direct add is only `add_queued_at` on the member, as `EP-GRP-10` has done since D-103 (`routes/groups.ts:676`). Is the sentence or the mock to change?
6. **"Bring in" while the `group_invite` template is switched off.** BR-GRP-16 does not say. The server skips each such member with `needs_staff` (`groups/service.ts:1779-1782`), and the screen then reads "Cannot be messaged: not on WhatsApp, marked Do not message, or archived", which names three other causes.
