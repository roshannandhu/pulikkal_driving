# 06 · WhatsApp automation

How messages are created, queued, limited, sent and logged. Tables are in `03` (`wa_senders`, `wa_send_counts`, `wa_templates`, `wa_outbox`, `gateway_auth_state`). Endpoints are in `05` (`EP-ADM-10..17`, `EP-GW-01..04`, `EP-WA-01..11`).

**What this is.** Unofficial automation: a real WhatsApp number is linked to our gateway the same way WhatsApp Web is linked, using the open-source `baileys` library. WhatsApp does not approve this. A number can be logged out or banned. The design lowers that risk and keeps the school working when it happens; it cannot remove the risk.

## 1. Parts

| Part | Where | Job |
|---|---|---|
| Enqueue | `apps/api/src/wa/enqueue.ts` | The only code that inserts into `wa_outbox`. Called inside the same batch as the business change |
| Templates | `packages/shared/src/templates.ts`, `wa_templates` | Turn a template and values into the final text |
| Limits | `apps/api/src/wa/limits.ts` | Decide how many messages a sender may send now; estimate how long a send will take |
| Scheduler | `apps/api/src/wa/scheduler.ts` | Every 5 minutes: queue due reminders, tidy leases and expiries |
| Gateway routes | `apps/api/src/wa/gateway.routes.ts` | Hand jobs to the gateway, draw the receipt PDF of a leased job on request (`EP-GW-05`, D-134) and record results |
| Gateway | `apps/wa-gateway` on a VPS, or on a free Render web service (D-128) | Holds WhatsApp sessions, sends, reports. Work arrives only by its own outbound HTTPS calls. On a VPS no port is open. On Render one port answers `GET /healthz` and nothing else (4.3) |

## 2. Senders and linking

| ID | Rule |
|---|---|
| BR-WA-01 | A **sender** is one WhatsApp number, a row in `wa_senders`, created by the Super Admin with a label, or created for a branch that has none when its staff first link a number (BR-WA-07). Safety limits belong to the sender, not the branch |
| BR-WA-02 | **Link by QR.** The Super Admin presses Link (`EP-ADM-14`), or a branch's staff press Connect WhatsApp (`EP-WA-13`, BR-WA-07), with method `qr` → `desired` = `link`. On its next pull the gateway starts a session and reports state `pairing` with a `qr` string, refreshed as WhatsApp issues new ones. The API stores it in `qr_payload` with `link_expires_at` = now + 60 s. The web page polls `EP-ADM-12` (the branch page: `EP-WA-14`) every 2 seconds and draws the QR. When the phone scans it, the gateway reports `connected` with the phone number; the API sets `status` = `connected`, `connected_at`, `desired` = `idle`, clears `qr_payload`. If no scan happens within 3 minutes the gateway stops the attempt and reports `idle`; the page shows "Timed out. Try again" |
| BR-WA-03 | **Link by code** (when a second phone is not at hand to show the QR). Method `code` with the number in digits including country code. The gateway asks WhatsApp for an 8-character pairing code and reports it; the page shows it; the person linking enters it on the phone under Linked devices → Link with phone number. Outcome as in BR-WA-02 |
| BR-WA-04 | **Which branch uses which number.** `branches.wa_sender_id` (`EP-ADM-03`). Both branches may point to one sender, or each to its own. A change applies from the next pull; waiting messages follow the branch's current sender. A branch with no sender queues nothing (BR-WA-10) |
| BR-WA-05 | **Connection state.** Each pull carries every sender's state. The API copies it to `status` and sets `last_seen_at`. State `logged_out` also sets `paused` = 1 with reason `logged_out`. State `connected` clears a pause whose reason is `logged_out`, because the number has been linked again and the cause is gone (D-148); a pause with reason `manual` or `failures` stays. Alerts follow BR-DSH-07 |
| BR-WA-06 | **Unlink.** Super Admin presses Log out (`EP-ADM-15`), or the Super Admin or branch staff press Disconnect on the branch's WhatsApp page (`EP-WA-16`, D-148, BR-WA-07) → `desired` = `logout`. The gateway logs the session out, deletes its stored keys and reports `idle`; the API sets `status` = `unlinked`, `phone` = NULL. `idle` means that no session is saved: a session that is opening after a start is reported as `disconnected` (section 4.3), so a `logout` pressed while the gateway is down or starting waits and is carried out once the gateway runs (D-146). Until then the owner's page shows "Logging out…" (`09`, SCR-ADMIN-WA) and the branch's page "Disconnecting…" (SCR-WA-LOG) |
| BR-WA-07 | **Linking by branch staff** (D-097). Staff of a branch may start BR-WA-02 or BR-WA-03 for the sender their branch uses (`EP-WA-13`) and read its link state (`EP-WA-14`). When the branch has no sender, one is created with the default limits and the label "{short name} number" and is given to that branch (BR-WA-04). It is refused with `WRONG_STATUS` while the sender is `connected` or `disconnected`, so a working number is replaced only after it is disconnected (BR-WA-06). A sender shared by both branches may be linked by the staff of either. **Pause, resume and disconnect by branch staff (D-148):** staff may pause or resume the sender their branch uses (`EP-WA-15`) and disconnect it (`EP-WA-16`), with the audit rows of `EP-ADM-13` and `EP-ADM-15` under their name; they are refused (`FORBIDDEN`) when another active branch uses the same sender, so one branch never stops the other's messages. Limits, pause-all, delete, further senders and BR-WA-04 stay with the Super Admin. Audit `sender.link` with the staff member's name |

## 3. Outbox

| ID | Rule |
|---|---|
| BR-WA-10 | **Queue with the business change.** `enqueue()` adds an `INSERT` to the caller's batch, so the message exists if and only if the change was saved. It returns a `MessageResult` and inserts nothing when: the branch has no sender (`no_sender`), the template is switched off (`off`), the student has `wa_blocked` = 1 (`blocked`) or `wa_invalid` = 1 (`invalid_number`). A disconnected or paused sender is **not** a reason to skip: the row waits |
| BR-WA-11 | **No duplicates.** Every row has a unique `dedupe_key` and is inserted with `INSERT OR IGNORE`. Keys are listed in section 3.1 |
| BR-WA-12 | **Statuses.** See 3.2. A row only moves along the arrows shown |
| BR-WA-13 | **Lease.** A pull hands out rows by marking them `leased` with a random `lease_token` and `leased_at`. A lease lasts 10 minutes; the scheduler returns an older lease to `pending` without counting an attempt |
| BR-WA-14 | **Sent.** An ack with `result: "sent"` and the right token sets `sent`, `sent_at`, `wa_message_id`, adds 1 to `wa_send_counts` for the current IST day and hour, and sets the sender's `consecutive_failures` to 0 |
| BR-WA-15 | **Failed.** `DISCONNECTED`, `TIMEOUT` and `UNKNOWN` are retryable: `attempts` + 1; below 3 attempts the row returns to `pending` with `send_after` = now + 5 minutes × attempts; at 3 it becomes `failed`. `NOT_ON_WHATSAPP` and `REJECTED` become `failed` at once. `EXPIRED` becomes `expired`. Every failure except `NOT_ON_WHATSAPP` and `EXPIRED` adds 1 to the sender's `consecutive_failures` (BR-WA-36). Staff can retry a `failed` or `expired` row (`EP-WA-07`): it returns to `pending` with `attempts` = 0, `send_after` = now, `expires_at` = now + 24 hours |
| BR-WA-16 | **Skip at lease time.** Before a row with a `student_id` is handed out, the student is checked: archived, `wa_blocked` or `wa_invalid` sets the row to `skipped` with the reason in `last_error` |
| BR-WA-17 | **Expiry.** A `pending` row whose `expires_at` has passed becomes `expired` (checked by the scheduler and again at lease time). Default lifetimes are in section 5.1 |
| BR-WA-18 | **Manual fallback.** For a row to a phone that is not `sent`, the API returns `manual_link` = `https://wa.me/91{phone}?text={url-encoded body}`. Staff open it, send from their own WhatsApp, and press "Mark as sent" (`EP-WA-09`), which sets `sent_manual`. For a group target the screen offers "Copy text" |
| BR-WA-19 | **Not on WhatsApp.** An ack with `NOT_ON_WHATSAPP` sets `students.wa_invalid` = 1 and cancels that student's other `pending` rows |

