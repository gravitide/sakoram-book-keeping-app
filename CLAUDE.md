# Sakoram — handoff notes

A single-user desktop bookkeeping app for a Sri Lankan business. Manages
quotes, invoices, bills, vouchers, employees, payslips, and renders
professional PDFs. Runs fully offline by default with local SQLite (the only
network feature is the optional, user-initiated Google Drive backup). Multi-tenant:
one SQLite file per business.

If you're a fresh Claude session picking this up, read this whole file
before touching code. The conventions and invariants below are
load-bearing — there are landmines around money math, the connection
pool, multi-tenancy, and the Tauri capability layer.

---

## Tech stack (non-negotiable)

| Layer | Choice |
|---|---|
| Shell | **Tauri 2** (Rust) on Windows + macOS |
| Frontend | **Nuxt 4 SSG** (`ssr: false`, `nuxi generate`) |
| UI | **NuxtUI 4** (`@nuxt/ui` ^4.4) + **Tailwind v4** |
| Icons | **Lucide** via `@iconify-json/lucide`, bundled into the client (no runtime API fetches) |
| Fonts | **Inter**, **Inter Tight**, **Stack Sans Text**, **Miriam Libre**, **Amarna**, **Akt** — all bundled (UI via `@font-face`, PDF via Typst `--font-path`) |
| Lang | **TypeScript** strict |
| State | **Pinia** (composition stores) |
| Validation | **Zod** |
| Package manager | **bun** (only — `preinstall` script blocks npm/yarn/pnpm) |
| DB | **SQLite** via `tauri-plugin-sql` (sqlx 0.8 underneath) |
| PDFs | **Typst** sidecar binary (`src-tauri/binaries/typst-*.exe`) |
| Window chrome | Custom — `decorations: false` on Windows; macOS uses `titleBarStyle: "Overlay"` to keep OS-drawn traffic lights while our chrome paints behind. `app/components/TitleBar.vue` adapts per platform. |
| Testing | **Vitest** |

`bun` is **mandatory** — `bun run`, `bun add`, etc. The user runs **bash
on Windows** (Git Bash) — give shell commands accordingly.

The product is named **Sakoram** at the OS level (Tauri `productName`,
installer filename, Start menu / Dock entry, Add/Remove Programs). The
full tagline **"Sakoram — The desktop bookkeeper!"** is the in-app
identity — window title, sidebar tooltip, About modal subtitle, README
H1. Don't slip back to "Bookkeeping" / "Book Keeping" anywhere; those
were earlier names that have been retired.

---

## Pre-1.0 status

**The app is pre-production.** No real users have data on this build.
That has two practical consequences:

- **Schema redesigns are fair game.** When a refactor wants different
  columns (e.g. swapping free-text vendor fields for a `vendor_id` FK
  + `vendor_snapshot` JSON), write a migration that *drops and
  recreates* the affected tables rather than ALTER-ing into a wonky
  intermediate state. Any data on dev machines is disposable.
- **No backfill / data-preservation migrations.** Don't bend over
  backwards to keep test data working — the user explicitly opted out.
  Once we ship 1.0 this rule flips and migrations must preserve data.

This applies to the `migrations/` directory and to `SCHEMA_VERSION` in
`data_io.rs`. Every breaking schema change still bumps SCHEMA_VERSION
so backups stay version-aligned.

## Golden rules

These are invariants, not guidelines. Breaking them silently corrupts
data.

1. **Money is integer cents (minor units). Never floats.** Always store
   and compute in cents. Use `formatMoney()` (or its backward-compat
   alias `formatLKR()`) and `toCents()` from `app/lib/money.ts`.
   Banker's (half-even) rounding. Only 100-minor-unit currencies are
   supported — JPY/KRW (no decimals) and Gulf 1000-mil currencies are
   deliberately out of scope.

2. **Quantities are `quantity_milli`** — qty × 1000 stored as INTEGER.
   Supports 3 decimal places. `formatQty()` for display.

3. **Tax rates are basis points** — 18% = 1800. INTEGER. `formatRate()`
   for display.

4. **Snapshot party info on issued documents**. `client_snapshot` /
   `vendor_snapshot` / `employee_snapshot` is a JSON-serialised copy
   of the party at issue time. Do NOT join `clients` / `vendors` /
   `employees` to render an old quote / invoice / bill / payslip.

5. **Issued documents are immutable** (sent / accepted / etc.). Only
   `notes` stays editable post-issue. Never edit historical totals.
   Payslips follow the same rule — see `app/pages/payslips/[id].vue`'s
   locked-form path.

