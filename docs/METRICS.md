# Metric definitions

Every metric shown in RAAHI TAILS has exactly one definition here, implemented in `src/domain/` and unit-tested.
Metrics are added milestone by milestone; a metric without an entry below is not yet implemented.

Conventions: money is INR, `Decimal`, rounded half-up to paise at the point of presentation or posting.
Dates are calendar days in Asia/Kolkata. "Projected" values are assumptions, never actuals.

## Implemented

| Metric | Formula | Code |
|---|---|---|
| GST on a line (exclusive) | `tax = round2(taxable × rate / 100)` | `domain/tax/gst.ts` |
| GST on a line (inclusive) | `taxable = round2(gross / (1 + rate/100))`; `tax = gross − taxable` | `domain/tax/gst.ts` |
| CGST / SGST split | `cgst = round2(tax / 2)`; `sgst = tax − cgst` (so the parts always sum to the tax) | `domain/tax/gst.ts` |
| Net GST position | `net = output tax − (eligible input tax + opening credit)`; payable if > 0, else carried-forward credit | `domain/tax/gst.ts` |

## Planned (documented here when built)
Occupancy, ADR, RevPAR, TRevPAR, café AOV, food-cost %, menu-engineering quadrants, EBITDA / PAT / cash-flow, cash runway, theoretical vs actual consumption.

## Milestone 2 metrics

All amounts are INR, `Decimal`, rounded half-up to the paisa. Everything here is derived from user-entered plans and records; none of it is audited.

| Metric | Formula |
|---|---|
| Total planned investment | Σ budget lines |
| Actual money spent | Σ gross cash paid (taxable + GST) on non-voided setup expenses |
| Remaining budget | planned − actual (negative = over budget) |
| Category variance | planned − actual; % = variance ÷ planned (undefined if unbudgeted) |
| Capital committed | Σ committed amounts of non-archived funding sources |
| Capital received | Σ non-voided receipts |
| Available capital | committed − spent |
| Unallocated cash | received − spent (equals the bank/cash/UPI ledger balance) |
| Funding gap | planned − committed (positive = shortfall) |
| Depreciation | straight line: (cost − salvage) ÷ useful life months, from the in-service date; computed from the total base so rounding never drifts |
| Net book value | cost − accumulated depreciation |
| Loan EMI | standard reducing-balance EMI; principal is a liability, interest a finance cost |
| Scouting score | Σ(score × weight) ÷ Σ weights of scored criteria, 0–10; coverage shows how many criteria are scored |
| Total rent over term | rent with compounding escalation at each step through the end of the expiry day |
| Reminder offsets | expiry 90/60/30/7/1 d; inspection 30/7/1; lease expiry 90/60/30; notice 30/7; escalation 30; lock-in end 30; rent 3; recurring tasks 7/1 |

## Milestone 3: forecast and scenarios

An **estimate** engine (`src/domain/forecast`). Pure and deterministic; the simulator runs the same code in the browser. Amounts exclude GST. Not modelled: GST payable/refunds, income tax, working capital, and day-to-day timing of receipts and payments (everything is monthly and settled in the month).

| Line | Formula |
|---|---|
| Ramp factor | `rampStart% + (1 − rampStart%) × k / rampMonths` for month index k < rampMonths, otherwise 1 |
| Occupancy | `min(100, steadyOccupancy × ramp × seasonality[month])` |
| Occupied nights | `rooms × days in that calendar month × occupancy` |
| ADR | `adr × (1 + growth%)^(whole years elapsed)`; café spend per night rises with the same step |
| Room revenue | occupied nights × ADR |
| Café revenue | nights × spend per night + walk-ins × ramp |
| OTA commission | room revenue × OTA share × commission rate |
| Café COGS | café revenue × COGS % |
| Gross profit | revenue − OTA commission − café COGS − per-night costs − maintenance |
| Rent | rent × (1 + escalation%)^(whole escalation steps); zero in rent-free months |
| EBITDA | gross profit − rent − staff − utilities − marketing − other fixed |
| Net profit (pre-tax) | EBITDA − depreciation − loan interest |
| Net cash flow | EBITDA − loan interest − **loan principal** − owner draws − one-off outflows |
| Closing cash | opening cash + net cash flow |

Loan: interest-only before the first EMI month, then the standard amortisation schedule. Principal is a liability repayment, never an expense. Depreciation is non-cash.

Every money line is rounded to paise once; totals are sums of rounded lines.