### 3.1 Dedupe keys

| Message | `dedupe_key` |
|---|---|
| Welcome at enrolment | `welcome:{student_uid}` |
| Payment received | `pay:{payment_uid}` (also for an approved collection, D-133: the payment, and so the key, exists only from the approval) |
| Payment cancelled | `void:{payment_uid}` |
| Refund issued | `refund:{payment_uid}` |
| Extra classes added | `extra:{change_uid}` (a UUID made for the change and stored in its `student.extra_classes` audit row) |
| Balance reminder (automatic, manual, bulk) | `fee:{student_id}:{YYYY-MM-DD}` |
| Learner's test reminder | `ltest:{student_id}:{YYYY-MM-DD}` (the date of the learner's test) |
| Driving test reminder | `dtest:{student_id}:{YYYY-MM-DD}` (the date of the driving test) |
| Group invite | `invite:{group_id}:{student_id}:{YYYY-MM-DD}` |
| Road Safety Class, first message to a group (D-143) | `safety:{class_id}:new:g{group_id}` (no `change_stamp`: a group gets it once) |
| Road Safety Class reminder | `safety:{class_id}:{change_stamp}:{reminder_index}:g{group_id}` |
| Road Safety Class changed | `safetychg:{class_id}:{change_stamp}:g{group_id}` |
| Road Safety Class cancelled | `safetycxl:{class_id}:g{group_id}` |
| Announcement | `ann:{announcement_uid}:{student_id}` or `ann:{announcement_uid}:g{group_id}` |
| Template resent by hand | `tpl:{kind}:{student_id}:{YYYY-MM-DD}` |
| Create WhatsApp group | `grpcreate:{group_uid}:{attempt_number}` |
| Add a student to a WhatsApp group | `grpadd:{group_id}:{student_id}:{YYYY-MM-DD}` |

Dates in keys are IST business dates.

### 3.2 Status diagram

```
                 ┌──────────── lease older than 10 min ───────────┐
                 ▼                                                │
 (insert) → pending ──lease──▶ leased ──ack sent──▶ sent          │
              │  ▲               │└──ack failed, retryable, attempts<3 ──┘ (back to pending, later send_after)
              │  │               ├──ack failed, final──▶ failed ──staff retry──▶ pending
              │  │               └──ack EXPIRED──▶ expired ──staff retry──▶ pending
              │  └── staff retry
              ├──expires_at passed──▶ expired
              ├──student archived / blocked / invalid at lease──▶ skipped
              ├──staff cancel, or the cause was withdrawn──▶ cancelled
              └──staff "Mark as sent"──▶ sent_manual      (also allowed from failed and expired)
```

`sent`, `sent_manual`, `cancelled` and `skipped` are final.

## 4. Gateway protocol

### 4.1 Pull (`EP-GW-01`)

The gateway calls it every `poll_after_s` seconds (15 normally; 2 while any sender has `desired` = `link`). The call does three things.

1. **State in.** For each reported sender: store state, QR or pairing code, phone, error (BR-WA-02, 03, 05). Store `gateway.last_pull_at` and `gateway.version` in `system_kv`. Apply delivery `receipts` to `delivered_at`.
2. **Orders out.** For every sender: `desired`, link method and number, and the gap range.
3. **Jobs out.** For each sender reported `connected` and `ready` (its local queue is empty):
   - `allowed` = BR-WA-31..34, 36 (0 when paused, outside hours or at a cap);
   - `n` = min(`max_jobs`, `allowed`);
   - take the branches whose `wa_sender_id` is this sender; from their outboxes select `pending` rows with `send_after` ≤ now, ordered by `priority`, `send_after`, `id` across the branches, applying BR-WA-16 and BR-WA-17;
   - lease the first `n` and return them, each with its branch slug and `lease_token`. A `payment_received` row with `attachment_kind` gets `attachment` in its job (`EP-GW-01`, D-134); the PDF is not made here.

The gateway asks for at most 5 jobs per sender per pull.

**Media (`EP-GW-05`, D-134).** A job whose `attachment` is not null is completed by one more call, `GET attachment.url`, made by the gateway just before it sends that job (4.3, BR-WA-65). It is not part of the pull: a slow or failed PDF never delays the other jobs' leases, and a job whose PDF cannot be fetched is sent as text.

### 4.2 Ack (`EP-GW-02`)

One call per job, straight after the send attempt. The API finds the row by `branch` and `uid`, checks the `lease_token`, and applies BR-WA-14 or BR-WA-15. For an `add_member` job it applies BR-WA-54, and for a `check_members` job BR-WA-55. An ack with a stale token changes nothing and still answers 200, so the gateway never retries an ack forever. The same holds for an ack, or a delivery receipt, whose row no longer exists: when a student is deleted (BR-STU-22, D-120) their outbox rows go with them, also one that is leased at that moment.

### 4.3 Gateway behaviour

