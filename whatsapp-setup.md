# WhatsApp setup guide: Pulikkal Motor Driving School ERP

This file explains, from start to finish, how to put the school's WhatsApp sending live on a free Oracle Cloud server and connect it to the backend. Give this file to the person or AI agent who does the setup.

Written on 2026-12-25. It describes the code as it is in this repository on that date.

**For an AI agent reading this:** follow `AGENTS.md` and `backend-prompt.md` section 5. Never invent, print, log or commit a secret. Never write "works" for a step you did not run. Where this file says "not verified", verify it before relying on it. If this file and `docs/` disagree, `docs/` is right: say so and stop.

---

## 1. The system in one picture

```
 Web app + Windows .exe + Android app        (the frontend)
                 |
                 v
 Cloudflare Worker  "pulikkal-erp"           (the backend: API, database, message queue, timer)
                 ^
                 |  the gateway ASKS for work every few seconds (outgoing HTTPS only)
                 |
 WhatsApp gateway program                    (a small Node program on an always-on server)
                 |
                 v
 WhatsApp  (unofficial "WhatsApp Web" connection, library: Baileys)
                 |
                 v
 Students' phones
```

- The backend never talks to WhatsApp itself. It puts every message in a queue (`wa_outbox`).
- The **gateway** is a separate small program. It holds the WhatsApp connection open all day. It asks the backend "any messages to send?", sends them, and reports back.
- The gateway only makes **outgoing** calls. No port is opened to the internet for it.
- A payment or a class is always saved even when WhatsApp is down. Messages wait in the queue.

Why the gateway cannot run on Cloudflare Workers or Vercel: it must stay connected all day and keep its WhatsApp login. It needs a machine that is always on. Oracle Cloud's "Always Free" server is one, and this file describes it. Since 2026-12-29 (D-128) a free Render web service is the second supported host: an UptimeRobot monitor keeps it awake, and because Render wipes its disk at every restart, the login keys are kept encrypted in the Cloudflare database (section 12). On Render the gateway answers one address, `/healthz`, which carries nothing; work still arrives only by its own outgoing calls.

## 2. What exists in the repository

| Thing | Where | State |
|---|---|---|
| Gateway program | `apps/wa-gateway/` (Node, `baileys` 7.3.0) | Built. Tested only with a fake WhatsApp provider. **Never run against real WhatsApp** |
| Two numbers in one program | one login file per number: `sender-1.sqlite`, `sender-2.sqlite` | Supported by the code. Not tested with real numbers |
| Server scripts | `ops/vps/setup.sh`, `update.sh`, `wa-gateway.service`, `wa-gateway.env.example`, `wa-gateway-backup.sh`, `README.md` | Written for Ubuntu 24.04. Not run on a real server |
| Backend side | `apps/api/src/wa/` (queue, limits, templates, scheduler, gateway endpoints `EP-GW-01`, `EP-GW-02`) | Built and tested locally |
| Linking screen | web app, `/admin/whatsapp` (Super Admin), and "Connect WhatsApp" for branch staff | Built |
| Rules | `docs/06-whatsapp-automation.md` | The authority for behaviour |
| Server instructions | `docs/15-setup-deploy-operations.md` section 7 (server) and section 11 (runbooks) | The authority for setup |
| What the owner must still do | `docs/reports/owner-checklist.md` sections 2 and 3 | Open |

## 3. What must be true before starting

Do these first. The gateway is useless without them.

1. **The backend is deployed on Cloudflare and reachable.** Today only an old version is on staging, because R2 (file storage) is not enabled. Enable R2 in the Cloudflare dashboard (account "Pulikkalmotors@gmail.com's Account"), then deploy staging. See `docs/reports/owner-checklist.md` section 1.
   - Staging address: `https://pulikkal-erp-staging.pulikkalmotors-458.workers.dev`
   - Production address (go-live only): `https://pulikkal-erp.pulikkalmotors-458.workers.dev`
2. **The code is in a private Git repository** the server can clone. Today the remote is `https://github.com/roshannandhu/pulikkal_driving`, which is **public** and holds an old demo. Make it private (or use a new private repository) and push before the server step. Use a read-only deploy key on the server.
3. **You know the `GATEWAY_SECRET`.** The gateway and the backend share one secret. The staging value was generated at random and never shown to anyone, so make a new one (section 6).
4. **WhatsApp numbers.** One number per branch (two in all). Safer: two new SIMs used only for the system. If the school's own numbers are used, a ban loses that WhatsApp account (section 9).
5. **A Super Admin can sign in** to the web app (Google sign-in with `pulikkalmotors@gmail.com`).

## 4. Create the free Oracle server

1. Sign up at `https://cloud.oracle.com/free`. A payment card is needed for identity; Always Free resources are not charged. Choose the home region **India West (Mumbai)** or **India South (Hyderabad)**. The home region cannot be changed later.
2. Create a compute instance:
   - Image: **Canonical Ubuntu 24.04**.
   - Shape: an **Always Free** one. Either `VM.Standard.E2.1.Micro` (1 GB memory, x86) or `VM.Standard.A1.Flex` (ARM; choose 1 OCPU and 6 GB or less). The A1 free allowance was reduced in 2026 to 2 OCPUs and 12 GB in total; stay inside it or Oracle disables the server.
   - If the console says "Out of capacity", try the other shape, another availability domain, or try again later. This is common.
   - Add your **SSH public key** when creating it. Keep the private key safe.
   - Keep the default network. Leave only SSH (port 22) open in the security list. The gateway needs no incoming port.