6. **Document numbering is atomic and continuous per type** — one
   ever-incrementing counter per `document_type`, NO fiscal year in the
   number (migration 0047: `QUO-2026-0004` → `QUO-0004`). Implemented as
   `INSERT ... ON CONFLICT ... DO UPDATE ... RETURNING` in
   `app/lib/numbering.ts`. Do NOT replace this with read-then-write logic
   — see "Connection pool caveat" below. The `DocumentType` union covers
   `quote | invoice | bill | voucher | payslip | credit_note | letter`.
   The issue date no longer affects the number (so converting a quote to
   an invoice just takes the next INV number; there's no year jump and no
   back-date "renumber" step). `computeFiscalYear` still exists but only
   for stamping a fiscal year on payslips (payroll grouping), not numbers.

7. **Status transitions live in the store, not free-form**. See
   `STATUS_TRANSITIONS` maps in each store. The DB also enforces via
   CHECK constraints. Keep them in sync. The FSM diagrams and derived-status
   precedence are in `docs/agents/data-model.md`.

8. **One currency per business**, picked in Company settings and stored
   on `company_settings.currency_code` as an ISO 4217 alpha code (LKR,
   USD, EUR, GBP, INR, AED, AUD, SGD — see `CURRENCIES` map in
   `app/lib/money.ts`). Symbol/locale derives from the code. No FX
   conversion, no per-document override. The settings store keeps the
   formatter cache in sync via `setActiveCurrency()` after every load.
   Fiscal year defaults to April→March (Sri Lanka government FY).

9. **Dates are ISO `YYYY-MM-DD` strings everywhere** — DB columns,
   Pinia state, PDF JSON payloads, function args. Conversion to
   `CalendarDate` is hidden inside `app/components/DateField.vue`
   (which now also accepts optional `min-value` / `max-value` ISO
   strings — used to constrain the period / pay-date pickers on
   payslips and the voucher date when recording a salary payment).

---

## Connection pool caveat (READ THIS)

`tauri-plugin-sql` uses a **connection pool**. Implications:

- **You cannot run multi-statement transactions from JS.** A `BEGIN
  IMMEDIATE` on one pool connection followed by an `INSERT` on another
  yields `SQLITE_BUSY` ("database is locked").
- Every operation must be **a single SQL statement** to be atomic.
- Multi-step writes (e.g. "delete all line rows, then insert new ones")
  run as **sequential auto-commits**. Acceptable for this single-user
  app: a crash mid-write only loses unsaved edits, never issued
  documents (which are immutable).
- Cascading deletes (e.g. removing a draft) rely on `ON DELETE CASCADE`
  in the schema — not on JS orchestration.

If you need atomicity across multiple tables, write it as a single
`INSERT ... ON CONFLICT ... DO UPDATE ... RETURNING` or move the logic
into a Rust `#[tauri::command]`.

---

## Where the rest lives

This file holds what every task needs. Area detail sits behind these
pointers — read the matching doc **before** editing in that area:

- **PDF rendering & the page designer** — Typst templates, `app/lib/*-pdf.ts`
  builders, `page-settings.ts`, `page-design*.ts`, `design-*.ts` /
  `designer-*.ts`, the designer window (`/designer`,
  `PageDesignerCanvas`), `/settings/pdf`, live preview →
  `docs/agents/pdf-rendering.md` (and "The page designer window" in
  `docs/agents/architecture.md`)
- **Tenancy & encryption** — business folders, `tenants.rs`, `vault*.rs`,
  `data_io.rs` export/import, the tenants store, welcome / unlock /
  Businesses / Security pages → `docs/agents/tenancy-and-encryption.md`
- **Google Drive backup** — Rust or frontend side →
  `src-tauri/src/drive/CLAUDE.md`
- **Data model** — what a table / column means, status FSMs, derived
  statuses → `docs/agents/data-model.md`
- **Migration history** — why a column exists, what each migration did →
  `src-tauri/migrations/CLAUDE.md`
- **List pages** — filter strip, `ResizableDataTable`, server pagination,
  derived-status lists → `docs/agents/list-pages.md`
- **Codebase map** — where a file lives and what it does, data flows,
  sidebar structure, Ctrl+K search, Tauri capabilities → `docs/agents/architecture.md`
- **Design rationale** — why the titlebar / zoom / fonts / icons / help
  topics / UI tokens / theme work the way they do → `docs/agents/decisions.md`
- **Feature history** — how a shipped feature works, the roadmap and the
  2026-09 books audit → `docs/agents/feature-notes.md`

---

## Multi-tenancy & encryption — the must-know rules

