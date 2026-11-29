# Feature notes & roadmap history

> Moved out of the root `CLAUDE.md` (what's done / what's not). Section names it mentions —
> "Golden rules", "Connection pool caveat", "Known landmines" — are in the root file.

This is history, not instructions: check the code before relying on a detail here.
The live open-items list is in the root file.

## What's done / what's not

### Done

- ✅ DB schema + migrations 0001..0056 (`SCHEMA_VERSION` 56)
- ✅ Clients / Vendors / Employees CRUD (hero + SectionCard layout)
- ✅ Quotes (full lifecycle, PDF, convert-to-invoice; default VAT seeded
  from settings on draft creation)
- ✅ Invoices (lifecycle, PDF; payments via receipt vouchers, status
  derived from voucher sums + due date)
- ✅ Bills (vendor FK + snapshot + category FK + snapshot; payments via
  payment vouchers, status derived)
- ✅ **Credit notes wired into the books** (v0.159.0) — issued credit
  notes reduce the linked invoice's derived balance (new `credited`
  status), and are deducted from output VAT + P&L income by their own
  issue_date. Unlinked ones come off the client total as an unapplied
  credit in aged receivables + the statement PDF. Also reaches the
  dashboard receivables tile and the clients-list outstanding column.
  `bun run verify:sql` guards the SQL copies of the balance (seven sites in all — see Known landmines).
- ✅ **Employer EPF + ETF counted as payroll expense** (v0.158.5) in
  both the P&L and the payroll register — previously gross-only, which
  overstated profit by up to ~15% of EPF-liable payroll.
- ✅ **VAT entry mode on bundle totals** — every bundle-mode doc (quote /
  invoice / bill / credit-note / recurring invoice / recurring bill) has a
  "Charge VAT" toggle + a "Before VAT / VAT-inclusive" switch on the totals
  card. Inclusive mode back-calculates the net subtotal from an entered
  gross (`tax = total × rate / (100% + rate)`). Persisted data is unchanged
  — always net `subtotal_cents` / `bundle_subtotal_cents` + rate — so PDFs /
  reports / recurring generation are unaffected; the mode is ephemeral UI
  state that re-derives from the stored rate on load.
- ✅ Vouchers (money in/out, PDF, big amount card layout; "Record
  payment" prefill + bounce-back; voucher detail page is read-only
  by default with explicit Edit toggle)