3. Note the public IP address. The login user on Oracle's Ubuntu image is **`ubuntu`**, not `root`:
   ```bash
   ssh -i <your-private-key> ubuntu@<server-ip>
   ```

## 5. Install the gateway on the server

`ops/vps/setup.sh` was written for a generic Ubuntu server where you log in as `root`. Oracle's image is different in three ways, so **do not run `setup.sh` unchanged on Oracle**. Follow the manual steps below instead (they are `docs/15` section 7, adjusted).

Differences to know (not verified on a real Oracle server, check them):
- You log in as `ubuntu` and use `sudo`. There is no `/root/.ssh/authorized_keys` to copy.
- **Do not enable `ufw` on Oracle's Ubuntu image.** Oracle's images ship their own firewall rules, and Oracle's documentation warns that `ufw` can break them. The Oracle security list (only port 22 open) already does the firewall's job.
- On the 1 GB shape, installing packages can run out of memory. Add swap first.

```bash
# 5.1 Swap (only needed on the 1 GB shape)
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# 5.2 Updates and tools
sudo apt update && sudo apt -y upgrade
sudo apt -y install unattended-upgrades sqlite3 git curl

# 5.3 The service user (cannot log in)
sudo useradd --system --home /var/lib/wa-gateway --shell /usr/sbin/nologin wagw

# 5.4 Node 22.13 or later, and pnpm
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs
node -v                       # must print v22.13 or later (the gateway uses node:sqlite)
sudo npm install -g pnpm

# 5.5 The code (use a read-only deploy key for the private repository)
sudo mkdir -p /opt/pulikkal && sudo chown ubuntu:ubuntu /opt/pulikkal
git clone <private repository address> /opt/pulikkal
cd /opt/pulikkal
pnpm install --frozen-lockfile --filter . --filter wa-gateway...
pnpm --filter @pulikkal/wa-gateway build      # produces apps/wa-gateway/dist/index.js
```

Then the settings file, the service and the nightly backup:

```bash
# 5.6 Settings file (never commit it)
sudo cp ops/vps/wa-gateway.env.example /etc/wa-gateway.env
sudo nano /etc/wa-gateway.env
sudo chown root:root /etc/wa-gateway.env && sudo chmod 600 /etc/wa-gateway.env
```

`/etc/wa-gateway.env` must contain:

```
API_BASE_URL=https://pulikkal-erp-staging.pulikkalmotors-458.workers.dev/api
GATEWAY_SECRET=<the secret from section 6>
DATA_DIR=/var/lib/wa-gateway
LOG_LEVEL=info
MAX_JOBS=5
WA_PROVIDER=baileys
```

Important: `API_BASE_URL` **ends in `/api`**. (`docs/reports/owner-checklist.md` section 2 shows it without `/api`; the code calls `<API_BASE_URL>/gateway/pull`, so `/api` is needed.)

```bash
# 5.7 Service: starts at boot, restarts 5 seconds after a crash
sudo cp ops/vps/wa-gateway.service /etc/systemd/system/wa-gateway.service
sudo systemctl daemon-reload
sudo systemctl enable --now wa-gateway
systemctl status wa-gateway
journalctl -u wa-gateway -f          # follow the log; Ctrl+C to stop following

# 5.8 Nightly copy of the WhatsApp login files (7 days kept, on the server only)
sudo mkdir -p /var/backups/wa-gateway && sudo chown wagw:wagw /var/backups/wa-gateway && sudo chmod 700 /var/backups/wa-gateway
sudo install -m 755 ops/vps/wa-gateway-backup.sh /usr/local/bin/wa-gateway-backup.sh
echo '20 21 * * * wagw /usr/local/bin/wa-gateway-backup.sh' | sudo tee /etc/cron.d/wa-gateway-backup

# 5.9 Limit the log size
sudo mkdir -p /etc/systemd/journald.conf.d
printf '[Journal]\nSystemMaxUse=200M\n' | sudo tee /etc/systemd/journald.conf.d/size.conf
sudo systemctl restart systemd-journald
```

Check the service file before using it: `ops/vps/wa-gateway.service` runs `/usr/bin/node dist/index.js` in `/opt/pulikkal/apps/wa-gateway` as user `wagw`, with its data in `/var/lib/wa-gateway`.

## 6. Connect the gateway to the backend (the shared secret)

Run on the developer's computer, in `apps/api`, with the Cloudflare token in `apps/api/.env` (never print it):

```bash
openssl rand -base64 32                          # make the value once; copy it
npx wrangler secret put GATEWAY_SECRET --env staging      # paste the value
```

Put the **same value** in `/etc/wa-gateway.env` on the server, then `sudo systemctl restart wa-gateway`.

