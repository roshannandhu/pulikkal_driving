// The TEST server side of the Android walk: one temporary user for each role, one temporary student with
// a payment, and the clean-up. Nothing here may point at the live server, and no password is printed.
//
// Users are zz-and-<name>@example.invalid; students are named "ZZ And ...". Passwords are random, kept in
// memory and, only when asked, in a JSON file outside the repository (PULIKKAL_ANDROID_CREDS).
import { randomBytes, randomUUID, webcrypto } from 'node:crypto';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { BASE, TEST_BRANCH, assertNoWhatsAppSender, branch, central } from '../desktop/lib.mjs';

export { BASE, TEST_BRANCH, branch, central };
export const CREDS_FILE = process.env.PULIKKAL_ANDROID_CREDS ?? path.join(os.tmpdir(), 'pulikkal-android-creds.json');
if (!/staging/.test(BASE)) throw new Error(`Refusing to run against ${BASE}: the Android walk is for the test server only.`);

export const email = (name) => `zz-and-${name}@example.invalid`;
export const newPassword = () => `Zz-${randomBytes(9).toString('base64url')}`;

async function pbkdf2Hash(password) {
  const salt = webcrypto.getRandomValues(new Uint8Array(16));
  const key = await webcrypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await webcrypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000 }, key, 256));
  const b64 = (u8) => Buffer.from(u8).toString('base64');
  return `pbkdf2$100000$${b64(salt)}$${b64(bits)}`;
}