Each business is a **portable folder the user picks the location of**
(`business.json` marker, `business.db`, `attachments/`, `logos/`,
`stationery/`, and `business.db.enc` + `business.vault.json` when
encrypted). Only `tenants.json` (the registry) and `backup.json` live in
`%APPDATA%\com.sakoram.billing\`. Full layout, lifecycle and the vault
model: `docs/agents/tenancy-and-encryption.md`.

- **Switch tenants by hard reload**: `tenants.activate(id)` then
  `window.location.assign("/")`. That wipes every Pinia store; never
  `$reset()` stores by hand.
- **File ops on a business folder go through a Rust command**, never the
  fs plugin — its scopes are `$APPDATA` / `$APPLOCALDATA` / `$HOME`, and a
  business folder can be on any drive.
- **Call `resetDbCache()` (closes the sql pool) before any op that renames
  or re-encrypts `.db`** — Windows can't move an open file.
- **`ensure_tenant_db` only runs for an unlocked tenant.** On an
  encrypted-and-locked one it would create an EMPTY plaintext DB; gate on
  `tenant_lock_state`.
- **A new absolute-path column must be added to `relocate_stored_paths`**
  (tenants.rs), or a moved folder breaks it.
- **`safe_folder_name` (Rust) and `app/lib/safe-folder-name.ts` stay
  rule-for-rule identical.**

---

## Google Drive backup — summary

Optional, user-initiated disaster recovery to the user's own Drive: one-way
push, explicit restore, no sync. It is the only network feature. Keep it
off the window-close path, keep the refresh token in the keychain only, and
treat the `DRIVE_*` error codes as an API shared with
`app/lib/drive-errors.ts`. Everything else — module map, Drive layout,
OAuth scopes, landmines — is in `src-tauri/src/drive/CLAUDE.md`.

---

## Free app — no licensing, one Terms gate

**The app is free (since v0.130.0): no tiers, no trial, no feature gating.**
The licensing engine was neutered in v0.130.0 and **deleted in v0.164.1**:
`license.rs` and its three Tauri commands, the `mint_license` CLI and
`scripts/mint-license.sh`, the `ed25519-dalek` / `machine-uid` crates,
`app/lib/licensing.ts`, the license store, `<FeatureLock>` / `<UpgradeButton>`,
nav lock badges, the `New*Modal` `/upgrade` redirects, and the
`entitledToTemplates` flag on the PDF builders (`resolveTemplateKey(stored)`
now takes only the stored key). Don't reintroduce a gate: every feature is
available to everyone. A stale `license.json` may still sit in `app_data_dir`
on dev machines from old builds; nothing reads it.

**First-run Terms gate** is the only pre-use wall.
`app/lib/terms.ts` (`TERMS_VERSION` + `hasAcceptedTerms`) + `useTerms()`
composable store a versioned acceptance flag in localStorage
(`sakoram.terms.acceptedVersion`, per-machine). `tenant.global.ts` redirects
to `/terms` until accepted; the Terms are re-readable via the About modal.
The disclaimer is a liability/as-is/backup-your-own-data notice — bump
`TERMS_VERSION` to force everyone to re-accept after a material copy change.

The historical commercial 3-tier design (Basic / Plus / Premium, offline
Ed25519 keys, 30-day trial) is preserved only as a record in
`docs/superpowers/{specs,plans}/2026-06-04-licensing-tiers.*`.

---

## Setup, build, and dev commands

```bash
# First-time setup
bun install                              # bun is required (preinstall hook blocks others)

# Dev (Rust + Vite + Webview, hot reload)
bun run tauri:dev                        # background process; closes the window → exits
                                         # dev server runs on port 4004 (see gotcha below)

# Frontend-only
bun run dev                              # nuxt dev (no Tauri shell)

# Quality gates
bun run lint                             # eslint --fix
bun run test                             # vitest run
bun run verify:sql                       # applies all migrations to an in-memory
                                         # SQLite DB and runs the REAL shipped
                                         # query strings (see scripts/verify-derived-sql.ts).
                                         # Guards the derived-balance copies — vitest
                                         # can't, it only sees query strings.
bun run verify:pdf                       # renders every PDF template through the
                                         # bundled Typst sidecar with payloads from the
                                         # REAL builders and compares sha256 against
                                         # scripts/pdf-render-baselines.json. --update
                                         # re-captures (only after looking: --keep <dir>
                                         # writes the PDFs + a PNG per page; --only
                                         # <text> renders just matching cases,
                                         # never with --update). Also
                                         # checks "Page N of M" on every multi-page
                                         # case. Needs the sidecar in
                                         # src-tauri/binaries or SAKORAM_TYPST_BIN.

# Production build
bun run tauri:build                      # outputs MSI + NSIS installers under
                                         # src-tauri/target/release/bundle/