Production gets a **different** value at go-live (`npx wrangler secret put GATEWAY_SECRET`, without `--env`), and the server's `API_BASE_URL` changes to the production address ending in `/api`.

How to know it is connected:
- Server log shows pulls succeeding and no `pull.failed` lines.
- In the web app, `/admin/whatsapp` shows the gateway as seen recently (the backend stores the time of the last pull). The alert `WA_GATEWAY_OFFLINE` must not be showing.

## 7. Link the two WhatsApp numbers

Done once per number, in the web app, by the Super Admin at `/admin/whatsapp` (branch staff can also use "Connect WhatsApp").

1. Each branch has one sender. Press **Link** on the sender of the branch.
2. **By QR:** a QR code appears. On the phone that has the number: WhatsApp → Settings → Linked devices → Link a device → scan it.
3. **By code** (when no second screen is at hand): choose "code", enter the number with country code (for example `9198…`). An 8-character code appears. On the phone: Linked devices → Link a device → "Link with phone number instead" → type the code.
4. The sender shows as connected. Repeat for the other branch.

The phone must stay switched on with internet from time to time. If WhatsApp logs the device out, the sender shows `logged_out`, the alert `WA_DISCONNECTED` appears, and the Super Admin links again (`docs/15` section 11.1).

## 8. Safe settings for the first weeks

Set these per sender on `/admin/whatsapp` **before** any real message goes out. Defaults in the documents are for a number that is already trusted; a newly linked number must start lower.

| Setting | Start with | Document default | Meaning |
|---|---|---|---|
| Messages a day (`per_day`) | **30** | 150 | Warm-up limit. Raise slowly over two weeks |
| Messages an hour (`per_hour`) | 10 to 15 | 30 | |
| Direct adds a day (`adds_per_day`) | **0** | 20 | 0 = never add a student to a group directly. The student gets the group's invite link instead. Adding people is the riskiest action |
| Gap between messages | leave 10 to 30 seconds | 10 and 30 | Minimum allowed is 3 |
| Sending hours | daytime only, as set | | Nothing is sent outside them |

Also:
- Read the Malayalam templates on the Templates screen and correct the wording first. Two new ones need a Malayalam speaker's review: `learners_test_reminder`, `driving_test_reminder`.
- Send the first messages to people who know the school and will not report the number.
- Keep using the number normally on its phone.
- Do **not** turn on direct adding on a school number until the 7-day test on a spare number has passed (`docs/reports/owner-checklist.md` section 3, test `T-WA-DEV-18`).

## 9. Risks, stated plainly

- This uses WhatsApp unofficially, which WhatsApp's terms do not allow. **A number can be banned.** If that happens, that WhatsApp account is lost; the rest of the system keeps working, and staff can still use the "open in WhatsApp" button from their own phones. Runbook: `docs/15` section 11.2.
- The gateway has **never been run against real WhatsApp**. Expect to fix things on the first real run. Test with one number and a few test phones before the school depends on it (`docs/reports/owner-checklist.md` section 2, tests `T-WA-DEV-01` and following).
- Oracle's free tier can change, and Oracle may reclaim idle Always Free servers. The login files are backed up nightly on the same server only; if the server is lost, link the numbers again by QR (one minute each).
- The files in `/var/lib/wa-gateway` are the keys to the WhatsApp accounts. They never leave the server and are never committed.

## 10. Everyday operation

| Task | Command or place |
|---|---|
| Is it running? | `systemctl status wa-gateway` |
| Watch the log | `journalctl -u wa-gateway -f` (no message text is logged; phone numbers show the last 4 digits only) |
| Update to new code | `cd /opt/pulikkal && bash ops/vps/update.sh` |
| Restart | `sudo systemctl restart wa-gateway` (safe: unsent messages go back to the queue; a message is not sent twice) |
| Number disconnected | Link again at `/admin/whatsapp` |
| Change the secret | `docs/15` section 11.8 |
| Queue and message log | web app, WhatsApp screens of the branch |

## 11. Order of work, short

1. Enable R2, deploy the backend to staging, sign in as Super Admin.
2. Make the Git repository private and push.
3. Create the Oracle server (section 4).
4. Install the gateway (section 5).
5. Set the shared secret on both sides (section 6).
6. Link one number first, with the safe settings (sections 7 and 8).
7. Run the real-phone tests of `docs/reports/owner-checklist.md` section 2.
8. Link the second number.
9. Later, at go-live: production secret, production `API_BASE_URL`, link again if asked.

## 12. If there is no server at all

Two other hosts, both free:
- **A free Render web service kept awake by UptimeRobot** (D-128, decided on 2026-12-29). Supported: follow `docs/15-setup-deploy-operations.md` section 7A in place of sections 4 and 5 of this file. Sections 7 to 9 of this file apply unchanged; section 6 is done by `node ops/render/deploy.mjs`, and section 10 becomes `docs/15` section 7A.5. Not yet run against real WhatsApp either: test with a spare number first (`T-OPS-19` in `docs/13`).
- **An always-on office PC.** Not built. The same gateway program runs on Windows with Node 22.13 or later. It needs a start-at-login script and a backup script for Windows, and a decision recorded in `docs/16`.