| Topic | Behaviour |
|---|---|
| Sessions | One Baileys socket per sender. Keys are stored with Baileys' SQLite auth state in `DATA_DIR/sender-{id}.sqlite` (needs Node 22.13 or later). `useMultiFileAuthState` is not used. When the gateway starts it restores the saved session of every `sender-{id}.sqlite` file it finds in `DATA_DIR`, not only of the IDs named in `SENDER_IDS`, so that a second branch's number is not reported as unlinked after a restart (T-GW-13). While a restored session is opening it is reported as `disconnected` with the error "Connecting after a restart", never as `idle`, which would tell the API that no session is saved and end a waiting `logout` unheard (BR-WA-06, D-146, T-GW-23) |
| Login keys kept in the central database (D-128) | Only when `STATE_STORE=api` (Render, whose disk is wiped at every restart). The default `disk` changes nothing above. The gateway mirrors each sender's auth state, the creds row (`type` and `id` both `creds`) and every signal-key row, to the central table `gateway_auth_state`; `DATA_DIR/sender-{id}.sqlite` stays the working store. **At start**, before it looks for saved sessions, it reads all rows (`EP-GW-03`), decrypts them, rebuilds the `sender-{id}.sqlite` files and then restores the sessions as the row above says, so a restart needs no new link (T-GW-14). **While running**, every changed or deleted row is sent with `EP-GW-04` within about 5 seconds (debounced, at most 50 rows a request) and once more at shutdown (`SIGTERM`). A failed upload is logged and retried, and never delays a send (T-GW-15). When a sender is logged out (BR-WA-06) or WhatsApp answers 401, the gateway clears that sender's rows (`clear: true`). **Encryption:** every value is encrypted in the gateway with AES-256-GCM and the key `GATEWAY_STATE_KEY` (32 random bytes, base64) before it leaves; the additional authenticated data is `{sender_id}:{type}:{id}`, so a row cannot be moved to another sender or key. The API and the database hold ciphertext only. A row that does not decrypt (wrong key, altered row) is treated as no saved session for that sender; with `STATE_STORE=api` and no valid key the gateway refuses to start (T-GW-16). If the key is lost, the numbers are linked again by QR; nothing else is lost |
| Health port (D-128) | Only when `PORT` is set (Render sets it): the gateway listens on it and answers `GET /healthz` with `200 {"ok":true}`, and `404` for every other path. A `HEAD` request, which some monitors send, gets the same status with no body. The answer holds no state and no secret. With `PORT` unset (the VPS) no port is opened (T-GW-17). An UptimeRobot monitor calls the address every 5 minutes so that the free Render service does not sleep (`15`, section 7A), and the Worker calls it at every 5-minute run when `GATEWAY_HEALTH_URL` is set (D-146, `02` section 8). Neither call is promised to wake a sleeping free service |
| Shutdown | On `SIGTERM` the gateway finishes the job in hand and its ack, sends the waiting login-key rows when `STATE_STORE=api`, and exits |
| Send loop | Per sender, one job at a time. After each send attempt wait a random whole number of seconds from `gap_min_s` to `gap_max_s` |
| Before sending | If `expires_at` has passed, ack `failed` with `EXPIRED` and do not send |
| Attachment (D-134, BR-WA-65) | A job with `attachment` is a text message with a document. The gateway fetches `attachment.url` with `Authorization: Bearer <GATEWAY_SECRET>`, 15-second time-out, at most 2 MB, the body must start with `%PDF-`. On success it calls `sendDocument` with the job's `body` as the caption; on any failure it logs one JSON line (the `uid` and the reason, no body) and calls `sendText` with the same `body`. The number check, the journal, the gap, the caps and the ack are as for text. The fetched bytes are held in memory for that send only and written nowhere |
| Number check | Before the first message to a number, ask WhatsApp whether it exists (`onWhatsApp`). A "no" is acked as `NOT_ON_WHATSAPP`. Positive answers are remembered for 30 days in the journal |
| Journal | `DATA_DIR/journal.sqlite`, table `sent(uid PRIMARY KEY, branch, wa_message_id, at)`. Written right after a successful send and before the ack. If a leased `uid` is already in the journal the gateway acks `sent` again and does not send. Rows older than 7 days are deleted. The journal is never mirrored to the central database (D-128): on Render a restart empties it, together with the 30-day number cache, which only repeats number checks. The risk that remains is in section 11 |
| Group sends | `cachedGroupMetadata` is implemented so a group message does not fetch the member list each time |
| Adding to a group | One student for each `add_member` job, never a list. The gateway first asks whether the number is on WhatsApp (as for a message), finds the group (from its JID, or from the invite code of a pasted link, remembered afterwards), and checks in the cached group data that the sender is an admin. Only then does it ask WhatsApp to add the student. It never retries an add that WhatsApp refused |
| Disconnects | By Baileys status code: 401 logged out → delete keys, report `logged_out`. 440 replaced by another connection → stop, report `disconnected`, do not reconnect by itself. 403 or 411 → stop and report `disconnected` with the code. 408, 428, 500, 503 → reconnect with back-off 5, 15, 45, 120 seconds. 515 → reconnect at once |
| API unreachable | Keep sessions alive, retry the pull with back-off from 5 to 60 seconds |
| Logs | JSON lines. Never a message body. Phone numbers masked to the last 4 digits |
| Secrets | `GATEWAY_SECRET` and session files never leave the VPS and are never committed. On Render (D-128) `GATEWAY_SECRET` and `GATEWAY_STATE_KEY` exist only in the service's environment, and the session data leaves the service only as ciphertext, to `gateway_auth_state` |

### 4.4 Provider interface

All WhatsApp calls sit behind one interface so the official Cloud API can replace Baileys later without touching the puller or the API.

```ts
type SenderState =
  | { state: 'idle' } | { state: 'pairing'; qr?: string; pairing_code?: string }
  | { state: 'connected'; phone: string } | { state: 'disconnected'; error: string } | { state: 'logged_out' }

interface WaProvider {
  link(senderId: number, how: { method: 'qr' } | { method: 'code'; phone: string }): void
  state(senderId: number): SenderState
  numberExists(senderId: number, phone: string): Promise<boolean>
  sendText(senderId: number, target: { type: 'phone' | 'group'; value: string }, body: string): Promise<{ messageId: string }>
  // D-134, BR-WA-65. A document with a caption to a phone. The Baileys implementation sends { document: bytes, fileName, mimetype, caption }.
  sendDocument(senderId: number, target: { type: 'phone'; value: string },
               doc: { bytes: Uint8Array; fileName: string; mimetype: 'application/pdf'; caption: string }): Promise<{ messageId: string }>
  // BR-WA-55. The phone numbers (10 digits) of the group's members. Rejects with NOT_GROUP_ADMIN when the group cannot be read.
  groupMembers(senderId: number, group: { jid: string } | { inviteLink: string }): Promise<string[]>
  // BR-WA-54. Rejects with ADD_REFUSED, NOT_GROUP_ADMIN or NOT_ON_WHATSAPP when that is WhatsApp's answer.
  addToGroup(senderId: number, group: { jid: string } | { inviteLink: string }, phone: string): Promise<'added' | 'already_member'>
  logout(senderId: number): Promise<void>
}
```

Files: `provider.ts` (interface), `baileys-provider.ts` (implementation), `fake-provider.ts` (tests), `puller.ts`, `sessions.ts`, `journal.ts`, `logger.ts`, `remote-state.ts` (the login-key mirror and its encryption, D-128), `health.ts` (the health port, D-128), `index.ts`.

## 5. Templates