- ✅ **Payroll** (huge surface):
  - Employees CRUD with payroll fields (basic salary, bank, NIC, etc.)
  - Payslips lifecycle: create, edit lines, issue, cancel, pay; PDF
  - **Cycle template** on `company_settings` (period_start_day /
    period_end_day / pay_day, 1–31 with month-length clamping;
    settable at `/settings/payroll`). Resolved via
    `app/lib/payroll-cycle.ts`.
  - **Bulk payslip flow** at `/payslips/bulk` — pick a month, the
    three dates fall out of the cycle template; chain auto-issue
    and auto-record-payment in one run. Per-row payment references
    (TXN ID / cheque #); voucher defaults (method, description)
    bulk for the run.
  - **Bulk PDF export** on the payslips list — multi-select rows
    via checkbox column, pick output folder, progress modal, one
    `{number}.pdf` per row.
  - **Payroll dashboard** at `/payroll/dashboard` — upcoming-cycle hero with
    urgency badge (overdue red / 7-day amber / further green), KPI
    tiles (active employees / outstanding payroll / paid this year),
    12-month salaries-paid bar chart, recent runs panel, outstanding
    list.
  - **Statutory auto-compute (EPF/ETF)** — employee EPF 8% as a
    live-recomputed managed deduction line; employer EPF 12% + ETF 3%
    stored + printed. Rates + master toggle on /settings/payroll;
    per-payslip override. Pure math in app/lib/statutory.ts.
  - **PAYE / APIT auto-compute** — monthly tax-table method: a
    configurable relief + progressive bracket table on /settings/payroll
    (pre-seeded with the SL 2025/26 table; editable when budgets change),
    an optional "deduct employee EPF first" flag, and a managed
    `auto_source='paye'` deduction line that recomputes live. Per-payslip
    "Apply PAYE" toggle, master toggle defaults off. Pure math in
    app/lib/statutory.ts computePaye().
- ✅ Universal delete on quotes/invoices/bills/payslips. Linked
  vouchers stay intact (their `related_*_id` is nulled on delete).
- ✅ Dashboard (KPI tiles, monthly cash-flow chart, receivables aging,
  expenses by category donut, top clients horizontal bars, recent
  activity, overdue list, quick actions). Hand-rolled SVG charts —
  no Chart.js / D3 — theme-aware via CSS variables.
- ✅ PDF generation via bundled Typst sidecar (5 bundled fonts, theme
  color from settings, user-chosen `pdf_font`, business-name
  wordmark fallback when no PDF logo uploaded)
- ✅ PDF preview modal (iframe-embedded, save-as via temp file copy)
- ✅ **Document attachments** — scans / photos attached to any document
  (quote / invoice / bill / voucher). Polymorphic `document_attachments`
  table (migration 0022, supersedes the invoice-only 0021). The shared
  `AttachmentsCard.vue` is on every document detail page (voucher card
  gated to edit mode). Two upload paths: a local file picker
  (`import_document_attachment` Rust command) and **phone upload** —
  `phone_upload.rs` runs a token-gated LAN HTTP server (axum) and shows
  a QR; the user captures photos in their phone's browser and they
  attach over the network (`PhoneUploadModal.vue` + `phone-upload-received`
  event). Multi-photo per session; the LAN IP is resolved from the
  routing table.
- ✅ **Password-protected PDFs** — optional owner-password encryption
  (AES-256 / R6) applied by the `qpdf` crate as a post-process after
  Typst renders. Owner-password only: the PDF opens with no prompt but
  editing / copying / annotating are blocked, printing stays allowed.
  Configured at `/settings/security#pdf-protection` (Security page) —
  one owner password + a per-document-type toggle (quote / invoice /
  bill / voucher / payslip). `lib/pdf.ts` resolves the password from
  settings and threads it to the matching `export_*_pdf` command;
  `encrypt_pdf()` in `pdf.rs` does the work.
- ✅ Settings split into two sidebar groups: **Business** (per-business
  config — Business details / PDF / Security) and **Settings**
  (app-wide UI prefs + multi-tenant admin — Appearance / Businesses). URLs
  all stay at `/settings/*`.
- ✅ Appearance: independent UI/PDF font pickers (5 bundled +
  free-text), 8-color theme palette, **UI zoom** (80–150% in 6
  steps) via root-`font-size` cascade, and **light/dark/system
  theme toggle** backed by `useColorMode()` (persists to
  localStorage; flips the `.dark` class on `<html>` live).
  Light mode uses a warm paper palette (`#fbf7ee` page bg with
  matching warmer borders) under `html:not(.dark)` in `main.css`
  so it doesn't feel clinical; dark mode keeps NuxtUI's zinc
  defaults.
- ✅ Bundled fonts (Inter / Inter Tight / Stack Sans Text / Miriam
  Libre / Amarna) — UI via `@font-face`, PDF via Typst `--font-path`
- ✅ Bundled icons (Lucide) — zero runtime network dependency
- ✅ DateField (single date) and DateRangeField with optional
  min/max constraints — used to keep payslip dates / salary-payment
  dates inside their valid windows
- ✅ Multi-tenancy (DB-per-business, welcome screen, tenant switcher)
- ✅ Export/Import (.zip bundles with manifest, schema-version gate)
- ✅ **Custom titlebar** — `decorations: false`, drag region,
  collapse-sidebar toggle, sidebar floating-card design, slim
  scrollbars, native window controls. Pixel-pinned so it doesn't
  scale with UI zoom.
- ✅ **Disabled defaults**: webview right-click context menu (except
  on inputs), text selection on UI chrome (sidebar, buttons, etc.)
- ✅ **Row context menus** on the quotes, invoices, payslips,
  employees, clients, and bill-categories list pages — same items the
  overflow ⋯ button shows; uses `UContextMenu` with `as-child` trigger
  so the `<tr>` stays the actual DOM element. Quote / invoice row PDF
  generation calls shared payload builders in `app/lib/quote-pdf.ts`
  and `app/lib/invoice-pdf.ts`. The clients menu also offers View
  quotes / View invoices, and bill categories offers Show bills —
  each hands a filter to the target list store before navigating.
- ✅ **Chip-style multi-select filters + Advanced popover** on every
  document list page (quotes, invoices, bills, vouchers, payslips).
  Empty chip set = show everything; multiple chips = union. Date
  ranges hide in a single Advanced popover with an active-state dot.
  Quick date presets (Today / This week / This month / This year)
  live under the status row.
- ✅ **Sticky save bar** on detail pages (quote / invoice / bill /
  voucher / payslip / client / vendor / employee / settings):
  primary-coloured border at 50% opacity + shadow-2xl + backdrop
  blur. Fades in when the form is dirty; Discard / Save changes.
  Reka UI popper panels share the same border treatment globally
  via a CSS rule in `main.css`.
- ✅ **Explicit transition buttons** on detail page headers (quote /
  invoice) — replaces the opaque "Status ▾" dropdown so available
  next-states are visible at a glance. Short verb labels (Send /
  Accept / Reject / Expire / Reopen / Cancel) keep the row compact.
  A small vertical separator sits before the Delete button.
- ✅ **Reopen rejected/expired quotes back to draft** — saves the
  user from burning a quote number on a misclick or a client change
  of mind.
- ✅ **Cancel guards** on invoices and bills — refused at the store
  level once payment vouchers exist (delete vouchers first). UI
  hides the cancel button in that state.
- ✅ **Date invariants** on quote (valid >= issue), invoice / bill
  (due >= issue) via `DateField` `min-value` + an issue-date
  watcher. `is-date-unavailable` strikes through out-of-range dates
  on the calendar.
- ✅ Window title syncs with active tenant
- ✅ Sidebar grouped (Dashboard / documents / Payroll / Lists /
  Settings) with thin separators between groups
- ✅ Bill categories — managed lookup with name + color (8 swatches)
  + icon (16 Lucide options); inline "+ New" modal on the bill page
- ✅ Default bill categories seeded into every fresh tenant
- ✅ Welcome screen with the new Sakoram wordmark and side-by-side
  cards on first run. **Demo seed overlay** blocks the welcome page
  while the demo business is being built so the user can't click
  the half-seeded tenant.
- ✅ **Onboarding wizard** at `/onboarding` — 4-step flow after
  creating a new tenant (Identity / Contact / Money defaults /
  Banking). Each step saves directly so partial completion sticks.
  Step 1 has a "Skip onboarding" link for power users.
- ✅ Allow deleting the active / last business
- ✅ Pagination + click-to-sort columns on every list page
- ✅ **Demo seed is a showcase** (v0.164.0) — `createDemoBusiness()`
  builds a small hand-written business with one of everything: every
  quote / invoice / bill / payslip status, an issued credit note, recurring
  invoice + bill templates (one of each already due), two bank accounts, a
  bank-statement import with matched and unmatched rows, letters with
  saved signatures, and a few attachments — all within the last ~6 months
  so the dashboard, calendar and report presets light up. Seeds in
  seconds. The earlier 200-client / 800-invoice bulk fill (a list-paging
  stress test) was retired; if a stress fixture is wanted again, build it
  as a separate script, not into the demo.
- ✅ Line-ending normalization via `.gitattributes`
- ✅ Production build pipeline (MSI + NSIS installers)
- ✅ **CI release workflows split per platform** — `release-windows.yml`
  + `release-macos.yml` (Apple Silicon). Both trigger on a `v*.*.*`
  tag push (parallel) and have their own "Run workflow" button on
  the Actions tab for one-platform rebuilds. Each handles its own
  tag resolution + published-release guard.
- ✅ **Installers are hosted on GitHub Releases** (since v0.160.3). The repo is
  public under `gravitide/`, so each release workflow uploads its installers to
  the GitHub release for the tag and the website links to the latest release.
  The Cloudflare R2 mirror (`downloads.gravitide.dev`), the `publish-latest`
  workflow and `scripts/release-manifest.mjs` (the `releases.json` manifest
  builder) were removed — do not reintroduce them. **The workflows create the
  release as a DRAFT**; `/releases/latest` and the API's `latest` only resolve
  PUBLISHED releases, so the website keeps pointing at the previous version
  until someone publishes the draft — and it must only be published once BOTH
  platforms have uploaded (macOS finishes ~15 min before Windows), or the site
  serves a release with no Windows installer.
- ✅ **Calendar** — `/calendar` page with month-grid view of every
  upcoming due date (invoices, bills, quote expiries, payslips).
  Hand-rolled grid (no FullCalendar / VCal dep). Filter chips for
  each event kind, per-kind counts on the chips, summary line with
  visible / overdue counts. Compact density embedded on the
  dashboard between cashflow/expenses and receivables aging.
- ✅ **Global back button** in the titlebar, gated on Vue Router's
  history-state position counter so the disabled state stays in
  sync with whether there's actually somewhere to go back to.
- ✅ **Native macOS titlebar treatment** — `tauri.macos.conf.json`
  overlay flips `decorations: true` + sets `titleBarStyle: "Overlay"`
  on Mac builds so the OS-drawn traffic-light buttons stay visible
  while our custom titlebar paints behind them. `useUserPlatform`
  composable + per-platform branches in `TitleBar.vue` adapt the
  layout (28px height, 78px left reservation, no right-side cluster).
- ✅ **"New …" modals** for quotes / invoices / bills / payslips —
  small two-to-four-field forms moved off standalone `/new` pages
  into modals that open over the list. Dashboard "New" menu and
  employees' "Create payslip" row action use `?new=1` query
  shortcuts that auto-open the matching modal on mount. Vouchers
  still uses a full page (8+ fields, prefill from multiple query
  params, conditional fields).
- ✅ **`<ResizableDataTable>`** — shared wrapper around PrimeVue
  DataTable adopted across every document list page. Bundles
  drag-pan, sort/page localStorage persistence, auto-fit columns,
  "Fit" page-size, right-click row context menu, and an optional
  multi-select checkbox column.
- ✅ **"Fit" page-size** — table page size auto-adapts to viewport
  height. Default on first visit; a picked numeric value persists
  per table. Recomputes on window resize.
- ✅ **Filtered-row totals** as a joined-pill **`<StatChip>`** above
  every list table (TOTAL · Rs N for quotes/invoices/bills; IN · OUT
  · NET split for vouchers). `X of Y shown` appendix when filters
  narrow the list.
- ✅ **Chromeless PDF preview + in-line Print** — header `sr-only`,
  PDFium toolbar suppressed via `#toolbar=0`, iframe loads from a
  same-origin blob URL (built from the temp file via fs plugin) so
  `contentWindow.print()` works without tripping same-origin policy.
  Footer is Cancel · Print · Save as…. Launcher buttons relabelled
  **PDF & Print** / **Generate PDF & Print** across all detail and
  list pages.
- ✅ **Dashboard KPI strip overhaul** — 4-up at md+ (was 1/2/4 by
  breakpoint), compact money format at md+lg where tile widths are
  tightest, smaller uppercase labels at md+lg, uniform tile heights,
  tiles prefilter the destination list (Receivables → invoices with
  sent/partial/overdue chips active, etc.).
- ✅ **List filter strip 2-col grid** — status chips + date-preset
  chips share a row from md+ (stack at sm). `items-start` keeps each
  column flush with the top when one wraps. Auto-fit columns moved
  out of the filter strip into the table action bar (it's a table
  action, not a filter).
- ✅ **Uniform-width uppercase `<StatusBadge>`** — every badge sits at
  `min-w-24` with `justify-center uppercase tracking-wider`, so
  status columns read as a tidy stack of equal-width pills.
- ✅ **Global UI typography** via `app/app.config.ts` — uppercase +
  `text-xs` on every UButton, softened `shadow-md shadow-black/10`
  on every UCard, `w-full` on UFormField / UInput / UTextarea by
  default. See "Global UI tokens" in docs/agents/decisions.md.
- ✅ **Softened sidebar shadow** (`shadow-md shadow-black/10`) +
  **tighter, symmetric content padding** (`p-4 pb-2` — was
  asymmetric `pl-4 pr-8 py-6`). Bottom matches the sidebar's `m-2`
  floor gap so both surfaces line up.
- ✅ **Address-book detail-page hero pattern** — employees, clients,
  and vendors share one shape: 80px circular avatar with primary-tinted
  bg + initials, name + chip strip in the middle, and a right cluster
  with a cross-doc shortcut + Archive + Delete. Right cluster collapses
  to a `⋯` dropdown below lg. See the "Address-book detail pages share
  one hero pattern" decision section above.
- ✅ **Hard-delete for employees / clients / vendors** — each store
  gained a `remove(id)` method; the FK-constraint error
  (`payslips → employees ON DELETE RESTRICT`, `quotes`/`invoices →
  clients` and `bills → vendors` NO ACTION) is caught by a regex
  match in the page handler and translated into a friendly toast
  nudging the user toward Archive instead of dumping raw SQL.
- ✅ **Responsive header dropdowns on document detail pages** —
  quote / invoice headers swap their inline button cluster for a `⋯`
  dropdown below lg. The dropdown items computed flattens primary
  actions + transition actions + Delete (with error-tone class).
  Bill / voucher / payslip headers stay inline; payslip uses
  `flex-wrap` so it can spill onto a second row at narrow widths.
- ✅ **Detail-page button styling uniformity** — `size="sm"` on every
  header button across all 5 docs (icons no longer dominate the 12px
  uppercase text), `variant="soft"` on every destructive Delete
  button (was a mix of soft / ghost), voucher Type badge picks up
  the StatusBadge `min-w-24 + uppercase + tracking-wider` shape.
- ✅ **Payroll Outstanding payroll tile** is clickable — sets
  `payslipsStore.statusFilters = ['unpaid', 'partial']` before
  navigating to `/payslips`, matching the dashboard KPI prefilter
  pattern.
- ✅ **Appearance settings 2-col layout at lg+** — UI font card on
  the left, Theme color + Theme + Zoom stacked on the right inside
  `max-w-5xl`. Sticky save bar stays outside the grid so it spans
  both columns.
- ✅ **Toasts pop top-centre** via `<UApp :toaster="{ position:
  'top-center' }">` so they don't fight the sticky save bar pinned
  bottom-right on every detail / settings page.
- ✅ **Modal title + description `select-none`** via
  `ui.modal.slots` in app.config — modal chrome stops drag-selecting.
- ✅ **Payslips list table action bar** — Auto-fit columns moved out
  of the filter strip into the table action bar (left); StatChip
  summing `net_cents` across visible rows on the right with `X of Y
  shown` appendix when filtered.
- ✅ **KPI headline at xl now stays at `text-xl`** (was bumping back
  to text-2xl). Full money strings still wrapped to two lines at
  240-300px tile widths; text-2xl now only kicks back in at 2xl.
- ✅ **Multi-bank business accounts** (migration 0023) — the single
  bank record on `company_settings` became a managed list in
  `business_banks`. One bank is marked default and auto-applies to
  new quotes / invoices via the picker on each detail page. The
  existing `bank_details_snapshot` JSON on quote / invoice rows is
  unchanged, so Typst templates need no edit; the new
  `business_bank_id` FK is informational. Settings → Business
  details renames from "Company details" and gains a "Bank
  accounts" SectionCard + sidebar sub-link sections (#company /
  #address / #bank-accounts / #defaults).
- ✅ **Custom currencies** (migration 0025) — the currency picker on
  onboarding + Business details offers a "Custom currency…" option
  that takes a free-text code + symbol (persisted as
  `company_settings.currency_symbol_override`). On load the settings
  store calls `registerCurrency()` to slot the override into
  `money.ts`'s CURRENCIES map so `formatMoney()` works for any code.
- ✅ **Default UI / PDF font flipped to Akt** (migration 0024) —
  geometric sans replaces Inter as the default for both ui_font and
  pdf_font. Inter is still bundled as a secondary fallback in the
  CSS / Typst cascades for missing glyphs.
- ✅ **Quick-create from calendar** — every cell on `/calendar` (and
  the dashboard embed) offers two paths to spin off a new document:
  left-click for the day-detail modal's "Create on this day" footer
  buttons, right-click for a UContextMenu with the same actions.
  The picked date threads through to the New modal as the draft's
  `issue_date` (for quote / invoice / bill) or `voucher_date` (for
  voucher). Quote / invoice / bill takes
  `?new=1&issued=YYYY-MM-DD`; voucher takes `/vouchers/new?date=…`.
- ✅ **StatChip `neutral` colour variant** for informational counts
  (muted-text filled label + matching outline). Used on the
  calendar's `Shown` summary chip; available for any future
  count-with-no-semantic-tone use case.
- ✅ **Row context menu + bulk PDF on bills / vouchers / vendors** —
  brings the last three holdouts into the same shape every other
  list page uses. Bills and vouchers get the multi-select column +
  selection action bar + progress modal for bulk PDF; vendors gets
  the row-action menu with View bills / Edit / Archive (no PDF —
  vendor records don't generate documents on their own). The
  per-document detail pages now delegate their PDF payload building
  to two new shared libs: `bill-pdf.ts` and `voucher-pdf.ts`
  (matching the quote / invoice / payslip pattern).
- ✅ **Per-document PDF header override** — quotes / invoices / bills
  gain an optional `title_override` column (migration 0027). A small
  "PDF header" input on each detail page lets the user replace the
  default big header (QUOTATION / INVOICE / BILL) with anything they
  type — "Development quote", "Pro-forma invoice", "Recurring bill".
  The PDF builder upper-cases the value at render time; leaving the
  field blank falls through to the hardcoded default. Vouchers and
  payslips are left as-is — voucher meaning is Receipt/Payment, and
  PAYSLIP is legally constrained.
- ✅ **Split party-snapshot cards on quote / invoice / bill detail
  pages** — the single Client & project / Bill from card became two
  side-by-side UCards at lg+: a Reference card (form fields,
  col-span-2) and a party-snapshot card (Quote to / Bill to / Bill
  from, col-span-1, `lg:col-start-3` + `lg:row-start-1`). At md they
  stack with the snapshot on top via DOM order so the "who is this
  for / from" block leads the page when the column is single.
  Refresh-snapshot button is icon-only on all three pages so the
  narrow card title doesn't squeeze.
- ✅ **Cross-doc shortcuts on the party-snapshot card** — quote /
  invoice / bill detail pages now expose two actions on the party
  snapshot card: **Open client / Open vendor** (routes to the
  address-book detail page) and **View all quotes / View all invoices
  / View all bills** (pre-filters the destination list by the party,
  same setStore-filter + route pattern the clients / vendors detail
  pages already use). Sits below the snapshot block separated by a
  border-t so it reads as a footer action row.
- ✅ **Reports module — Profit & Loss** (Tier 1, first cut). New
  `/reports` section under its own sidebar group with a landing card
  grid. The P&L page (`/reports/profit-loss`) is accrual-basis:
  income from issued invoices, less expenses from open bills and
  issued payslips, filtered by a date range. Six preset chips (This
  month / Last month / This quarter / This year / Last year /
  Fiscal year — the last reads `company_settings.fiscal_year_start_month`
  so SL gov FY works without configuration). Amounts use
  `subtotal_cents` on invoices / bills (VAT is a pass-through, not
  revenue / expense) and `earnings_cents` (gross) on payslips. Three
  KPI tiles + breakdown table with `% of income` column + per-source
  drill-down tables (clickable rows route to the underlying document).
  All math in-memory on already-loaded stores — fine at expected
  per-tenant volumes; SQL-side aggregation is a future PR if a tenant
  ever crosses ~10k rows.
- ✅ **Reports module — VAT report** (Tier 1, second cut). New
  `/reports/vat` page mirroring the P&L's shape: same filter strip,
  same six date presets, same three-tile layout (Output VAT / Input
  VAT / Net VAT). The math is the VAT-only complement of the P&L:
  Output VAT = sum of `invoices.tax_cents` for sent invoices in
  range, Input VAT = sum of `bills.tax_cents` for non-cancelled bills
  in range, Net = Output − Input. Negative net renders as an
  Input-VAT credit carrying forward (Sri Lankan IRD treatment).
  Drill-down tabs (Invoices / Bills) include a VAT column alongside
  subtotal so users can verify line-by-line against tax-return source
  data. The roadmap landing card grid now lists both P&L and VAT
  live; aged receivables / payables / cash flow / sales-by-client /
  payroll-register remain "Coming" tiles.
- ✅ **Reports module — Cash flow** (Tier 1, fifth cut). New
  `/reports/cash-flow` page — the cash-basis complement to P&L. Where
  P&L counts on document issue dates (accrual), cash flow counts on
  voucher dates (when the money actually moved). They can legitimately
  disagree for the same period — both correct, different questions.
  Three KPI tiles (Receipts in / Payments out / Net), monthly
  breakdown table that emits a row for every month in the picked
  range (even empty ones, dashed, so the user can see the full extent
  of the period and spot dry months), and drill-down tabs (Receipts /
  Payments) on ResizableDataTable with the standard 50-per-page
  default. Math is pure voucher-store aggregation —
  `voucher_type === 'receipt'` summed for in, `payment` for out, both
  filtered by `voucher_date` in range. PDF export via the existing
  `report.typ` template — same shape as P&L / VAT.
- ✅ **Reports module — Aged payables** (Tier 1, fourth cut). New
  `/reports/aged-payables` page — exact mirror of aged receivables
  with bills + vendors swapped in: "who we owe money RIGHT NOW",
  same five buckets keyed off `bills.due_date`, same KPI shape, same
  per-vendor ResizableDataTable + PDF export. Only `open` bills with
  positive balance count; cancelled and fully-paid drop off
  naturally. Click a vendor row to jump to `/bills` pre-filtered by
  vendor_id. Builder is a verbatim mirror of the receivables
  payload — same `report.typ` 7-column case, same currency-stripped
  per-cell amounts, same grid lines. The only structural change
  needed across the codebase was the new page + builder + landing
  card + sidebar link.
- ✅ **Reports module — Aged receivables** (Tier 1, third cut). New
  `/reports/aged-receivables` page — a snapshot report ("who owes us
  money RIGHT NOW") rather than a date-range view. Outstanding invoice
  balances are bucketed by days past `due_date`: Current (not yet due)
  / 1-30 / 31-60 / 61-90 / 90+. Only sent invoices with a positive
  balance count — drafts and cancelled never appear, fully-paid drop
  off naturally. Balance is `invoicesStore.balanceCentsFor()` so this
  report can never disagree with the dashboard tile or P&L drill-downs.
  Three KPI tiles (Total outstanding / Overdue / Current) + a bucket
  distribution table with count + amount + % of total + a per-client
  breakdown sorted by total descending (worst-aged clients at the top).
  Click a client row to jump to `/invoices` pre-filtered by client_id.
  Same PDF export pipeline as P&L + VAT — `report.typ` learned a
  7-column case for the per-client table (Client + 5 buckets + Total)
  with the client name in a 1fr column and every amount column
  right-aligned.
- ✅ **Reports module — PDF export** for P&L + VAT. New generic Typst
  template `src-tauri/templates/report.typ` shared by both reports —
  the JSON payload drives title, period subtitle, three KPI summary
  tiles, breakdown table with totals row, and per-source detail
  sections (each on its own page so the summary is filable
  separately). Adding a new report = a new payload builder in
  `app/lib/report-pdf.ts`, no Rust change. New Rust command
  `export_report_pdf` registered alongside the existing
  `export_*_pdf` commands; reuses the shared `render_pdf()`
  plumbing for logo handling + font path + typst sidecar. PDF
  preview modal + Save-as flow uses the same `usePdfPreview`
  composable every document detail page already does. Reports
  skip the per-type owner-password protection toggle (entry in
  `PROTECT_FLAG` is null — reports always render unencrypted; the
  per-type protection is an invoice/quote/bill/voucher/payslip
  concern).
- ✅ **Bank reconciliation** — shipped. Standard-scope reconciliation:
  CSV import with column-mapping UI (per-bank last-mapping recall),
  auto-suggest matches (amount + date ±3d + reference token overlap,
  scored), one-click voucher creation from unmatched rows. Persisted
  statement rows via two new tables (`bank_statement_imports` +
  `bank_statement_rows`), dedupe via sha256 hash so re-imports skip
  duplicates. `vouchers.business_bank_id` FK added (migration 0033)
  so matching is cleanly scoped per bank.
- ✅ **Google Drive backup & restore** (v0.160.0) — manual "Back up now" +
  reminder banner, restore from the welcome screen; own page at
  `/settings/backup` + a titlebar quick-backup button since v0.162–0.163. User's own Drive via
  OAuth (`drive.file` scope only); DB snapshot zip + attachments uploaded once
  each; 10-snapshot retention to Drive trash; encrypted businesses stay sealed.
  See src-tauri/src/drive/CLAUDE.md for the layout + landmines.
- ✅ **Letters** — shipped. Free-form rich-text correspondence
  (service letters, internship confirmations, anything) composed on
  the business letterhead and rendered to PDF via `letter.typ`. New
  `letters` table (migration 0040) — no lines, no snapshot, always
  editable. Rich text via **TipTap** (`RichTextEditor.vue`, StarterKit:
  bold / italic / underline / heading / bullet + numbered lists),
  stored as ProseMirror JSON in `body_json`; a pure, unit-tested
  `app/lib/letter-body.ts` normalises it to a block tree that the Typst
  template renders recursively (no markup-injection risk). Per-letter
  **pre-printed** toggle switches between the business's page design (like
  invoices) and none of it, keeping the design's safe area, for paper that
  already carries a letterhead. Editable, clearable, non-gapless `LET-YYYY-NNNN`
  reference. `/letters` list (search + category filter + row actions) +
  `NewLetterModal` + `/letters/[id]` detail (Letter-details + Recipient cards
  side by side); duplicate-to-clone. Sidebar "Correspondence" group.
  **Categories are a managed list** (`letter_categories`, migration 0041) —
  `LetterCategoryPicker` (search-or-create) on the modal + detail; managed on
  the new **`/settings/letters`** page (Business group) alongside an
  **Open page designer** button.
  Rich text uses TipTap's official `useEditor` + `immediatelyRender: false`
  (a hand-rolled `new Editor` in `onMounted` did NOT bind to `EditorContent` —
  that was the "rich text doesn't work" bug); `@tiptap/pm` is an explicit dep.

- ✅ **Page designer** — shipped in four stages (PRs #371–#375, v0.170–0.173).
  It replaces the four Stationery modes, the PDF header logo and the
  header / footer text:
  - **One design per business** (`company_settings.pdf_design`, migration
    0057): paper, a safe area, and canvas items.
    - **Items:** images, text boxes with company fields, one page number,
      lines. Each has a pages rule and can be locked.
    - **Every document** prints on it, drawn behind the document by Typst.
    - **Seven starter templates:** Classic, Modern, Minimal, Compact,
      Full-page background, Pre-printed paper, Blank.
  - **Edited in its own window** (`/designer`, label `designer-main`) on
    the real Typst render:
    - drag, resize, snap, nudge;
    - undo / redo;
    - zoom by percent of actual size;
    - a hand tool;
    - Page 1 / Page 2;
    - Preview as PDF;
    - Save / Discard;
    - a help topic ("Designing your page").
  - **Rules worth knowing:**
    - one background per design (a new one replaces it, locked);
    - one page number;
    - guide-only images (a pre-printed scan) show in the designer and
      never print;
    - a business switch or lock closes the designer without a prompt.
  - **Where the details live:**
    - spec: `docs/superpowers/specs/2026-11-27-page-designer-design.md`;
    - plans: `docs/superpowers/plans/2026-11-2*-page-designer-stage-*.md`;
    - landmines: `docs/agents/pdf-rendering.md`;
    - window plumbing: `docs/agents/architecture.md`.

### Deferred / open items

- **Cmd/Ctrl+K command palette** — biggest "feels native" win still
  outstanding. Routes + recent docs + new-thing actions in one input.
- **Mac titlebar visual QA** — Approach A (overlay-style traffic
  lights) was committed but never hands-on tested. Need to verify the
  78px reservation, 28px height, and title alignment on real macOS
  builds.
- **Firewall rule for the phone-upload server** — the phone-upload
  feature runs a LAN HTTP server, so the OS firewall must allow inbound
  connections to the app. It works on machines where the user has
  already allowed the app; the production installer should add a
  program-scoped inbound rule so end users don't hit a silent block.
- **Reorder lines in `PayslipLineEditor`** —
  `DocumentLineEditor` already has it (grip handle + HTML5
  drag/drop in both bundle + itemized modes); `PayslipLineEditor`
  has no reordering at all (add / remove only).
- **Localised dates in list pages** — list tables show raw
  `2026-05-05` strings. Could use `Intl.DateTimeFormat`.
- **Soften schema-version gate on import** — currently refuses if
  bundle's `schema_version != current`. Future: per-version restore
  adapters.
- **Statutory auto-compute — cumulative/YTD APIT** — EPF/ETF (migration
  0035) and monthly-table PAYE/APIT (migration 0036, app/lib/statutory.ts
  `computePaye`) now auto-compute on payslips. Cumulative (IRD Table 5),
  lump-sum/bonus tables, and per-line PAYE-exempt flags remain future work.
- **Per-tenant default payslip lines** — settings panel that seeds
  every new payslip with a configurable list (Basic, EPF, etc.).
- **Code-signing the installers** — currently unsigned; SmartScreen
  warns on first run.
- **Page designer minors**, left on purpose after the stage reviews:
  - **Undo:** two typing bursts in one box merge across a click elsewhere;
    the textarea isn't keyed by item, so the browser's own undo can cross
    into a duplicate.
  - **Text measurement:** text heights aren't re-measured after a late font
    load; snapping and clamping use the estimate.
  - **Shortcuts:** H / V / Backspace still act inside open menus.
  - **The paper note** survives Discard and template apply, and covers the
    top of the page until closed.
  - **Empty slots** can't be selected to delete (they print nothing).
  - **Settings changes:** a theme colour / font change reaches an open
    designer only on its next open.
  - **The help window** isn't themed.
  - **From stage 2:**
    - Ctrl+Z mid-drag;
    - no confirm on Discard;
    - `open_tenant` doesn't close the designer;
    - a rare orphan image file;
    - the macOS close control;
    - line resize near the page edge.

### Roadmap — what's missing to call this a complete bookkeeping app

Snapshot taken 2026-05-24 after the multi-bank / custom-currency /
calendar-quick-create batch landed. The app today is solidly an
**invoicing + expense + payroll tracker with PDFs**. To cross into
"real bookkeeping software" territory in the user's perception, this
is the gap list — ordered by impact, not effort.

**Tier 1 — biggest single gap: a reports module.** All the data is
already in the DB; nothing aggregates it for a date range. Build a
`/reports` section that mirrors the document-list shape (filter strip
+ printable Typst PDF) and bake in:

- **Profit & Loss** — invoice income − bill expenses − payslip net,
  by date range. Could group by month or by category.
- **VAT / tax report** — output VAT (sum of tax lines on issued
  invoices) vs input VAT (sum of tax lines on open/paid bills), net
  payable for the period. This is the one a Sri Lankan business
  *actually needs* to file VAT returns.
- **Aged receivables** — outstanding invoices bucketed by days past
  due (0–30 / 31–60 / 61–90 / 90+). Dashboard chart exists but no
  printable / per-client breakdown.
- **Aged payables** — same shape on bills.
- **Cash flow report** — receipts − payments by month for any range.
  The dashboard chart is 12-month only.
- **Sales by client** + **expenses by vendor** for a date range,
  with drill-down to underlying documents.
- **Payroll register** — every payslip in a period with employee /
  earnings / deductions / net / paid columns. Most of the data is
  already on the payroll dashboard; this just exports it.

**Tier 2 — meaningful workflow features still missing:**

- ✅ **Credit notes / refunds** — shipped. `credit_notes` +
  `credit_note_lines` (migration 0029) mirror the invoice shape with an
  optional `source_invoice_id`. Since v0.159.0 they actually move the
  books: a linked issued credit note reduces that invoice's derived
  balance (and can flip it to the `credited` status), and issued credit
  notes are deducted from output VAT and P&L income by their OWN
  issue_date. Unlinked ones come off the client total as an "unapplied
  credit" in aged receivables + the statement PDF. Credit-note PDF
  rendering is still outstanding.
- ✅ **Customer statements** — shipped. Printable point-in-time PDF of
  every outstanding invoice for one client, with five aging-bucket
  tiles + per-invoice rows (issue / due / total / paid / balance /
  days overdue). Generated from `/clients/[id]` via the "Statement"
  header button; disabled when the client has nothing outstanding.
  Uses a dedicated `statement.typ` (party-block hero + bucket tiles +
  7-column invoice table) — too far off the report.typ shape to
  reuse cleanly. New `export_statement_pdf` Rust command +
  `app/lib/statement-pdf.ts` payload builder. No DB schema — like
  reports, statements are ad-hoc and never archived.
- ✅ **Recurring invoices** — shipped. Templates that materialise as
  draft invoices on a user-initiated cadence (weekly / monthly /
  quarterly / yearly). `/recurring-invoices` list page shows the
  pending count and a one-click bulk-generate modal; per-template
  detail page tunes the schedule + invoice defaults + line items.
  Generation is **user-initiated** — no background job, no Tauri
  command, just sequential SQL inserts that allocate the next
  invoice number, clone the template's lines (with totals recomputed
  from current qty/price/VAT), advance `next_issue_date` by one
  frequency step, and bump the `invoices_generated` counter.
  Generated invoices are always drafts — the user reviews on
  /invoices before issuing, which is the safety net for one-off
  edits. Templates can be paused (kept in the list, doesn't show as
  pending) or deleted (already-generated invoices stay intact, since
  they're real rows independent of the template).
- ✅ **Recurring bills** — shipped. Vendor-side mirror of recurring
  invoices: templates that generate real unpaid bills on the same
  user-initiated cadence (weekly / monthly / quarterly / yearly).
  `/recurring-bills` list page shows the pending count and a
  one-click bulk-generate modal; per-template detail page tunes the
  schedule + bill defaults + line items + the bill-category picker
  (bills have categories, invoices don't). Generated bills land in
  status `unpaid` (not draft — bills don't have a draft state), so
  they're real liabilities on your books the moment they materialise.
  Payment via the existing voucher flow. Same store / page shape as
  recurring invoices with vendor swapped for client and no bank /
  project-title fields (vendor invoices don't carry those).
- ✅ **Bank reconciliation** — shipped. CSV statement import with
  column-mapping UI (per-bank last-mapping recall), scored
  auto-suggest matches (amount + date ±3d + reference token overlap),
  one-click voucher linking, and a "create voucher from unmatched
  row" flow. Persisted statement rows via two new tables; SHA-256
  dedupe so re-imports skip duplicates. `vouchers.business_bank_id`
  FK added so matching scopes per bank. See migrations 0033 + 0034.
  Manual tick-off mode (for users whose bank only emits PDFs) is a
  planned follow-up.

**Tier 3 — niceties, low-leverage:**

- **Products / services catalog** — reusable line items so users
  stop retyping descriptions on every invoice.
- **Year-end closing / period lock** — refuse edits to documents
  in a closed fiscal year. The immutability rules cover most of
  this already; this would just lock everything older than X.
- **Cmd/Ctrl+K command palette** — also on the Deferred list above.
- **Email invoice directly** — currently PDF + manual attach.
  Requires SMTP config + an outbox UI.

**Explicitly out of scope:**

- Full double-entry chart of accounts. Overkill for the audience;
  the immutable-document + voucher-ledger model already gives them
  what they need without making them learn debits / credits.
- Multi-currency *per document*. One currency per business is a
  golden rule (Golden rule #8).
- Inventory with stock levels. Service-business focus; only matters
  if they sell physical goods.
- Time tracking. Out of scope for the audience.

If you're planning the next iteration: **Tier 1 reports first** —
P&L + VAT + aged receivables alone close 80% of the "is this real
bookkeeping software" perception gap. Credit notes are the
next-most-impactful add after that.

**Status (2026-05-28):** P&L + VAT + aged receivables + aged payables
+ cash flow + report PDF export shipped — Tier 1 reports module is
complete. **Sales by client + Expenses by vendor + Payroll register**
also shipped. Credit notes (Tier 2) shipped. Customer statements
(Tier 2) shipped. Recurring invoices + Recurring bills (Tier 2)
shipped. **Bank reconciliation (Tier 2) shipped** — CSV import,
suggestion-based matching, voucher creation from unmatched rows.
EPF/ETF statutory auto-compute shipped (migration 0035) and
monthly-table PAYE/APIT shipped (migration 0036, app/lib/statutory.ts
`computePaye`). The remaining payroll niceties are cumulative/YTD APIT
+ lump-sum tables. After that, the **Cmd/Ctrl+K command palette** is
the next "feels native" win.

**Status (2026-09-08)** — an audit of the books found three correctness
bugs, all now fixed:

- **Credit notes were inert.** The feature shipped end-to-end in the UI
  and moved no figure anywhere — the only SQL reading `credit_notes` was
  in its own store, for its own list-page count. Issuing a credit note
  for a returned sale still declared the original output VAT. Worse, the
  store's comments *claimed* the offset existed and deferred it to the
  invoices store, where no such code lived. Wired into invoice balance /
  derived status / output VAT / P&L income / aged receivables / statement
  PDF / dashboard tile / clients-list outstanding in v0.159.0.
- **P&L understated payroll** by employer EPF (12%) + ETF (3%) —
  `earnings_cents` (gross) only. Profit was overstated by up to ~15% of
  EPF-liable payroll. The correct figure already existed in
  `app/lib/payslip-pdf.ts`, which prints total employer cost on every
  payslip; only the reports disagreed. Fixed in v0.158.5.
- **Test coverage was inverted.** 290 tests, all pure functions, but the
  three most invariant-critical modules had none — `money.ts` (Golden
  Rule #1), `numbering.ts` (Golden Rule #6), `payroll-cycle.ts` — while
  `license.rs` (dead code) did. Backfilled in v0.158.4; suite is now 337.

Two behaviours were pinned as-is rather than changed, both documented in
`money.test.ts`: `toCents("-0.005")` returns `-0` (harmless — `-0 === 0`,
and `formatMoney`'s sign test is false for it), and `formatMoney(-5)`
renders `"$ -0.05"` with the sign after the symbol.

**Still open from that audit** (deliberately not acted on): no balance
sheet is possible without double-entry (out of scope — see "Explicitly
out of scope" above, reconfirmed 2026-09-08);
inter-bank transfers and owner capital / drawings have nowhere to go and
currently distort cash flow + P&L; `bill_categories` is flat, so a laptop
and an electricity bill both land in P&L as expense. (The dead licensing
surface flagged in the same audit was deleted in v0.164.1.)