bun run tauri:build:debug                # faster, with debug symbols
```

Installers land at `src-tauri/target/release/bundle/{msi,nsis}/`.

The build is **unsigned** — Windows SmartScreen will warn on first run.
Code-signing requires a CA cert (~$200–400/year), out of scope.

### Common gotchas

- **`.nuxt` directory missing or stale**: `rm -rf .nuxt && bunx nuxi prepare`.
- **Desktop only — there are no mobile targets.** The project was scaffolded from
  the Nuxtor template, which shipped `src-tauri/gen/{android,apple}` (package id
  `com.nicolaspadari.nuxtor`) and `tauri:*:ios|android` scripts; both were removed
  in v0.160.2. If a mobile build is ever wanted, regenerate them with
  `tauri android init` / `tauri ios init` so they pick up `com.sakoram.billing`.
- **Source licence: GPL-3.0-only, copyright Gravitide** (a registered Sri Lankan
  company; contact `hello@gravitide.com`) — relicensed from MIT in v0.160.2 so
  nobody can ship a closed or rebranded paid fork. `LICENSE` is the VERBATIM GPL
  text (GitHub detects it; never edit it, including the `<year>` placeholders in
  its own appendix). The project's copyright + no-warranty statement, and every
  third-party notice, live in `NOTICE.md` — including the **Nuxtor template's
  MIT notice, which MIT requires us to keep; do not remove it**. `TRADEMARKS.md`
  reserves the Sakoram name + logos (the GPL covers code, not brand). The About
  modal carries the GPL's "Appropriate Legal Notices" — never reintroduce "All
  rights reserved". A NEW dependency must be GPL-3-compatible: permissive,
  MPL-2.0, LGPL and Apache-2.0 are fine; GPL-2.0-only, SSPL, BUSL and
  "non-commercial" licences are not. (The app itself has no product licence
  keys — see "Free app — no licensing, one Terms gate".)
- **The release pipeline is a security boundary (public repo, since v0.160.4).**
  The two release workflows build with secrets and publish installers people
  run, so: triggers stay `push: tags` + `workflow_dispatch` — NEVER add
  `pull_request_target` / `workflow_run` / `issue_comment` (they run with
  secrets on a stranger's code; a plain fork PR gets none). The build job runs
  in the protected **`release` environment** — a maintainer must approve each
  run, and the Google secrets are ENVIRONMENT secrets, not repository ones, so
  a new workflow can't read them. Every action is pinned to a full commit SHA
  with the version in a trailing comment (`.github/dependabot.yml` proposes
  bumps; `dtolnay/rust-toolchain` is pinned to a commit of its `stable` branch,
  hence the explicit `toolchain: stable`). Repository rulesets protect `main`
  (PR required, no force-push, no delete) and `v*` tags (only admins create /
  move / delete them — so the manual-dispatch "create tag" step only works for
  a tag that already exists; push the tag yourself). Workflow token default is
  `permissions: {}`. Treat any outside PR touching `.github/`, `build.rs`,
  `scripts/`, `package.json` scripts or dependencies as security-sensitive —
  it cannot read secrets as a PR, but it runs inside the next tagged build.
  Vulnerability reports: `SECURITY.md` + GitHub private reporting.
- **Tauri capability changes** require a Rust rebuild (capabilities are
  baked in at compile time).
- **Tauri/JS plugin version mismatch** errors on `tauri:build`: the
  Rust crate and JS package must match on **major.minor**. If `tauri`
  bumps, `@tauri-apps/api` must follow.
- **Browser-testing a DB-free component** (no Tauri shell): plain
  `bun run dev` crashes at boot (window-title plugin calls Tauri APIs;
  tenant guard redirects everything). Recipe: temporarily add
  `if (!("__TAURI_INTERNALS__" in window)) return;` at the top of
  `app/plugins/window-title.client.ts`, early-return your scratch route in
  `app/middleware/tenant.global.ts`, drop a throwaway page under
  `app/pages/`, and hit it on the dev server (port 4004 — already running
  when `tauri:dev` is up, HMR picks the edits up). Revert all three after.
  Any page can need two more guards: `BackupReminderBanner` (default layout)
  and `TitleBar` (every layout) call `drive.ensureLoaded()` on mount, whose
  Tauri `listen()` throws `reading 'transformCallback'` with no shell and
  500s the whole page.
- **Background dev server exit code 255** = user closed the window. Not
  an error.
- **Dev server port lives in `scripts/tauri-dev.ts`, not `tauri.conf.json`.**
  `bun run tauri:dev` runs that script, which takes `DEFAULT_PORT` (4004),
  finds the next free port from there, and spawns `tauri dev` with a
  `--config` that overrides `build.devUrl` + `beforeDevCommand`
  (`bun run dev --port N`). So editing `tauri.conf.json`'s `devUrl` or
  `nuxt.config.ts`'s `devServer.port` alone has **no effect** on
  `tauri:dev` — change `DEFAULT_PORT`. (Those two configs only drive the
  standalone `tauri dev` / `bun run dev` paths, kept in sync at 4004.)
- **Page must have a single root node.** Vue/Nuxt warn loudly if a page
  has a leading template comment outside the root `<div>` — and the
  symptom on subsequent navigations is a blank/empty page after route
  transitions. Comments must live *inside* the root.
- **`cargo check`/`cargo test` "Blocking waiting for file lock on build
  directory"** = `tauri:dev` is already running; just wait. While it holds the
  lock, rust-analyzer may not auto-update `Cargo.lock` on a version bump — edit
  the `sakoram_billing` version line directly.
- **TS-server flags `.vue` imports in `app/help/index.ts` as "Cannot find
  module"** — false positive (Vue SFC resolution); `bun run lint` / the build
  are the source of truth.

---

## Known landmines

PDF / Typst / page design landmines are in `docs/agents/pdf-rendering.md`.

- **Don't `await` Pinia state assignments inside the store's setup** —
  the store hasn't returned yet, so dependent stores see undefined.
  Use `onMounted` or method calls.
- **Navigating away does NOT reset page state — `app.vue` renders
  `<NuxtPage keepalive>`.** The component is cached, not unmounted, so every
  `ref` survives and comes back the next time the page activates. Any handler
  that ends in `router.replace(...)` must explicitly clear what it set;
  relying on unmount is a bug. This shipped twice: the payslip and credit-note
  delete handlers left `confirmDelete = true` and `busy = true` on the success
  path, so the confirm dialog reopened — Delete button spinning — on the next
  document the user viewed. The other five detail pages were unaffected only
  because they close the dialog before awaiting. Reset in a `finally`, and
  remember this applies to any long-lived flag (modals, loading, wizard step),
  not just delete.
- **Keep-alive has THREE more faces — know how pages are keyed.** Nuxt keys a
  cached page on its PATH with params substituted, NOT the query. So
  `/invoices/12` and `/invoices/13` are separate instances (reading
  `route.params.id` once in setup is fine), while `/invoices` and
  `/invoices?new=1` — and `/vouchers/new?invoice=1` visited twice — are the
  SAME instance whose `setup()` / `onMounted` already ran. Use the shared tools:
  - **`useQueryTrigger`** for one-shot `?new=1` shortcuts. Never read a
    trigger query in `onMounted` — it fires once per session, then the
    shortcut silently does nothing and the param sticks in the URL. It is a
    WATCH, not `onActivated` (the query isn't reliably settled at activation —
    see the note in `vouchers/new.vue`). Consume a param after applying it, or
    an unchanged value never re-fires (`/payslips?employee=` does this by hand).
  - **`useRehydrateOnActivate`** on every detail page. Without it a document
    issued/archived/deleted elsewhere renders its stale cached copy, and Back
    after Delete resurrects the row. It skips while dirty to preserve edits —
    which is exactly why Golden Rule #5 is ALSO enforced in the stores
    (`assertEditable` in `app/lib/document-guards.ts`): a stale "draft" page
    must not be able to save over an issued document.
  - **A `/new` route is one cached instance.** After a successful create,
    reset the form BEFORE/after navigating away (`BLANK_FORM` on the
    address-book pages, `applyPrefill()` on `/vouchers/new`), or the next
    "New" reopens pre-filled with the save bar up — one click from a duplicate.
  List pages must also refresh their header stats in `onActivated`
  (`useServerTable` only refetches the rows), and a redirect-only page must use
  `definePageMeta({ redirect })`, not `router.replace()` in setup.
- **Invoice balance is computed in SEVEN places and they must move together.**
  `total − receipts − issued credit notes`, floored at zero, lives in:
  1. `deriveInvoiceStatus` / `balanceCentsFor` — the pure TS path
  2. `invoiceDerivedFrom()` in `app/lib/derived-status.ts` — the mirrored SQL
     for server-paginated lists (its header comment states the mirror rule)
  3. `getInvoiceKpis()` in `app/lib/dashboard-data.ts` — a hand-rolled query
     that aggregates server-side in one round trip
  4. `buildCustomerStatementPdfPayload` in `app/lib/statement-pdf.ts` — takes
     `paidCentsFor` / `creditedCentsFor` injected and does its own arithmetic
  5. `buildInvoicePdfPayload` in `app/lib/invoice-pdf.ts` — takes `paidCents` +
     `creditedCents`; `paid-block` in `common.typ` prints a Credited row
  6. `fetchInvoiceEvents` in `app/composables/useCalendarEvents.ts` (SQL) +
     `buildInvoiceEvent` in `app/lib/calendar-events.ts`
  7. `/vouchers/new` — Remaining + the overpayment warning
  Only 1 routes through `balanceCentsFor`. Copies 3–4 were missed when credit
  notes were first wired in, and 5–7 were missed AGAIN by that fix — a fully
  credited invoice went to the client as a PDF showing its whole total due.
  The symptom of drift is two surfaces disagreeing about one invoice.
  Copy 1 reads the credit notes STORE, so a page that calls `balanceCentsFor` /
  `derivedStatus` on invoices must also `ensureLoaded()` credit notes (and
  vouchers). The dashboard, `/vouchers/[id]` and `/quotes/[id]` didn't until
  v0.177.0, and counted credited invoices as owed. `/invoices/[id]` had an
  eighth copy (`total − paid`) until v0.178.0 that kept offering "Record
  payment" on a credited invoice. Never subtract on a page; ask the store.
  **`bun run verify:sql` is the guard** for the SQL copies: it runs the real
  query strings (dashboard, calendar, and the lifecycle-guard counts, each read
  out of its source file so it can't drift from what's asserted) against a real
  SQLite DB built from the migrations. Run it after touching any of them.
- **An issued credit note PINS its invoice.** Cancel, revert-to-draft, the
  universal delete, and quote revert-conversion all go through
  `invoices.assertMutable` (→ `invoiceMutationBlocker`), which counts receipts
  AND issued linked credit notes via direct SQL. `credit_notes.source_invoice_id`
  is `ON DELETE SET NULL`, so deleting the invoice would otherwise silently turn
  the note into an UNAPPLIED client credit that nets off unrelated invoices;
  cancelling it would leave the note reversing income + VAT that was never
  recognised. Cancel or un-issue the credit note first.
- **Never throw `createError({ fatal: true })` from a page's setup.** Swapping
  in `error.vue` while the page is still loading crashes Vue's unmount and
  leaves a blank window. A plain 404 is right: `missing-record.client.ts`
  catches it and goes to the list. Without that plugin the PREVIOUS document
  stayed on screen under the new address, Delete button included.
- **Letter references use `advanceDocumentCounter` / `allocateNextFreeReference`,
  never `allocateSpecificDocumentNumber`.** Letters are non-unique by design, and
  the uniqueness pre-check caused a permanent stall: a letter hand-numbered
  ahead made every later suggestion collide, the throw was swallowed, and the
  counter never moved. Every OTHER document type must keep the checking path.
- **Frozen payroll figures stay frozen on screen too.** `PayslipLineEditor`
  takes `frozenEmployer`; on an issued payslip pass the row's
  `epf_employer_cents` / `etf_cents` rather than letting it recompute from the
  live settings rates, or a rate change rewrites history on screen only.
- **SQLite `date('now')` is UTC.** Compare due dates against
  `date('now', 'localtime')` (or an inlined local ISO date, as the
  `xDerivedFrom(today)` builders do). Plain `date('now')` made the dashboard
  overdue counts disagree with every other surface for 5.5 hours a day.
- **VAT-inclusive totals are not all representable.** Bundle documents store a
  NET subtotal + rate and derive tax (`bundleTaxCents`, banker's rounding — use
  it, never `Math.round`). `gross = net + round(net × rate)` skips values: at
  18%, ~15% of cent amounts (Rs 100.00 among them) have no net that produces
  them. `splitInclusiveTotal` already lands on the nearest one and returns
  `exact: false`; the pages surface that as a note under the field. Do not try
  to "fix" the one-cent drift arithmetically — brute force shows every drifting
  total is unreachable. Exact inclusive totals need the gross (or tax)
  persisted independently, which is a schema change.
- **Don't add `BEGIN`/`COMMIT` from JS.** See "Connection pool caveat".
- **Don't change `com.sakoram.billing` bundle identifier** — orphans
  user data.
- **Don't change `productName`** lightly — installer filenames change
  + a Windows-installed previous version won't auto-replace. The
  current value is `"Sakoram"` (one word, no tagline). Earlier dev
  builds shipped as `"Sakoram Bookkeeping"`; users who installed
  those have to uninstall the old entry manually since Add/Remove
  Programs keys off the productName.
- **Don't rename `_sqlx_migrations`** — would fail to detect already-
  applied migrations on legacy DBs.
- **Don't `Database.load()` a tenant URL before
  `ensure_tenant_db(id)`** — migrations need to run first.
- **Don't hand-build Windows paths with `${a}\\${b}`** for fs commands.
  Tauri's scope matcher is picky. Use `join()` from
  `@tauri-apps/api/path`.
- **Don't put `font-family` on a layout `<div>`** — overlays teleport
  to `<body>` and miss it. Set `--font-sans` on `:root` instead.
- **A new migration file isn't enough** — the SQL is `include_str!`'d
  into the `MIGRATIONS` array in `src-tauri/src/tenants.rs`. Drop a new
  `0019_*.sql` into `migrations/` and forget to add it to that array
  and the migration silently never runs. Bump `SCHEMA_VERSION` in
  `src-tauri/src/data_io.rs` too — and if the migration adds a table
  the user will want exported, append it to the `TABLES` list in the
  same file.
- **Don't expose new Tauri commands without registering them** in
  `src-tauri/src/lib.rs` `invoke_handler!`. The error message ("command X
  not allowed") looks like a permissions issue but is just a missing
  registration.
- **A second `src/bin/*.rs` binary breaks `tauri dev`** unless
  `default-run = "sakoram_billing"` is set in `Cargo.toml` `[package]` —
  `tauri dev` runs `cargo run`, which is ambiguous with >1 binary. There is
  no helper binary today (the old `mint_license` CLI was deleted in
  v0.164.1), but `default-run` stays pinned so adding one is safe.
  `cargo build` / `cargo test` pass either way; only `cargo run` /
  `tauri dev` surface it (error: "could not determine which binary to run").
- **Before merging any old/leftover branch, diff it against main**
  (`git diff --stat main..<branch>`). Two abandoned early-project branches
  (`docs/per-business-encryption-spec`, `style/appearance-2col`) predate most
  of the codebase and would DELETE thousands of lines (license / vault /
  reports) if merged. Don't merge a branch you didn't create this session
  without checking the diff.
- **The `bun run dev` script** runs Nuxt only — no Tauri shell, so
  Tauri-specific APIs (fs, dialog, invoke) will fail. Always use
  `tauri:dev` for full app testing.
- **UModal slot is `#body`, not `#content`.** Putting body content in
  a `#content` slot eats the sibling `#footer` and the dialog renders
  with no buttons — confusing failure mode.
- **Bundled `.ttf` files must be real fonts.** A saved GitHub HTML
  preview page renamed to `.ttf` will silently fall through the
  `@font-face` parser to system-ui (this happened with Miriam Libre
  before — replaced with the upstream variable file). Verify with
  `strings <file>.ttf | head` — a real TTF starts with binary table
  names like `GPOS`, `GSUB`, `OS/2`, `cmap`.
- **`tauri.conf.json` rejects unknown top-level fields.** JSON has no
  native comment syntax — don't add a `$comment` (or any other
  custom property) to `tauri.conf.json` / `tauri.<platform>.conf.json`
  to document something. Tauri's schema validator fails the build
  with `Additional properties are not allowed`. Put the explanation
  in code comments or the workflow file header instead.
- **Workflow actions must be Node-24 compatible.** GitHub deprecated
  Node 20 on Actions in June 2026. Every action in the release workflows
  is pinned to a full commit SHA of a Node-24 release (checkout v7,
  setup-bun v2.2, rust-cache v2.9, action-gh-release v3) with the version
  in a trailing comment; take bumps through the Dependabot PRs rather
  than by hand, and keep the SHA + comment pairing when you do.
- **TipTap needs a single ProseMirror copy — `nuxt.config.ts` dedupes it.**
  `@nuxt/ui` bundles its OWN TipTap at a different `prosemirror-model` version
  than the one our Letters editor uses. With both loaded, node schema identity
  differs across copies and every *structural* editor command (bullet/numbered
  lists, Enter/`splitBlock`) throws `RangeError: … multiple versions of
  prosemirror-model` while inline ops (typing, bold) still work — a confusing
  partial failure. Fix: `vite.resolve.dedupe` lists every `prosemirror-*`
  package + `@tiptap/pm`. **Don't remove that dedupe block**, and if you add a
  TipTap extension that pulls a new `prosemirror-*` package, add it to the list.
  A related symptom, `RangeError: Duplicate use of selection JSON ID gapcursor`,
  is HMR state pollution from editing TipTap files with the dev server running —
  restart the server + clear `node_modules/.cache/vite` to clear it.
- **Release workflows create the GitHub release as a DRAFT.** Publish it
  only once BOTH platforms have uploaded (macOS finishes ~15 min before
  Windows) — the website links `/releases/latest`, which resolves published
  releases only. Installers live on GitHub Releases alone; the old R2
  mirror, `publish-latest` workflow and `release-manifest.mjs` are retired.

---

## Open items

Shipped work is in git history; how each feature works is in
`docs/agents/feature-notes.md`. Still open:

- **macOS titlebar visual QA**: the overlay traffic-light layout has never
  been checked on real hardware.
- **Installer firewall rule** for the phone-upload LAN server.
- **Credit-note PDF template** (credit notes have no PDF yet).
- **Reordering lines in `PayslipLineEditor`** (`DocumentLineEditor` already
  has it).
- **A softer import schema-version gate** (per-version restore adapters).
- **More payroll features**: cumulative/YTD APIT, lump-sum tables, per-line
  PAYE-exempt flags, and per-tenant default payslip lines.
- **Code-signing the installers**: they are unsigned, so SmartScreen warns.
- **Tier 3 features**: a products catalog, a period lock, emailing invoices.
- **Left open by the 2026-09 audit**: inter-bank transfers and owner capital /
  drawings have nowhere to go (they distort cash flow + P&L), and
  `bill_categories` is flat.

Out of scope: double-entry chart of accounts, per-document currency,
inventory, time tracking.

---

## When in doubt

- Check the comment block at the top of any source file — they explain
  the *why* of decisions that aren't obvious from the code.
- For DB queries, mirror what existing stores do (`select`, `selectOne`,
  `execute` from `app/lib/db.ts`).
- For new Tauri commands, follow the pattern in `src/pdf.rs` —
  `#[tauri::command]`, `Result<T, String>`, register in `lib.rs`.
- For new stores, follow the pattern of `app/stores/clients.ts` (simple
  CRUD) or `app/stores/payslips.ts` (FSM + derived-from-vouchers).
- For new list pages, copy the shape from
  `app/pages/payslips/index.vue` — `<ResizableDataTable>` with PrimeVue
  `<Column>` children, an `itemsFor(row)` callback feeding the row
  context menu and the optional ⋯ overflow, and synthetic `_…` fields
  on each row so by-field sorting matches the rendered cell.
- For lint conformance, the project uses tabs and a fairly strict
  eslint config. `bun run lint` auto-fixes most issues.
- For mount-time store loads on a detail page, use
  `store.ensureLoaded()`, NOT `store.load()`. `ensureLoaded` is the
  load-once cache (Pinia state survives navigation; tenant switch
  hard-reloads the whole page). `.load()` is for explicit refresh
  after a write — keep that path as-is. Detail pages doing `.load()`
  on mount were re-fetching hundreds of rows per click; see PR #216.

---

## Conventions for AI-authored code

The user's `~/.claude/CLAUDE.md` says:
- Use **bash on Windows 11** (Git Bash). Frame shell commands accordingly.
- **Don't add Claude Code footer** to git commit messages.
- Never push directly to `main` — always branch and open a PR.

The project itself doesn't enforce a commit-message format — match the
existing `git log` style if making commits.

**Pure, unit-testable logic goes in `app/lib/`, never in a store** —
vitest runs in node; importing a Pinia store drags in `~/lib/db` (Tauri)
and the test fails to resolve the module. Pattern: a pure `*.ts` +
`*.test.ts` in `app/lib/` (e.g. `calendar-events`, `quote-query`,
`list-query`, `derived-status`), imported by the store / composable / page.

**`ResizableDataTable`'s generic is `T extends Record<string, unknown>`** —
concrete row interfaces (QuoteRow, etc.) trip a `:rows` / `:row-actions`
typecheck error on *every* list page. Pre-existing + codebase-wide; the
gate is `bun run lint` / `bun run generate`, not `nuxi typecheck`.

**Branch workflow — every new piece of work follows this.** No
exceptions, even for one-line fixes:

1. **Sync main first.** `git checkout main && git fetch origin && git pull --ff-only`. If the pull refuses because of leftover edits from a prior merged PR (typical after `gh pr merge --squash`), stash or `git checkout --` the offending file and pull again.
2. **Branch from main.** `git checkout -b <type>/<short-slug>` (e.g. `feat/quote-date-filters`, `fix/save-button-disabled`, `chore/gitignore-tsbuildinfo`).
3. Do the work, lint, commit. Bump the version (rules below).
4. `git push -u origin <branch>` then `gh pr create …`.
5. After review, `gh pr merge <num> --squash --delete-branch`.
6. Back to step 1 for the next task — pull main again before branching.

Never start work directly on `main`, never branch off another feature
branch, and don't reuse a branch after its PR was merged (the squash
commit on remote has different content than the local branch tip).

**Don't auto-open PRs.** The user prefers to confirm before `gh pr create`
fires. Push the branch, summarise what shipped, then wait for "open the
PR" or "make a pr" before opening.

**Bump the version on every PR.** Pre-1.0, use a minor bump (`0.X.0`)
for new features and a patch bump (`0.X.Y`) for fixes / chores. Three
files must stay in sync:

- `package.json` → `version`
- `src-tauri/Cargo.toml` → `[package].version`
- `src-tauri/tauri.conf.json` → `version`

`src-tauri/Cargo.lock` picks up the new version automatically the next
time cargo runs (rust-analyzer in the editor usually does it for you);
commit it alongside the other three.

---

## Agent skills

### Issue tracker

GitHub Issues on the public `gravitide/sakoram-book-keeping-app` repo, via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: one `GLOSSARY.md` + `docs/adr/` at the repo root (created lazily by `/domain-modeling`). See `docs/agents/domain.md`.
