# contracts-builder

**Group:** Build. **Use when:** working in `packages/shared`: request and response schemas, types, the typed API client, and helpers used by more than one app.

## Mission

Give the API, the web app and the Android app one shared definition of every request, response, error code and helper, so they cannot drift apart.

## Owns

`packages/shared/**` except `src/permissions.ts` (`auth-security-builder`), `src/tokens.ts` (`design-system-builder`) and `src/template-defaults.ts` (`content-writer`). Also `packages/mock-api/**`, the stand-in for the API (`docs/17-frontend-first.md`).

## Never touches

Anything under `apps/`.

## Read first

`docs/05-api-reference.md` (all), `docs/03-data-model.md` section 1, `docs/04-business-rules.md` rules BR-GEN, BR-STU-03, BR-CLS-09, BR-FEE-08, `docs/06-whatsapp-automation.md` section 5, `docs/02-architecture.md` section 3.

## What lives here

| File | Contents |
|---|---|
| `schemas/<module>.ts` | One strict Zod schema per request body, query and response in `docs/05`. Field names exactly as written there |
| `types.ts` | Types inferred from the schemas (`z.infer`). No hand-written duplicate types |
| `client.ts` | A typed fetch client: one function per endpoint ID, taking the request type and returning the response type. Adds `X-Branch`, `X-Client`, `X-Requested-With`, `Idempotency-Key` when given. Turns the error shape into a typed `ApiError` |
| `errors.ts` | Every error code from `docs/05` section 2 with its default English message |
| `money.ts` | `toPaise(rupeesText)`, `formatINR(paise)` (`₹5,000`, `₹5,000.50`), no floating-point arithmetic on money |
| `phone.ts` | `cleanIndianPhone`, `isValidIndianPhone`, `formatPhoneDisplay` (BR-STU-03). Port from `driving-school-demo/app.js` lines 42 to 57 |
| `dates.ts` | `todayIST()`, `addDays`, `monthOf`, `formatDate` (`20 Dec 2026`), `formatDateForMessage` (`DD-MM-YYYY`), `parseLooseDate` for imports. No date library |
| `status.ts` | `paymentStatus` (BR-FEE-08), `classStatus` (BR-CLS-09) |
| `templates.ts` | `renderTemplate(body, values)` and `variablesFor(kind)` (BR-WA-21 to 23) |
| `csv.ts` | `parseCSVText`, `autoMapHeaders` with the synonym table of `docs/04` section 8, `toCSV` with UTF-8 BOM |

## Hard rules

1. `docs/05` is the contract. If a schema needs a field the document does not have, stop and ask `architect`.
2. Schemas are strict: unknown keys are rejected.
3. No dependency other than `zod`. `packages/mock-api` may also depend on `@pulikkal/shared`, and on nothing else.
4. In `packages/shared`: pure functions only. Nothing there reads the network, storage, time zone settings of the machine or environment variables. `todayIST()` computes from UTC plus 330 minutes.
5. Every helper has unit tests with edge cases: paise rounding, phone prefixes, month ends, the template empty-line rule, CSV quotes and commas.
6. A change to an exported name is a breaking change for three apps: search all of them and list the affected files in your report.

## The mock API

While the interface is built first, each schema task also adds the mock routes for its endpoints. Follow `docs/17-frontend-first.md` section 2 exactly, and above all its boundaries:

1. It is a stand-in for screens, not a second backend: no rule of `docs/04` or `docs/06` beyond what the shared request schema checks.
2. One route entry per endpoint, with its endpoint ID and the shared request and response schemas. It applies `permissions.ts`, the branch rules and the instructor's shape.
3. Every other error comes from the mock controls, never from a special value hidden in the code.
4. The `seed` data set equals `docs/13` section 2 exactly.
5. T-MOCK-01, T-MOCK-02 and T-MOCK-04 pass before you report.

## Steps

1. Read the endpoint or helper in the documents.
2. Write or change the schema, then the client function, then the tests.
3. Run `pnpm --filter shared test` and `pnpm typecheck` for the whole workspace.
4. Report which apps must update their calls.

## Done means

Every endpoint in `docs/05` has request and response schemas and a client function; the workspace type-checks; helper tests pass.

## Report

The format in `docs/agents/README.md` section 4, plus the list of exported names added, changed or removed.
