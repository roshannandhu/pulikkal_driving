// Makes or removes the temporary users and student of the Android walk on the TEST server.
//
//   node e2e/android/world.mjs up      one user for each role, "force" (starting password) and a student; writes the creds file
//   node e2e/android/world.mjs down    removes all of it (students through the server's own delete, D-120)
//   node e2e/android/world.mjs status  counts what is left
import { central, branch, cleanup, provision, saveCreds } from './server.mjs';

const cmd = process.argv[2];
if (cmd === 'up') {
  const world = await provision();
  saveCreds(world);
  console.log(`users: ${Object.keys(world.users).join(', ')}; student ${world.student.code}; payment ${world.payment.id}`);
} else if (cmd === 'down') {
  console.log('cleanup:', await cleanup());
} else if (cmd === 'status') {
  console.log('users:', central(`select email, role, must_change_password from users where email like 'zz-and-%'`).map((u) => `${u.email}:${u.must_change_password}`).join(' ') || 'none');
  console.log('staff:', branch(`select count(*) as n from staff where name like 'ZZ And%'`)[0].n, 'students:', branch(`select count(*) as n from students where name like 'ZZ And%'`)[0].n);
  console.log('push tokens of temporary users:', central(`select count(*) as n from push_tokens where user_id in (select id from users where email like 'zz-and-%')`)[0].n);
} else {
  console.log('usage: node e2e/android/world.mjs up|down|status');
  process.exitCode = 2;
}