| ID | Rule |
|---|---|
| BR-WA-20 | There are twelve stored templates per branch (5.1; ten before D-107 added the two test reminders). An announcement is free text and has no stored template |
| BR-WA-21 | Each template may use only the variables listed for its kind (5.2), written `{name}` |
| BR-WA-22 | **Rendering.** Replace each variable with its value. Then remove every line that contained at least one variable and whose variables are all empty. Collapse runs of blank lines to one. Trim. The stored body is limited to 1,000 characters. WhatsApp's own marks (`*bold*`, `_italic_`) pass through unchanged |
| BR-WA-23 | **Values.** Money: `₹5,000`, or `₹5,000.50` when there are paise. Dates: `DD-MM-YYYY`. Times: `9:00 AM`. Payment method: `cash` → പണം, `upi` → UPI, `bank` → ബാങ്ക്, `other` → മറ്റുള്ളവ. Names and places exactly as stored |
| BR-WA-24 | Each template has an `enabled` switch. Off means that message is never queued (BR-WA-10) |
| BR-WA-25 | **Preview** renders a body with a chosen student's real values, or sample values (Rahul Kumar, fee ₹10,000, paid ₹5,000, balance ₹5,000) |
| BR-WA-26 | Only the Super Admin saves a template. Saving a body with an unknown variable is refused (`TEMPLATE_UNKNOWN_VARIABLE`). "Reset to default" restores the seed body. Every save is audited with the old and new body. Staff may read and preview |

### 5.1 Kinds

| `kind` | Sent when | Priority | Lifetime (`expires_at`) |
|---|---|---|---|
| `welcome` | A student is enrolled; for a student added by an instructor, when staff approve them (BR-WA-40, D-136) | 2 | 48 hours |
| `payment_received` | A payment is recorded, or an instructor's collection is approved (BR-WA-41); carries the receipt PDF (BR-WA-65) | 1 | 48 hours |
| `payment_cancelled` | A payment is cancelled (BR-WA-42) | 1 | 48 hours |
| `refund_issued` | A refund is recorded (BR-WA-43) | 1 | 48 hours |
| `fee_reminder` | Before the test date, or by hand (BR-WA-44, 45) | 4 | 36 hours |
| `learners_test_reminder` | The day before the learner's test (BR-WA-63) | 3 | 09:00 IST on the test date |
| `driving_test_reminder` | The day before the driving test (BR-WA-63) | 3 | 09:00 IST on the test date |
| `group_invite` | Direct adding is switched off or WhatsApp did not allow the add, or staff send the link (BR-WA-46), or staff press "Bring in" (BR-GRP-16) | 2 | 72 hours |
| `safety_class_reminder` | Posted in the class's WhatsApp groups (D-143): when a Road Safety Class is created or a group is linked to it, and again at each reminder time (BR-WA-47) | 3 | The class start time |
| `safety_class_changed` | Posted in the class's groups when the class was moved and staff chose to notify (BR-WA-48) | 3 | The new start time |
| `safety_class_cancelled` | Posted in the class's groups when the class was cancelled and staff chose to notify (BR-WA-48) | 3 | The original start time |
| `extra_classes` | Extra classes are added (BR-WA-62) | 2 | 48 hours |
| `announcement` (not stored) | Staff send one (BR-WA-49) | 5 | 48 hours |
| `check_members` (a job, not a message) | Staff press "Check who joined" (BR-WA-55), or the scheduler runs the daily check (BR-WA-64) | 2 | 1 hour |
| `add_member` (a job, not a message) | A member is brought into a group that has a link, or staff press "Add on WhatsApp" (BR-WA-54) or "Bring in" (BR-GRP-16) | 2 | 24 hours |

### 5.2 Variables

| Variable | Meaning | Available in |
|---|---|---|
| `{student_name}` | Student's name | all except the three `safety_class_…` kinds, which go to a group (D-143) |
| `{student_code}` | For example `PLK-00042` | all except the three `safety_class_…` kinds |
| `{branch_name}` | `settings.profile.name` | all |
| `{branch_phone}` | `settings.profile.phone` | all |
| `{total_fee}` `{total_paid}` `{balance}` | Money now, after the change | `welcome`, `payment_received`, `payment_cancelled`, `refund_issued`, `fee_reminder`, `extra_classes` |
| `{extra_classes}` `{extra_fee}` `{total_classes}` | Classes added now, the fee added for them, and the new total of classes (road and ground together, D-147). `{extra_fee}` is empty when it is ₹0, so its line is left out (BR-WA-22) | `extra_classes` |
| `{amount}` `{receipt_no}` `{paid_on}` `{method}` | This payment or refund | `payment_received`, `payment_cancelled`, `refund_issued` |
| `{mock_test_link}` | `settings.welcome.mock_test_link` | `welcome` |
| `{test_date}` | Driving test date, empty when none | `fee_reminder`, `driving_test_reminder` |
| `{learners_test_date}` | Learner's test date | `learners_test_reminder` |
| `{group_name}` `{group_link}` | Group and its invite link | `group_invite` |
| `{class_name}` `{class_date}` `{class_time}` `{class_place}` | Road Safety Class | the three `safety_class_…` kinds |

An announcement may use `{student_name}`, `{branch_name}` and `{branch_phone}` only.

## 6. Default templates (Malayalam)

**Owner review needed before go-live.** These are drafts. Read each one aloud and correct the wording in Settings → WhatsApp templates.

`welcome`
```
നമസ്കാരം {student_name},

{branch_name}-ലേക്ക് സ്വാഗതം! നിങ്ങളുടെ അഡ്മിഷൻ രജിസ്റ്റർ ചെയ്തിരിക്കുന്നു.

സ്റ്റുഡന്റ് ഐഡി: {student_code}
ആകെ ഫീസ്: {total_fee}
അടച്ച തുക: {total_paid}
ബാക്കി തുക: {balance}

ലേണേഴ്സ് ടെസ്റ്റിന് തയ്യാറെടുക്കാൻ ഈ ആപ്പ് ഉപയോഗിക്കുക:
{mock_test_link}

ഈ നമ്പർ സേവ് ചെയ്യുക. സംശയങ്ങൾക്ക് വിളിക്കുക: {branch_phone}
```

`payment_received`
```
നമസ്കാരം {student_name},

നിങ്ങളുടെ പേയ്‌മെന്റ് ലഭിച്ചു. നന്ദി!

ലഭിച്ച തുക: {amount}
രസീത് നമ്പർ: {receipt_no}
തീയതി: {paid_on}
അടച്ച രീതി: {method}

ആകെ ഫീസ്: {total_fee}
ഇതുവരെ അടച്ചത്: {total_paid}
ബാക്കി തുക: {balance}

{branch_name}
```

`payment_cancelled`
```
നമസ്കാരം {student_name},

രസീത് നമ്പർ {receipt_no} ({amount}) റദ്ദാക്കിയിരിക്കുന്നു.

ഇതുവരെ അടച്ചത്: {total_paid}
ബാക്കി തുക: {balance}

സംശയമുണ്ടെങ്കിൽ വിളിക്കുക: {branch_phone}
{branch_name}
```

`refund_issued`
```
നമസ്കാരം {student_name},

{amount} നിങ്ങൾക്ക് തിരികെ നൽകിയിരിക്കുന്നു.
രസീത് നമ്പർ: {receipt_no}

ഇതുവരെ അടച്ചത്: {total_paid}
ബാക്കി തുക: {balance}

{branch_name}
```