| Metric | Definition |
|---|---|
| Profit break-even | first month from which net profit is ≥ 0 in **every** later month (a profitable peak season that later dips does not count) |
| First profitable month | first month with net profit ≥ 0 |
| Cash break-even | as profit break-even, using net cash flow |
| Payback | first month cumulative (EBITDA − one-offs) ≥ initial investment; ignores financing |
| Lowest cash / month | minimum closing cash over the horizon |
| Cash-out month | first month closing cash < 0 |
| Extra capital for reserve | `max(0, reserve − lowest cash)` |

**Scenarios** store a full copy of their assumptions, so later changes elsewhere never alter them. Presets are relative adjustments to a chosen starting point: conservative = occupancy −25%, ADR −10%, variable/fixed costs +10%, ramp +3 months; optimistic = +15%, +8%, −5%, −2 months. Rent is contractual and not adjusted. Starting values come from the user's own recorded lease, loan, spend and assets where they have permission to see them, otherwise illustrative placeholders, which are not benchmarks for any location.

## Milestone 4: bookings, payments and accounting rules

**Stays are half-open date ranges** `[check-in, check-out)`: the check-out day is not a night, so it is free for the next guest. The database rejects any two *active* stays or maintenance blocks on the same unit that share a night (a PostgreSQL exclusion constraint), so double-booking is impossible even under concurrent requests.

**Pricing:** stay charge = nights × nightly rate; GST is computed once on the stay total (one rounding), using the rate and treatment chosen for that unit on that booking (a snapshot — later rate changes never alter an existing booking). Rates can be entered GST-extra or GST-inclusive; CGST+SGST or IGST by supply type.

**When money becomes revenue** (a deliberate simplification: recognised at check-out, not accrued nightly):

