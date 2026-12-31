# Pulikkal Motor Driving School ERP — overview

One page. The full specification is in [`docs/`](docs/00-index.md); if this page and a document differ, the document is right.

## What is being built

Web software, a Windows `.exe` and a native Android app on one backend, for a driving school with two branches.

- **Two branches, separate databases.** Staff of one branch can never see the other. The Super Admin (owner) sees both.
- **Four roles.** Super Admin; Branch Staff (everything in their branch, including money); Instructor (every current student of their branch: class counting, extra classes at the set fee, recording the fees they take in cash or by UPI, and adding students who wait for the office's approval; D-073, D-136); Vehicle In-charge (the vehicle log and nothing else; D-109).
- **Students** of three types: Learning + Licence, Learning, and Licence Only. Single and bulk add; the date of birth is taken at joining, and the application number before the tests. Students who learn get 25 classes of 4 hours, counted with +1 and −1 and a full history. Students whose licence is issued move to Past students.
- **Fees** with part payments, receipts, cancellation with a reason, refunds, and a balance that must be cleared before the driving test.
- **WhatsApp automation** from a linked number: welcome with the MVD LEADS app link, payment confirmation, cancellation and refund notices, balance reminders before the test date (automatic, manual, bulk), a reminder the day before the learner's test and the driving test, group invites after the learner's test, Road Safety Class messages in the WhatsApp groups (D-143), announcements. Messages are in Malayalam. Safety limits protect the number.
- **Groups.** Staff type a start and end date. For the Boys group and for the Girls group the software creates the WhatsApp group, or staff paste the link of an existing one. When a student is marked as having passed the learner's test, the person marking sees the group, and the school's number adds the student to it, within a daily limit. When WhatsApp does not allow the add, the student gets the link. At the limit, office staff add the student and are told by an alert.
- **Road Safety Class** (mandatory, not an exam) with messages in its WhatsApp groups and attendance.
- **Money.** Expenses, petrol, other income, staff salary with advances and bonuses, monthly income, expenses and net per branch and combined.
- **Vehicle log.** The Vehicle In-charge enters, for each vehicle and day, the start and end km, the fuel bought and other expenses. It counts in expenses at once, and staff see it by vehicle and by driver.
- **Paperwork jobs.** A register of the vehicle paperwork done for customers (ownership change, RC work and the like): agreed fee, part payments, balance and status. The money counts in other income.

## How it is built

| Part | Choice |
|---|---|
| Backend | Cloudflare Worker (Hono), three D1 databases (central + one per branch), R2 files |
| Web | React 19, Vite, Tailwind 4, shadcn/ui; red, black and white; light theme; `motion` for animation |
| Windows | Tauri window onto the live web app, always the latest version |
| Android | Expo (React Native) |
| WhatsApp | `baileys` gateway on a small VPS, pulling its work from the API |
| Sign-in | Google sign-in; the Super Admin lists who may enter |

## Where to read

| Topic | File |
|---|---|
| Start here | [`docs/00-index.md`](docs/00-index.md) |
| Requirements | [`docs/01-product-requirements.md`](docs/01-product-requirements.md) |
| Architecture | [`docs/02-architecture.md`](docs/02-architecture.md) |
| Database | [`docs/03-data-model.md`](docs/03-data-model.md) |
| Rules | [`docs/04-business-rules.md`](docs/04-business-rules.md) |
| API | [`docs/05-api-reference.md`](docs/05-api-reference.md) |
| WhatsApp | [`docs/06-whatsapp-automation.md`](docs/06-whatsapp-automation.md) |
| Design system and buttons | [`docs/07-design-system.md`](docs/07-design-system.md) |
| Animation and React Bits | [`docs/08-motion-and-react-bits.md`](docs/08-motion-and-react-bits.md) |
| Web screens | [`docs/09-web-app-screens.md`](docs/09-web-app-screens.md) |
| Android app | [`docs/10-mobile-app.md`](docs/10-mobile-app.md) |
| Windows app | [`docs/11-desktop-app.md`](docs/11-desktop-app.md) |
| Security | [`docs/12-security-and-permissions.md`](docs/12-security-and-permissions.md) |
| Testing | [`docs/13-testing-and-qa.md`](docs/13-testing-and-qa.md) |
| Build plan (tasks) | [`docs/14-build-plan.md`](docs/14-build-plan.md) |
| Setup and operations | [`docs/15-setup-deploy-operations.md`](docs/15-setup-deploy-operations.md) |
| Decisions | [`docs/16-decisions-log.md`](docs/16-decisions-log.md) |
| Frontend-first track and mock API | [`docs/17-frontend-first.md`](docs/17-frontend-first.md) |
| Stage prompts for Antigravity, frontend | [`frontend-prompt.md`](frontend-prompt.md) |
| Stage prompts for Antigravity, backend | [`backend-prompt.md`](backend-prompt.md) |
| Agents | [`docs/agents/README.md`](docs/agents/README.md), [`AGENTS.md`](AGENTS.md) |

## Build phases

The interface is built first, on sample data: the web app at every screen size, then the Android app (stages F01 to F24; the prompts of F01 to F19 are in [`frontend-prompt.md`](frontend-prompt.md), and F20 onwards are listed in [`docs/reports/frontend-steps.md`](docs/reports/frontend-steps.md)). The phases below then build the backend and connect each screen to it (11 stages, [`backend-prompt.md`](backend-prompt.md)).

| Phase | Result |
|---|---|
| 0 | Repository, tooling, shared package |
| 1 | Sign-in, three databases, branch separation, Super Admin screens, design system |
| 2 | Students, bulk import, settings |
| 3 | Classes, payments, receipts, dues |
| 4 | WhatsApp gateway, templates, limits, welcome and payment messages |
| 5 | Groups, Road Safety Class, reminders, announcements |
| 6 | Money, staff and salary, dashboards, reports |
| 7 | Android app |
| 8 | Windows installer, full responsive check, backups, data import, go-live |

Tasks, owners and acceptance checks: [`docs/14-build-plan.md`](docs/14-build-plan.md).

## Needed from the owner

1. A Cloudflare account and a Google Cloud project (both free), before Phase 1.
2. The second branch's name, and default fees for each licence class. The branch's vehicles, and the kinds of paperwork with their fees.
3. Staff Gmail addresses, the Vehicle In-charge's included.
4. Before Phase 4: a small VPS (about ₹400 to ₹600 a month) and the WhatsApp number or numbers to link.
5. Before go-live: the existing student list, and a read-through of the Malayalam message drafts in `docs/06-whatsapp-automation.md` section 6.

## Things to know

- WhatsApp automation here is unofficial. A number can be logged out or banned; the limits lower the risk and cannot remove it.
- All apps need an internet connection.
- The web app and the Android app are built and run on sample data. The backend is not built yet, so nothing is saved for real and no WhatsApp message is sent. The old demo (`driving-school-demo/`) is reference only.
- Adding students to WhatsApp groups directly carries more risk for a number than sending links. It is tried on a spare number first, and the owner can switch it off for any number.