export async function call(token, method, pathname, { body, write = false, slug = TEST_BRANCH } = {}) {
  const res = await fetch(`${BASE}${pathname}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(slug ? { 'x-branch': slug } : {}),
      ...(write ? { 'idempotency-key': randomUUID() } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  return { status: res.status, json, code: json?.error?.code };
}

/** Password sign-in as the phone app does it; returns the bearer token or null. */
export async function signIn(login, password, slug = 'app') {
  const r = await call(null, 'POST', '/api/auth/password', { slug: null, body: { login, password, login_slug: slug, client: 'android' } });
  return r.json?.token ?? null;
}

const where = `select id from users where email like 'zz-and-%'`;
/** Removes every temporary user, their sessions, reset links and push tokens, then the temporary staff rows. */
export function tidyUsers() {
  const left = { users: null, staff: null, push_tokens: null };
  central(`delete from sessions where user_id in (${where})`);
  central(`delete from password_resets where user_id in (${where})`);
  central(`delete from push_tokens where user_id in (${where})`);
  central(`delete from desktop_handoffs where user_id in (${where})`);
  central(`delete from users where email like 'zz-and-%'`);
  left.users = central(`select count(*) as n from users where email like 'zz-and-%'`)[0]?.n;
  left.push_tokens = central(`select count(*) as n from push_tokens where user_id not in (select id from users)`)[0]?.n;
  // One staff row at a time: a row that a vehicle log or a salary row points at cannot be deleted; it is switched off instead.
  branch(`update staff set user_id = NULL where name like 'ZZ And%'`);
  for (const row of branch(`select id from staff where name like 'ZZ And%'`)) {
    try {
      branch(`delete from staff where id = ${row.id}`);
    } catch {
      branch(`update staff set active = 0 where id = ${row.id}`);
    }
  }
  left.staff = branch(`select count(*) as n from staff where name like 'ZZ And%'`)[0]?.n;
  return left;
}

/** Students named ZZ And ... go through the server's own delete (D-120). Returns how many could not be removed. */
export async function removeTempStudents(token) {
  let stuck = 0;
  for (const s of branch(`select id, code from students where name like 'ZZ And%'`)) {
    const r = await call(token, 'DELETE', `/api/students/${s.id}`, { body: { reason: 'Android walk cleanup', code: s.code } });
    if (r.status !== 204 && r.status !== 404) stuck += 1;
  }
  return stuck;
}

async function mustOk(label, r, okStatuses = [200, 201]) {
  if (!okStatuses.includes(r.status)) throw new Error(`${label} answered ${r.status} ${r.code ?? ''} ${JSON.stringify(r.json?.error?.fields ?? '')}`);
  return r.json;
}

/**
 * Builds the temporary world: one user for each role, one for the forced password sheet, one temporary
 * student with a payment. Returns { users: { name: { email, password, token } }, student, payment, ids }.
 * `extra` adds more users with a starting password (name -> role) that keep must_change_password = 1.
 */
export async function provision({ extra = {} } = {}) {
  tidyUsers();
  const users = {};
  const pw = newPassword();
  const hash = await pbkdf2Hash(pw);
  central(
    `insert into users (email, name, role, branch_id, staff_id, active, created_at, password_hash, password_set_at) values ('${email('admin')}','ZZ And Admin','super_admin',NULL,NULL,1,strftime('%Y-%m-%dT%H:%M:%SZ','now'),'${hash}',strftime('%Y-%m-%dT%H:%M:%SZ','now'))`,
  );
  users.admin = { email: email('admin'), password: pw, role: 'super_admin' };
  const adminToken = await signIn(users.admin.email, pw, 'admin');
  if (!adminToken) throw new Error('the temporary Super Admin could not sign in on the test server');
  users.admin.token = adminToken;

  const branches = (await mustOk('branches', await call(adminToken, 'GET', '/api/admin/branches', { slug: null }))).items;
  const main = branches.find((b) => b.slug === TEST_BRANCH);
  if (!main) throw new Error(`the branch "${TEST_BRANCH}" is not on the test server`);
  assertNoWhatsAppSender();

  const mkStaff = async (name, isInstructor) => {
    const j = await mustOk(`staff ${name}`, await call(adminToken, 'POST', '/api/staff', { body: { name, phone: '9000000020', designation: isInstructor ? 'Instructor' : 'Driver', is_instructor: isInstructor, monthly_salary_paise: 0 } }));
    return j.staff?.id ?? j.id;
  };
  const instructorStaff = await mkStaff('ZZ And Instructor', true);
  const driverStaff = await mkStaff('ZZ And Driver', false);

  const mkUser = async (name, role, staffId) => {
    const password = newPassword();
    const body = { email: email(name), name: `ZZ And ${name}`, role, branch_id: main.id, password, ...(staffId ? { staff_id: staffId } : {}) };
    await mustOk(`user ${name}`, await call(adminToken, 'POST', '/api/admin/users', { slug: null, body }));
    users[name] = { email: email(name), password, role };
  };
  await mkUser('staff', 'staff');
  await mkUser('instructor', 'instructor', instructorStaff);
  await mkUser('vehicle', 'vehicle_incharge', driverStaff);
  await mkUser('force', 'staff');
  for (const [name, role] of Object.entries(extra)) await mkUser(name, role);
  // Only the users meant for the forced password sheet keep their starting password flag.
  const keep = ['force', ...Object.keys(extra)].map((n) => `'${email(n)}'`).join(',');
  central(`update users set must_change_password = 0 where email like 'zz-and-%' and email not in (${keep})`);

  const settings = (await mustOk('settings', await call(adminToken, 'GET', '/api/settings'))).licence_classes ?? [];
  const classes = settings.filter((c) => c.active !== false).map((c) => c.code);
  const today = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  let student = null;
  for (const code of classes) {
    for (const category of ['learning_licence', 'learning', 'licence_only']) {
      const r = await call(adminToken, 'POST', '/api/students', {
        write: true,
        body: { category, name: 'ZZ And Walk', whatsapp: '9000000021', gender: 'male', dob: '2000-01-01', licence_class: code, enrol_date: today, confirm: ['DUPLICATE_PHONE'] },
      });
      if (r.status === 200 || r.status === 201) {
        student = r.json?.student ?? r.json;
        break;
      }
    }
    if (student) break;
  }
  if (!student?.id) throw new Error('could not add the temporary student');
  const paid = await mustOk('payment', await call(adminToken, 'POST', `/api/students/${student.id}/payments`, { write: true, body: { amount_paise: 10000, method: 'upi' } }));
  const payment = paid.payment ?? paid;
  return { users, student, payment, ids: { branch: main.id, instructorStaff, driverStaff } };
}

export function saveCreds(world) {
  writeFileSync(CREDS_FILE, JSON.stringify(world), 'utf8');
}
export function loadCreds() {
  return existsSync(CREDS_FILE) ? JSON.parse(readFileSync(CREDS_FILE, 'utf8')) : null;
}
export function dropCreds() {
  rmSync(CREDS_FILE, { force: true });
}

/** Removes everything the walk made, even when a run stopped half-way: a fresh temporary admin deletes the students. */
export async function cleanup() {
  const pw = newPassword();
  central(`delete from users where email = '${email('clean')}'`);
  central(
    `insert into users (email, name, role, branch_id, staff_id, active, created_at, password_hash, password_set_at) values ('${email('clean')}','ZZ And Clean','super_admin',NULL,NULL,1,strftime('%Y-%m-%dT%H:%M:%SZ','now'),'${await pbkdf2Hash(pw)}',strftime('%Y-%m-%dT%H:%M:%SZ','now'))`,
  );
  const token = await signIn(email('clean'), pw, 'admin');
  const stuck = token ? await removeTempStudents(token) : -1;
  const left = tidyUsers();
  dropCreds();
  return { students_not_removed: stuck, ...left };
}

/** One more temporary user with a starting password (must_change_password = 1), made through the server's add-user endpoint. */
export async function addUser(world, name, role = 'staff') {
  if (central(`select id from users where email = '${email(name)}'`).length > 0) {
    world.users[name] ??= { email: email(name), password: '', role };
    await resetPassword(world, name); // already there from an earlier run: give it a new starting password
    return world.users[name];
  }
  const password = newPassword();
  const body = { email: email(name), name: `ZZ And ${name}`, role, branch_id: world.ids.branch, password };
  const r = await call(world.users.admin.token, 'POST', '/api/admin/users', { slug: null, body });
  if (r.status !== 200 && r.status !== 201) throw new Error(`user ${name} answered ${r.status} ${r.code ?? ''}`);
  world.users[name] = { email: email(name), password, role };
  return world.users[name];
}

/** The owner "resets" a person's password on the web (EP-ADM-06 new_password): a new starting password, sessions revoked. */
export async function resetPassword(world, name) {
  const id = central(`select id from users where email = '${email(name)}'`)[0]?.id;
  const password = newPassword();
  const r = await call(world.users.admin.token, 'PATCH', `/api/admin/users/${id}`, { slug: null, body: { new_password: password } });
  if (r.status !== 200) throw new Error(`reset of ${name} answered ${r.status} ${r.code ?? ''}`);
  world.users[name].password = password;
  return password;
}

/** Adds one more temporary student (name must start with "ZZ And") through the server; returns the student row. */
export async function addStudent(world, name, { category = 'learning_licence', phone = '9000000022', extra = {} } = {}) {
  const t = world.users.admin.token;
  const settings = (await call(t, 'GET', '/api/settings')).json?.licence_classes ?? [];
  const today = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  for (const c of settings.filter((x) => x.active !== false)) {
    const r = await call(t, 'POST', '/api/students', {
      write: true,
      body: { category, name, whatsapp: phone, gender: 'male', dob: '2000-01-01', licence_class: c.code, enrol_date: today, confirm: ['DUPLICATE_PHONE'], ...extra },
    });
    if (r.status === 200 || r.status === 201) return r.json?.student ?? r.json;
  }
  throw new Error(`could not add ${name}`);
}