`fee_reminder`
```
നമസ്കാരം {student_name},

ഡ്രൈവിംഗ് ടെസ്റ്റിന് മുമ്പ് ബാക്കി ഫീസ് അടയ്ക്കണമെന്ന് ഓർമ്മിപ്പിക്കുന്നു.

ടെസ്റ്റ് തീയതി: {test_date}
ബാക്കി തുക: {balance}

{branch_name}
{branch_phone}
```

`learners_test_reminder` (D-107). Owner review needed.
```
നമസ്കാരം {student_name},

നിങ്ങളുടെ ലേണേഴ്സ് ടെസ്റ്റിനെക്കുറിച്ച് ഓർമ്മിപ്പിക്കുന്നു.

ടെസ്റ്റ് തീയതി: {learners_test_date}

കൃത്യസമയത്ത് എത്തിച്ചേരുക.

സംശയങ്ങൾക്ക് വിളിക്കുക: {branch_phone}
{branch_name}
```

`driving_test_reminder` (D-107). Owner review needed.
```
നമസ്കാരം {student_name},

നിങ്ങളുടെ ഡ്രൈവിംഗ് ടെസ്റ്റിനെക്കുറിച്ച് ഓർമ്മിപ്പിക്കുന്നു.

ടെസ്റ്റ് തീയതി: {test_date}

കൃത്യസമയത്ത് എത്തിച്ചേരുക.

സംശയങ്ങൾക്ക് വിളിക്കുക: {branch_phone}
{branch_name}
```

`group_invite`
```
നമസ്കാരം {student_name},

ലേണേഴ്സ് ടെസ്റ്റ് പാസായതിന് അഭിനന്ദനങ്ങൾ!

ഞങ്ങളുടെ വാട്സ്ആപ്പ് ഗ്രൂപ്പിൽ ചേരാൻ താഴെയുള്ള ലിങ്കിൽ ക്ലിക്ക് ചെയ്യുക:
{group_link}

ക്ലാസ് സംബന്ധിച്ച അറിയിപ്പുകൾ ഈ ഗ്രൂപ്പിൽ ലഭിക്കും.

{branch_name}
```

`safety_class_reminder`
```
എല്ലാവർക്കും നമസ്കാരം,

{class_name}-ൽ പങ്കെടുക്കേണ്ടത് നിർബന്ധമാണ്.

തീയതി: {class_date}
സമയം: {class_time}
സ്ഥലം: {class_place}

കൃത്യസമയത്ത് എത്തിച്ചേരുക.

{branch_name}
```

`safety_class_changed`
```
എല്ലാവർക്കും നമസ്കാരം,

{class_name}-ന്റെ സമയത്തിൽ മാറ്റമുണ്ട്.

പുതിയ തീയതി: {class_date}
പുതിയ സമയം: {class_time}
സ്ഥലം: {class_place}

{branch_name}
```

`safety_class_cancelled`
```
എല്ലാവർക്കും നമസ്കാരം,

{class_date}-ന് നടത്താനിരുന്ന {class_name} റദ്ദാക്കിയിരിക്കുന്നു. പുതിയ തീയതി പിന്നീട് അറിയിക്കുന്നതാണ്.

{branch_name}
```

`extra_classes` (D-073)
```
നമസ്കാരം {student_name},

നിങ്ങളുടെ കോഴ്സിൽ {extra_classes} അധിക ക്ലാസുകൾ ചേർത്തിരിക്കുന്നു.

ആകെ ക്ലാസുകൾ: {total_classes}
അധിക ക്ലാസുകളുടെ ഫീസ്: {extra_fee}

ആകെ ഫീസ്: {total_fee}
ഇതുവരെ അടച്ചത്: {total_paid}
ബാക്കി തുക: {balance}

സംശയങ്ങൾക്ക് വിളിക്കുക: {branch_phone}
```

Because of BR-WA-22, the "ടെസ്റ്റ് തീയതി" line disappears from a reminder sent to a student with no test date, and the "സ്ഥലം" line disappears when a class has no place. The two test reminders do not say "tomorrow": the text names the date, so it stays right when the message leaves on the morning of the test (BR-WA-63).

## 7. Safety limits

| ID | Rule |
|---|---|
| BR-WA-30 | Each sender has: `per_hour` (default 30, 1 to 200), `per_day` (150, 1 to 1000), `adds_per_day` (20, 0 to 200: the students it may add to groups directly in a day, 0 = never; BR-WA-52), `gap_min_s` and `gap_max_s` (10 and 30, minimum 3), sending hours `send_from_min` to `send_to_min` in minutes after midnight IST (480 to 1260, that is 8 am to 9 pm), `autopause_failures` (5, 1 to 50) and `paused`. Only the Super Admin changes them (`EP-ADM-13`); each change is audited |
| BR-WA-31 | **Hourly cap.** Sent in the current IST hour plus rows currently leased for this sender must stay below `per_hour` |
| BR-WA-32 | **Daily cap.** Sent on the current IST date plus rows currently leased must stay below `per_day` |
| BR-WA-33 | **Gap.** The gateway waits a random time between the two gap values after every send attempt, per sender |
| BR-WA-34 | **Sending hours.** Jobs are handed out only while the IST time of day is at or after `send_from_min` and before `send_to_min`. This includes group creation, group adds and checks. **Except the money messages** `payment_received`, `payment_cancelled` and `refund_issued` (`ANY_HOUR_TEMPLATE_KINDS` in `packages/shared/src/templates.ts`): they are handed out at any hour, so a student paying at night gets the receipt at once (D-137). The hour and day caps, the gap between messages, a pause and a disconnected number still hold them back |
| BR-WA-35 | **Order.** Lower priority number first, then earlier `send_after`, then lower `id`. So payment messages (1) leave before welcomes and invites (2), class and test reminders (3), balance reminders (4) and announcements (5) |
| BR-WA-36 | **Automatic pause.** When `consecutive_failures` reaches `autopause_failures`, `paused` = 1 with reason `failures`. A `logged_out` state pauses with reason `logged_out`; a later `connected` state ends that pause (BR-WA-05, D-148). A paused sender gets no jobs. The Super Admin un-pauses (`EP-ADM-13`), and so may the branch's staff for their branch's own sender (`EP-WA-15`, BR-WA-07, D-148) |
| BR-WA-37 | **Pause all.** One switch sets `paused` = 1 (reason `manual`) on every sender. Switching it off un-pauses only the senders whose reason is `manual` |
| BR-WA-38 | **Time estimate.** Before a send of more than one message the API returns an `Estimate` (7.1) and the screen shows it for confirmation. The same calculation is available for any count through `EP-WA-12` |
| BR-WA-39 | **Advice shown beside the limits** (not enforced): start a new number at 30 a day for the first week and raise slowly; use a separate SIM that has been on WhatsApp for some time; ask every student at the desk to save the school's number and send "Hi" first (a student who saved the number can also be added to a group when their own setting lets only contacts add them); keep direct adds at 20 a day or fewer; open WhatsApp on the phone at least once a week (WhatsApp logs linked devices out when the phone is unused for 14 days) |