| Event | Ledger entry |
|---|---|
| Advance or payment received before check-out | Dr Cash/Bank/UPI · Cr **Guest advances** (liability, not income) |
| Check-out | Dr Guest advances (up to the invoice) · Dr Guest receivables (any unpaid balance) · Cr Accommodation income (taxable value) · Cr GST output payable |
| Payment after check-out | Dr Cash/Bank/UPI · Cr Guest receivables |
| Refund of unused advance | Dr Guest advances · Cr Cash/Bank/UPI |
| Cancellation / no-show fee | Dr Guest advances · Cr Other income (the fee can't exceed the advance held) |
| Void of a payment | A reversing entry; the original stays |

**Folio:** `balance due = invoice − advance applied − later receipts`; `refundable = advances received − refunds − advance applied`. An advance already applied to an invoice cannot be voided (record a refund instead).

**Early / late departure:** at check-out the stay is re-priced to the nights actually used (a later date extends it only if the unit is free). Check-in is allowed from the arrival date until the planned check-out date.

**Not modelled in this milestone:** GST on cancellation fees; per-night revenue accrual; room-tariff slab rules (the GST rate is chosen per unit/booking, never assumed); stays with different dates per unit in the booking form (the data model supports them); guest ID document uploads (the ID number is stored encrypted).

**Guest ID numbers** are encrypted at rest (AES-256-GCM, key derived from `APP_SECRET`), shown to users with the restricted `guest_identity.view` permission only, and every reveal is audit-logged. The number itself is never written to the audit log.

## Milestone 5: café, inventory, running costs, ledger and GST

**Weighted-average stock cost.** Each stock item keeps quantity and total *value*; unit cost = value ÷ quantity. A purchase adds its cost (excluding GST you claim as credit; if you don't claim it, the tax is part of the cost). Stock leaving (recipe use, wastage, count shortages) is valued at the current unit cost; the last unit takes the remaining value so no rounding residue is left. Because every movement carries its exact rupee value, **the sum of item values always equals the ledger's Inventory account** (the Stock page says so, and an integration test proves it). Stock may go below zero if a sale is rung up before its purchase is entered; that is flagged, never blocked.

**Café sale posting.** Dr cash/bank/UPI (gross) · Cr café income (taxable value) · Cr output GST · Dr cost of food & beverage sold · Cr inventory (ingredients at cost). GST is computed per line from the menu item's rate and "price includes GST" setting; rate, treatment and amounts are snapshotted on the sale. Dishes without a recipe record no ingredient cost, and the sale screen says so.

**Menu costing.** recipe cost = Σ quantity × current unit cost; food cost % = recipe cost ÷ price **before GST**; margin/serving = price before GST − recipe cost.

**Menu engineering (Kasavana–Smith).** Over a chosen period, an item is *popular* if its share of units sold ≥ 70% × (1 ÷ number of items sold) and *profitable* if its margin per serving ≥ the sales-weighted average margin. Star = both, Plowhorse = popular only, Puzzle = profitable only, Dog = neither. Shown only when at least two items sold. Voided sales are excluded.

**Theoretical vs actual usage.** *Used per recipes* = what sold dishes should have consumed. *Actual use* = used per recipes + logged wastage + shortage found by counts (− surplus). *Unexplained loss* = the shortage a count found beyond logged wastage; it only exists after a stock count.

**Running costs.** Posted Dr the category's expense account (taxable, plus tax if credit isn't claimed) · Dr GST input credit · Cr payment account. Categories: rent, utilities, repairs & maintenance, supplies, marketing, other. Corrections are made by voiding (a reversal) and re-entering.

**GST summary.** Built from the source records dated in the period: stays invoiced at check-out and café sales (output); setup costs, running costs and stock purchases (input). Grouped by treatment and rate with CGST/SGST/IGST; input credit claimed vs tax paid but not claimed; net = output − claimed input (− any brought-forward credit entered). Every report is **proved against the ledger's GST accounts** for the same period and shows a warning if they differ (e.g. a correction that moved an entry into another month). It is a working summary, not a return, and not tax advice. Rates and eligibility are your configuration.

**Trial balance.** Debit and credit totals per account to a date; each account's balance shown on its normal side. The page states whether debits equal credits (the database also enforces balance on every entry).

**Manual journals** (owner only) exist for corrections screens can't express. They need a reason, are audit-logged, can be reversed, and cannot touch Inventory, Guest advances or Guest receivables (those are maintained by their own screens).

**CSV exports** (transactions, trial balance, running costs, GST) need both the data's view permission and `export.data`, are audit-logged, and neutralise cells starting with `= + - @` so a spreadsheet never runs user-entered text as a formula.

**Not in this milestone:** supplier credit / payables (every purchase is paid at once), charging a café bill to a room folio, split payments, tips, table/KOT management, purchase-return notes, GST on cancellation fees, GST return filing.

## Milestone 6: staff, maintenance, dashboard and reports

**Occupancy** = sold unit-nights ÷ available unit-nights × 100. *Sold* counts nights of confirmed, checked-in and checked-out bookings inside the window (cancellations and no-shows excluded); the check-out day is not a night. *Available* = active units × days in the window, minus nights a unit is blocked (maintenance/owner use). It uses today's active units for the whole window, so adding a room mid-period slightly understates occupancy for earlier days.

**ADR** (average daily rate) = room revenue before GST ÷ sold nights. **RevPAR** = room revenue before GST ÷ available nights (= ADR × occupancy). Each is shown as "—", never 0 or ∞, when it can't be computed.

**Room revenue in operations reports** is each booking's price before GST spread evenly over its nights, counting only the nights inside the window. The **ledger** recognises the same revenue at check-out, so the Operations report and the Profit & Loss legitimately differ for stays that straddle the period or haven't checked out yet.

**Profit & loss** is built from ledger movements in the period: revenue (income accounts) − cost of sales (food cost, wastage, stock variance) = gross profit; − operating costs (rent, utilities, repairs, supplies, marketing, salaries, other) = operating profit; − pre-opening, finance cost and depreciation = **profit before income tax**. Income tax is not calculated and depreciation appears only if it was posted. It is a management report, not audited accounts.

**Money in and out** per cash/bank/UPI account is its debits and credits in the period plus the closing balance. **Position** shows receivables, guest advances (a liability), stock at cost, refundable deposits, loans and net GST payable from the ledger at the end date.

**Attendance:** days worked = present + 0.5 × half days. Leave is reported separately; whether it is paid is the owner's policy. Salary payments record money actually paid (expense, paid from cash/bank/UPI); PF, ESI and tax deductions are **not** calculated.

**Access:** salary figures need `staff.salary`; the team list for others never contains them (verified server-side). Managers see operations and staff but not profit, cash or salaries. Staff see only their own tasks and assigned repairs.

**Safety checklists** are practical prompts, not legal requirements or a safety certificate; incident records are internal notes, not insurance claims or reports to any authority.

**Dashboard:** each card is computed only if the viewer holds the permission for it (cash/profit need `finance.sensitive` + `reports.financial`; stock, repairs and attendance need their module permissions).

**Not in this milestone:** payroll statutory calculations, shift rosters, multi-property roll-ups, scheduled/e-mailed reports, PDF export (CSV only).
