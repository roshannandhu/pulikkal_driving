```text
Stage:            F24
Result:           done on the mock API and in the web app. Excel downloads are web only (D-111); nothing was opened in real Excel
Tasks:            F24-S01 to F24-S05 (docs/reports/frontend-steps.md). P6-T25 and P6-T26 are marked [m]. The backend task P6-T24 (the four new report kinds in apps/api) is written into docs/14 and is not built
Built:            A real .xlsx file for a month or a whole calendar year on the Money tabs (Expenses, Petrol, Other income, Vehicle log, and the Driver expense card), Staff and Staff detail (salary), Paperwork, and every Report. Four new report kinds: other-income, vehicle-log, driver-expense, paperwork
Commands:         see "Checks run" below
Seen in browser:  T-E2E-25 at 360, 768 and 1280 px; the whole browser suite
Checker findings: no checker agent in this stage
Decisions:        D-111 (Excel downloads, the library write-excel-file)
Not verified:     see "Not verified" below
Needs from owner: see "For the owner" below
Look at:          pnpm dev:mock, Money page, "Download Excel"
```

# Stage F24 · Excel downloads on every money page

## What the owner asked for, and what was built

| Asked on 2026-12-23 | Built |
|---|---|
| An Excel converter on each expense, total expense and driver expense; whatever exists can be saved in Excel by month and year | A "Download Excel" button with a choice of "Month" or "Whole year" on each page listed above. The file has a heading line (school, branch, report, period), a header row, the rows, and a total row. Amounts are numbers in rupees, dates are real dates, columns have widths. "Total expense" is the total row of the Expenses file; "Driver expense" is the vehicle log by driver and by vehicle. The existing CSV download is unchanged |

## What changed

| Area | Change |
|---|---|
| Documents | D-111; CMP-ExportExcel; the file layout and the page-to-report map in docs/09; T-REP-01..07, T-XLS-01..09, T-E2E-25, V-24; tasks P6-T24 to P6-T26 |
| Shared and mock | Four report kinds (15 in all), columns and total rows as docs/05 §15; totals equal the vehicle log's and the job list's own totals |
| Web | `write-excel-file` 4.1.10 (the one new dependency, approved in D-111), loaded only when someone presses Download, as its own chunk (62 kB, 15 kB gzip); one table of cells feeds both CSV and Excel; the control and the buttons |

## Checks run

| Check | Result |
|---|---|
| `pnpm typecheck`, `pnpm lint` | pass |
| `pnpm test` | 145 files, 908 tests, all pass (includes the Excel writer tests read back with `read-excel-file`, with dates checked in three time zones) |
| `pnpm --filter @pulikkal/web build` | pass. First-load JavaScript as `ops/check-web-build.mjs` measures it: 234.6 KB gzip against the 250 KB limit; the library is in no first-load file |
| `pnpm e2e:mock --workers=2` (whole suite) | 619 passed, 3 skipped, 1 failed: SCR-ERROR offline at 360 px (a touch-target check on a screen this stage did not touch); it passes alone at all five widths, so a load flake |

## Not verified

- No `.xlsx` file was opened in Excel or another viewer. Bold, borders, number formats, widths and frozen rows are checked on the data handed to the library, not read back from the written file.
- The Android app has no export (docs/10).
- The real API builds none of the four new kinds yet (P6-T24).

## For the owner

1. Please open one file in Excel and check the heading, the widths, that amounts are numbers, and the total row (step 31 of the owner script in docs/13).
2. The "Whole year" choice offers this year and the four before it; the documents say "from the first year with data", which no endpoint tells. Say if you want another rule.
3. For the current year the file runs to 31 December, so monthly reports (salary, income statement) show empty future months.
4. The Petrol tab downloads the existing per-vehicle `petrol` report, not the list of single bills. Say if you want the bills.
5. The paperwork file ignores the page's status and kind filters; a cancelled job shows Agreed 0 and Balance 0.
6. In mock mode the file heading reads "Pulikkal Motor Driving School — Pulikkal Motor Driving School — …" because the sample branch has the school's name. A real branch name will read normally.