### 7.1 Estimate algorithm

Pure function `estimate(sender, sentThisHour, sentToday, pendingAhead, newCount, now)` in `limits.ts`.

1. `total` = `pendingAhead` + `newCount`, where `pendingAhead` is the number of `pending` and `leased` rows already waiting for this sender across its branches.
2. `per_hour_effective` = min(`per_hour`, floor(3600 ÷ ((`gap_min_s` + `gap_max_s`) ÷ 2))).
3. Walk forward hour by hour from `now`, in IST:
   - outside sending hours, or paused: capacity 0 (a paused sender returns `minutes` = −1, shown as "Sending is paused");
   - first hour: capacity = min(`per_hour_effective` − `sentThisHour`, share of the hour that is left × `per_hour_effective`, `per_day` − `sentToday`);
   - later hours: capacity = min(`per_hour_effective`, what is left of that day's `per_day`); the day's count resets at midnight IST.
4. Stop when the summed capacity reaches `total`. `finishes_at` is that moment, `minutes` the distance from `now`, `spills_to_next_day` true when it falls on a later date.

Example: limits 30 an hour and 150 a day, gaps 10 to 30 s, nothing waiting, 60 new messages at 10:00 → about 2 hours, finishing near 12:00. The same send at 8:30 pm → 15 tonight, 45 tomorrow from 8 am, finishing near 9:30 am.

## 8. Automations

| ID | Rule |
|---|---|
| BR-WA-40 | **Welcome.** Queued when a student is created by single add, and by a normal-mode import when "send welcome" is ticked, if `settings.welcome.send_on_enrol` is true and the template is on. It carries the fee summary and `{mock_test_link}`. One message at enrolment: when the creation request includes an initial payment recorded by staff, the welcome reports it and no `payment_received` is queued. **A student added by an instructor (D-094, D-136)** is welcomed only when staff or the Super Admin approve the student (`EP-STU-24`, BR-STU-23), in the approval's batch and through `enqueue()` with the key `welcome:{student_uid}` of the student the approval makes; the instructor's request (`EP-STU-19`) and a rejection (`EP-STU-25`) queue nothing, so a rejected person is never messaged. The welcome reports the fee after the discount set at approval as unpaid: the money the instructor took becomes a waiting collection at the approval (BR-FEE-19), and its `payment_received` is queued by that collection's own approval (BR-WA-41). If the welcome is not queued (switched off), the initial payment gets its own `payment_received` |
| BR-WA-41 | **Payment received.** Queued for every payment except opening rows and the initial payment covered by BR-WA-40. **Timing (D-133):** for a payment collected by an instructor it is queued by the approval (`EP-PAY-14`), in the approval's own batch, and at no earlier moment: a request (`EP-PAY-09`) and a rejection (`EP-PAY-15`) queue nothing. The key is `pay:{payment_uid}` of the payment the approval makes; the usual checks of BR-WA-10 apply, and a refusal (`blocked`, `invalid_number`, `off`, `no_sender`) is returned in `message` of the approval and never stops the approval |
| BR-WA-42 | **Payment cancelled.** Queued when a payment is cancelled, unless its own `payment_received` row was still `pending` (then that row is cancelled and nothing is sent) or the payment was an opening row |
| BR-WA-43 | **Refund issued.** Queued for every refund |
| BR-WA-44 | **Automatic balance reminder.** The scheduler, once the IST time has reached `settings.fee_reminder.send_time`, selects active students with `test_date` = today + d for each d in `days_before`, a balance above 0, `stage` not `test_passed` or `licence_issued`, not blocked or invalid, and queues `fee_reminder` for each. Off when `enabled` is false |
| BR-WA-45 | **Manual and bulk balance reminder** use the same template and the same per-day key, so a student already reminded today is reported as `already_today` and not queued again |
| BR-WA-46 | **Group invite.** Queued by itself in two cases: a member comes into a `ready` or `manual` group, or the group becomes `ready` or `manual`, while the sender's direct adding is switched off (BR-GRP-04 step 3, D-100); and a direct add ended with `ADD_REFUSED` or `NOT_GROUP_ADMIN` (BR-WA-54, D-103). It is also queued when staff press "Send link" (BR-GRP-06), and for the members that "Bring in" (BR-GRP-16, D-129) does not add directly. The text has the group's name and link. `group_members.invite_sent_at` is set when the row is queued. The key `invite:{group_id}:{student_id}:{YYYY-MM-DD}` gives a student one link a day |
| BR-WA-47 | **Road Safety Class messages go to groups (D-143).** No Road Safety message is sent to a phone. Every row has `target_type` = `group`, `target` = the group's `wa_group_jid` or, for a `manual` group, its invite link (as BR-WA-49), `student_id` null and `related_type` = `safety_class`; the text is rendered with no student values; the row expires at the class start. A row is queued only for a group of the class (BR-SAF-10) that is not archived and has a link. **First message.** In the batch that creates a class (`EP-SAF-02`), copies it (`EP-SAF-09`), or adds students to it with groups ticked (`EP-SAF-06`), `safety_class_reminder` is queued once for each such group that has not been told yet, when the class is `scheduled` and has not started. Its key has no `change_stamp` (3.1), so a group gets it once for a class. A group that was linked while it could not be told (no link, the message switched off, no number) is told when staff tick it again under "Add students". **Reminders.** For each `scheduled` class the scheduler computes each reminder's due moment (`class_date` − `days_before`, at `time`, IST). Reminders due after the class start are ignored. At each run it takes the **latest** reminder that is already due and not yet queued, and queues it once for each group. A reminder that was already due when the group was linked to the class is not queued for that group: the first message covered it. Earlier reminders that were missed are not sent late. Nothing is queued once the class has started |
| BR-WA-48 | **Changed / cancelled notices** are queued only when staff tick "notify" (BR-SAF-06, BR-SAF-07): one message in each group of the class, as BR-WA-47. **A first message still waiting.** When a class is changed, the text and `expires_at` of its first-message rows that are still `pending` are rewritten with the new details in the same batch; they are not cancelled and not queued again, so a group never gets the first message twice. A row the gateway already holds goes out with the old details; "notify" covers it |
| BR-WA-49 | **Announcement.** Free text up to 1,000 characters. Audience: ticked students, the members of one group, or all active students. With `to_group_chat` and a group that has a link (`ready` or `manual`), one message is posted in the group chat instead of personal messages; for a `manual` group the gateway finds the chat from the link, as for `add_member` (BR-WA-54, D-113), and a link that no longer works ends `NOT_GROUP_ADMIN`. A dry run returns the count and estimate first. Blocked, invalid and archived students are reported as skipped |
| BR-WA-62 | **Extra classes added** (D-073). Queued when extra classes are added (BR-CLS-11), by staff, the Super Admin or an instructor of the branch (D-136), with the count, the fee added and the new totals. The usual checks apply (BR-WA-10): nothing is queued for a student marked "Do not message" or with a number not on WhatsApp |
| BR-WA-63 | **Test reminders** (D-107). The scheduler, once the IST time has reached `settings.test_reminder.send_time`, queues `learners_test_reminder` for each active student whose `learners_test_date` is tomorrow and who has no `learners_passed_on`, and `driving_test_reminder` for each active student whose `test_date` is tomorrow and whose `stage` is `test_scheduled`. The keys are `ltest:{student_id}:{date}` and `dtest:{student_id}:{date}`, where the date is the test date: a student gets each reminder once for a date, and a test moved to another day gets a new reminder for the new date. `related_type` = `student`. Priority 3. The message expires at 09:00 IST on the test date. Off when `enabled` is false; each of the two templates also has its own switch (BR-WA-24). The messages go through the outbox like every other message (BR-WA-10, BR-WA-16), so a student marked "Do not message" or whose number is not on WhatsApp gets none, and the sending hours, the gap, the caps and a pause all apply (section 7). A balance is not needed. A student with a balance may so get the balance reminder (BR-WA-44, 10:00 by default) and the test reminder (18:00 by default) on the same day; the one-a-day rule of BR-FEE-13 counts balance reminders only |
| BR-WA-64 | **Daily check of who joined** (D-129). Off unless `settings.groups.auto_check` is true (default false; only the Super Admin changes it). When it is true, at the first run of an IST day that is at or after 09:00 and before 21:00, for a branch that has a sender, the scheduler queues one `check_members` job (BR-WA-55: key `grpcheck:{group_id}:{YYYY-MM-DD-HH}`, `created_by` null, actor "Scheduler") for every group that is not archived and has an `invite_link`, and writes the business date under `groups.auto_check.{slug}` in `system_kv`; a later run of that day does nothing. So at most one job for each group a day, and a check that staff pressed in the same hour is not repeated (the key). The answers are applied by BR-GRP-14, which is unchanged: a member marked added by hand stays so until a later check disagrees. Nothing is sent to any student. The jobs are paced like every job (sending hours, gap, caps, a pause; section 7) and expire after an hour (BR-WA-55), so when the number is not connected they end unanswered and the next try is the next day. A branch with no sender queues nothing and writes no marker; with `auto_check` false nothing runs and nothing is written. The 09:00 time is chosen so that most answers are in before the 10:00 push of BR-PSH-02, which is not delayed when an answer is late. The setting is switched on only after V-21 is proved on a real number. The cron `*/5 * * * *` (`02` section 8) is enough: the first run at or after 09:00 is at most 5 minutes late |
| BR-WA-65 | **Receipt PDF on `payment_received`** (D-134). `enqueue()` sets `attachment_kind` = `receipt` and `payment_uid` on every `payment_received` row, in the payment's own batch (`03`, 3.9). Nothing else carries an attachment: `payment_cancelled`, `refund_issued`, reminders and announcements stay text. **At pull time** the API puts `attachment: { url, filename, mime }` in the job (`EP-GW-01`); the PDF is fetched only when the gateway calls `EP-GW-05` for that leased row. **Which PDF (D-138):** the app's own receipt (D-125, the picture of "Download PDF", with the logo, Malayalam and ₹), which the screen that saved the payment makes and uploads with `EP-PAY-16` straight after the save; `EP-GW-05` waits up to 10 seconds for it while the payment is less than 20 seconds old. When no upload has come, the API draws the D-134 PDF instead (A5, English, "Rs.", the built-in Latin font, a character it cannot draw printed as `?`; the content of the printed receipt with the logo left out), stored nowhere. **The gateway** (4.3) fetches it with `GATEWAY_SECRET` and sends it with `sendDocument`, the Malayalam text of the row as the caption, as one message of the usual caps and gap (BR-WA-31 to 36). If the fetch or the drawing fails (any status but 200, a time-out, a wrong size or type) the gateway sends the text alone with `sendText` and acks as for any text: **a receipt is never lost or delayed for its PDF**. A failure of `sendDocument` itself is an ordinary failed send (BR-WA-15): it is tried again as any message, and after the last try the row ends `failed` with no text-only resend; staff then send it by hand from SCR-WA-LOG ("Open in WhatsApp", "Mark as sent") (D-139 states this; it was so since D-134). The gateway's media fetch follows no redirect and stops reading past 2 MB. The journal, the lease, the ack and the dedupe key are the same as for text. The manual fallback of BR-WA-18 has no file: staff open the receipt page and send its PDF by hand if they wish |

## 9. WhatsApp groups: creating them and adding students

| ID | Rule |
|---|---|
| BR-WA-50 | Removed (D-113). The software does not create WhatsApp groups |
| BR-WA-51 | Removed (D-113). There is no first member: `settings.groups.first_member_phone` is gone |
| BR-WA-52 | **Adding a student directly** (D-103). The sender's number adds a student to a group only through an `add_member` job (BR-WA-54), and only a student who is a member of that group in the software (BR-GRP-04, BR-GRP-13): never anyone else, and never a list in one request. `adds_per_day` (BR-WA-30) is the most adds queued for a sender in one IST day, over all its branches. The count is `wa_send_counts.adds`, raised when a job is queued; when it has reached the limit no job is queued and the step is `limit_reached`. The count is kept in the central database, outside the branch's batch, so two saves at the same moment can pass the limit by a few; that is accepted. `adds_per_day` = 0 switches direct adding off, and the link is then the path (BR-GRP-04 step 3). A queued job is paced like a message: the sending hours, the gap, the hourly and daily caps and a pause all apply (BR-WA-31 to 37). Adding many people fast, or people who then report the number, is what WhatsApp bans: direct adding is proved on the spare number before any number of the school (V-22). Whether the gateway may read a group's member list, to mark the members who joined by the link without staff, is open (V-21). The button "Bring in" (BR-GRP-16, D-129) adds directly only under these limits, one `add_member` job for each member and never a list, and when `adds_per_day` is 0 or the day's adds are used up it queues the link instead; it therefore opens no new path to a ban, and while every sender is at 0 (V-22) it only sends links |
| BR-WA-53 | **Pasted link** (D-113). Staff make the group on the school's phone, make the school's number an admin of it (Group info, Group settings, Edit group admins), copy its link (Group info, Invite via link, Copy link) and paste it when they create the batch period, or later. It must start with `https://chat.whatsapp.com/`. WhatsApp's "Copy link" adds `?mode=...` after the code: the gateway uses only the code (the text between the last `/` and any `?` or `#`), because WhatsApp answers `bad-request` to a code with the suffix on it (found on the test server, 2026-12-29). The group is `manual`, the members waiting for it are brought in (BR-GRP-04), and the link can be sent again (BR-GRP-06). If the school's number is not an admin, every direct add ends `NOT_GROUP_ADMIN` and the members are sent the link (BR-WA-54) |
| BR-WA-54 | **The `add_member` job** (D-103). `target` is the student's phone and `student_id` the student; `body` is the group's `wa_group_jid`, or its invite link for a `manual` group, which has no JID; `related_type` = `group`. Priority 2, lifetime 24 hours, key `grpadd:{group_id}:{student_id}:{YYYY-MM-DD}`, so a student is tried at most once a day for a group. A job that has ended `failed`, `expired` or `cancelled` does not use up that try: when staff press "Add on WhatsApp" again (BR-GRP-13), the ended row keeps its history under the key `...:retry{id}` and a new job takes the key (found on the test server: a failed add was shown as "already being added" for the rest of the day). The gateway's steps are in 4.3. **Acks:** `sent` with `add` = `added` or `already_member` → `wa_added_at` = now, and the ack counts as one send (BR-WA-14). `failed` with `ADD_REFUSED` (WhatsApp did not allow this number to add the person) → `add_error` = `refused` and the invite is queued (BR-WA-46). `NOT_GROUP_ADMIN` (the sender is not in the group, is not an admin of it, or the pasted link no longer works; V-23) → `add_error` = `not_admin` and the invite is queued. `NOT_ON_WHATSAPP` → BR-WA-19 and `add_error` = `failed`. The retryable codes follow BR-WA-15, and a row that ends `failed` or `expired` sets `add_error` = `failed`. `ADD_REFUSED` and `NOT_GROUP_ADMIN` are final and do not add to `consecutive_failures`. Whenever the row ends, in any status, `add_queued_at` is cleared. `EP-WA-07` to `EP-WA-09` answer `WRONG_STATUS` for an `add_member` row: staff press "Add on WhatsApp" (BR-GRP-13) |
| BR-WA-55 | **The `check_members` job** (D-113). `body` is the group's `wa_group_jid`, or its invite link; `target` = `none`; `related_type` = `group`. Priority 2, lifetime 1 hour, key `grpcheck:{group_id}:{YYYY-MM-DD-HH}`, so a group is read at most once an hour. The gateway resolves the group (as for `add_member`), reads its participants once, and acks `sent` with `members` = the 10-digit phone numbers (a participant whose number cannot be read, because WhatsApp shows an internal ID instead, is left out). `NOT_GROUP_ADMIN` is final. The ack does not count as a send (BR-WA-14) and does not add to `consecutive_failures`. The API applies BR-GRP-14. `EP-WA-07` to `EP-WA-09` answer `WRONG_STATUS` for a `check_members` row. The row is queued by staff (`EP-GRP-11`) or by the scheduler (BR-WA-64, D-129) |

## 10. Scheduler

| ID | Rule |
|---|---|
| BR-WA-60 | Runs every 5 minutes for each active branch, in this order: return stale leases (BR-WA-13); expire old rows (BR-WA-17); queue balance reminders (BR-WA-44); queue Road Safety Class reminders (BR-WA-47); queue test reminders (BR-WA-63); queue the daily group check (BR-WA-64, D-129; only when `settings.groups.auto_check` is on). Every step uses `INSERT OR IGNORE` or a guarded `UPDATE`, so running twice changes nothing |
| BR-WA-61 | Once a day at 03:00 IST: delete `idempotency_keys` older than 48 hours, `wa_send_counts` older than 60 days and expired `login_codes` (D-131); run the cache check (BR-DSH-06) |

## 11. What happens when things go wrong

| Situation | What the system does | What staff see |
|---|---|---|
| The gateway or its host (the VPS, or the Render service) is down | Messages wait as `pending`. Business actions are unaffected. Log out and linking wait for the gateway (BR-WA-06) | Alert `WA_GATEWAY_OFFLINE` after 3 minutes. After 15 minutes every Super Admin gets the push "WhatsApp server offline" (BR-PSH-02, D-146). The owner's pages show "Not checked since {date, time}" on every number instead of its last known status (`09`, SCR-ADMIN-WA) |
| Phone lost internet for long, or WhatsApp logged the device out | Gateway reports `logged_out`; sender is paused | Alert `WA_DISCONNECTED`; Super Admin links again by QR |
| Number banned by WhatsApp | Sends fail; automatic pause after 5 failures | Alert `WA_PAUSED` (failures). Link a different number, assign it to the branch; waiting messages go out from the new number |
| Daily limit reached | Remaining messages wait for tomorrow 8 am | Queue count on the WhatsApp page; estimate shown before big sends |
| A Road Safety message could not go before the class, or the group's link no longer works | Row becomes `expired`; a dead link ends `failed` (`NOT_GROUP_ADMIN`) | Alert `WA_EXPIRED`; the class page lists the message under "Message did not reach" with "Copy text", so staff post it in the group by hand and press "Mark as sent" |
| Student's number is not on WhatsApp | Row `failed`; `wa_invalid` set | Warning badge on the student; fix the number |
| Gateway crashed between sending and reporting | After the lease returns, the journal shows it was sent; the gateway reports `sent` without sending again | Nothing |
| On Render, the process dies in the seconds between a WhatsApp send and its accepted ack (D-128) | The journal was on the wiped disk, so after the 10-minute lease returns that one message is sent a second time. Accepted risk. An orderly `SIGTERM` (a deploy, a restart from the dashboard) does not cause it: the gateway finishes the job in hand and its ack before it exits | The student gets one message twice |
| Render restarted the service (D-128) | The login keys are read back from `gateway_auth_state` and every session is restored; no rescan. Messages wait as `pending` meanwhile | Nothing, or `WA_GATEWAY_OFFLINE` if it takes more than 3 minutes |
| `GATEWAY_STATE_KEY` was lost or changed (D-128) | The stored rows no longer decrypt and count as no saved session | The sender shows as not linked; link again by QR |
| Staff need to send right now while disconnected | — | "Open in WhatsApp" on the message, then "Mark as sent" |

## 12. Gateway configuration

| Variable | Meaning |
|---|---|
| `API_BASE_URL` | `https://<APP_DOMAIN>/api` |
| `GATEWAY_SECRET` | Shared secret, same value as the Worker secret of that name |
| `DATA_DIR` | Folder for session and journal files, mode 700 |
| `LOG_LEVEL` | `info` by default |
| `MAX_JOBS` | Jobs requested per sender per pull, default 5 |
| `WA_PROVIDER` | `baileys` (default) or `fake` for local runs and tests |
| `SENDER_IDS` | Comma list of the sender IDs the gateway tracks from its start, default `1`. A sender with a saved session file is restored whether or not it is named here (4.3) |
| `PORT` | Optional (D-128). When set, the health port of 4.3 is opened on it. Render sets it by itself; never set on the VPS |
| `STATE_STORE` | `disk` (default) or `api` (D-128). `api` mirrors the login keys to the central database (4.3); used on Render |
| `GATEWAY_STATE_KEY` | Required with `STATE_STORE=api`: 32 random bytes in base64, the encryption key of the mirrored login keys. Only in the Render environment; never in the Worker, the repository or a message |
| `CRASH_AFTER_SEND` | Test only. When `1`, the process exits after a successful send and before the ack, to prove the journal prevents a second send. Never set on the VPS or on Render |

Runs as a systemd service under its own user on a VPS (`15`, section 7), or as a free Render web service (`15`, section 7A; D-128). Library: `baileys` version 7.2.2 or later (earlier 7.x versions have a published vulnerability).
