# Data model

> Moved out of the root `CLAUDE.md` (schema overview + status state machines). Section names it mentions —
> "Golden rules", "Connection pool caveat", "Known landmines" — are in the root file.

The migrations in `src-tauri/migrations/` are the source of truth for columns.

## Schema overview

See `src-tauri/migrations/` for the source of truth. High-level:

- `company_settings` — singleton (`id=1` CHECK), per-tenant. Includes
  `ui_font`, `pdf_font`, `theme_color`, `currency_code`, fiscal-year start,
  the **PDF page**: `pdf_design` (TEXT JSON, the page design: paper, safe
  area, canvas items: images / text boxes / page number / lines, each with a
  pages rule and optional `locked` (`app/lib/page-design.ts`; NULL = never
  chosen, renders the Classic template; migration 0057 replaced the old
  Stationery / header-logo / header-and-footer-text columns)),
  `pdf_paper_size`, `pdf_layout` (Document style: the title block only),
  `pdf_theme_color` (accent), and the **payroll cycle
  template**: `payroll_period_start_day`, `payroll_period_end_day`,
  `payroll_pay_day` (1–31 integers, clamped to month length at
  runtime — 31 ≡ last day of month). Resolved via
  `app/lib/payroll-cycle.ts`. Also holds **PDF protection**:
  `pdf_protect_password` (owner password; null/empty = off) and five
  `pdf_protect_{quote,invoice,bill,voucher,payslip}` 0/1 flags.
- `clients` — id, name, contact info, archived flag.
- `vendors` — same shape as `clients`. Address book for the bills side
  of the ledger.
- `employees` — payroll address book. Same identity / contact /
  archive shape as vendors plus payroll fields: `employee_number`
  (nullable, no UNIQUE), `nic`, `designation`, `joining_date`,
  `basic_salary_cents`, and a per-employee bank-payment block
  (`bank_name`, `bank_branch`, `bank_account_number`,
  `bank_account_name`).
- `bill_categories` — small managed lookup (`name` UNIQUE, `color`
  swatch name, `icon` Lucide name, archived flag). Powers
  `CategoryPicker` on the bill page.
- `document_counters` — `document_type` → `last_number` (one row per
  type, no fiscal year since migration 0047), for atomic continuous
  allocation.
- `quotes` + `quote_lines` — `pricing_mode` ∈ {bundle, itemized},
  `status` FSM, `client_snapshot` (JSON), `bank_details_snapshot`
  (JSON, frozen at issue), `converted_invoice_id` link.
- `invoices` + `invoice_lines` — clients we've billed. **No
  `paid_cents` column** — removed in migration 0014. **No
  `invoice_payments` table** — also dropped in 0014. Payments live on
  the voucher ledger; `vouchers.related_invoice_id` links each
  receipt voucher back to its invoice. The persisted `status` only
  stores the user's explicit decision (`draft` | `sent` | `cancelled`);
  the user-visible draft / sent / partial / paid / overdue state is
  **derived** in JS from the sum of linked receipt vouchers +
  `total_cents` + today vs `due_date`. See `app/stores/invoices.ts`:
  `derivedStatus()`, `paidCentsFor()`, `linkedPayments()`. Cancelling
  an invoice with recorded receipts is refused at the store level
  (`setStatus("cancelled")` throws); delete the receipt vouchers
  first.
- `credit_notes` + `credit_note_lines` — negative-invoice document for
  refunds / returns (migration 0029). Mirrors the invoice shape:
  `client_id` FK + `client_snapshot` + denormalised `client_name`,
  `project_title`, `vat_rate_basis_points`, subtotal / tax / total cents.
  `source_invoice_id` (nullable FK, ON DELETE SET NULL) links the credit
  to the invoice it settles. Status FSM `draft | issued | cancelled` —
  **only `issued` counts anywhere**. A linked issued credit note reduces
  that invoice's derived balance alongside receipt vouchers; an unlinked
  one reduces the client's total as an "unapplied credit". Reversals of
  output VAT / P&L income land in the period of the CREDIT NOTE's own
  `issue_date`, not the original invoice's. No PDF template yet.
- `business_banks` — managed list of the business's own bank accounts
  (label + bank fields + `color` swatch + `is_default` + archived,
  migrations 0023 / 0048). Replaced the single bank block that used to
  live on `company_settings`. Quotes / invoices snapshot from here into
  `bank_details_snapshot` at save time, and carry an informational
  `business_bank_id` FK; vouchers carry one too for per-bank
  reconciliation scoping. `setDefault` is a single atomic CASE-WHEN
  UPDATE. Rendered with `BankColorDot.vue` wherever a bank is named.
- `letters` — free-form rich-text correspondence on the business
  letterhead (migration 0040). No lines, no party snapshot, no money,
  and **always editable** (the issued-documents-are-immutable rule does
  not apply). `number` is a NON-UNIQUE, editable, clearable reference —
  letters are deliberately not gapless-numbered. `body_json` and
  `signature_json` hold TipTap ProseMirror documents; `pre_printed`
  (0/1) is the per-letter paper choice: 0 = the business's page design + Paper
  size like every other document, 1 = pre-printed paper, which prints NONE
  of the design's items and keeps its safe area
  (`buildPageSettings(settings, { omitItems: true })`). No per-letter margins.
- `letter_categories` — name-only managed lookup (migration 0041) behind
  the letter Category picker. The letter stores `category` as plain
  text, so archiving or deleting a category never rewrites past letters.
- `letter_signatures` — reusable rich-text sign-offs (name + `body_json`
  + `is_default`, migration 0045). Applying one COPIES its `body_json`
  into the letter's own `signature_json` — no FK, so letters stay
  self-contained. At most one `is_default` (atomic CASE-WHEN, same shape
  as `business_banks`). Shared by letters AND the quote / invoice
  "Prepared by" field via `SignaturePicker.vue`.
- `bills` + `bill_lines` — vendor bills. `vendor_id` FK → `vendors`
  with a `vendor_snapshot` JSON copy frozen at creation time;
  `category_id` FK → `bill_categories` with a `category_snapshot` JSON
  copy. **No `paid_cents` column** — removed in migration 0013.
  Payments via `vouchers.related_bill_id`. Persisted `status` is
  `open | cancelled`; user-visible unpaid / partial / paid / overdue
  state is **derived** in JS the same way invoices work. Cancelling a
  fully-paid bill is refused at the store level — payment vouchers
  must be deleted first.
- `payslips` + `payslip_lines` — per-employee, per-period pay records.
  `employee_id` FK + `employee_snapshot` (JSON, frozen at create).
  `UNIQUE (employee_id, period_start)` enforces "one payslip per
  period" at the DB level. Lines split by `kind` ∈ {earning, deduction}
  with a free-text label and integer amount — no per-line tax/qty.
  Net = Σ earnings − Σ deductions (computed and stored on the row).
  Persisted `status` is `draft | issued | cancelled`; the
  user-visible unpaid / partial / paid state is **derived** in JS
  from `vouchers.related_payslip_id` (added in migration 0017).
  Cancelling an issued payslip with linked payments is refused at
  the store level — vouchers must be deleted first. See
  `app/stores/payslips.ts`: `derivedStatus()`, `paidCentsFor()`,
  `linkedPayments()`, `canTransition()`, `setStatus()`.
- `vouchers` — money in (receipt) / money out (payment). Standalone or
  optionally linked to an invoice (`related_invoice_id`), bill
  (`related_bill_id`), or payslip (`related_payslip_id`). For all
  three, a voucher with the matching link is the **only** way money
  flow against the document is recorded — the document's "paid" /
  "balance" / status all derive from these voucher rows. The voucher
  detail page is **read-only by default**; the user clicks Edit to
  enter mutate-mode (Cancel re-hydrates from DB, Save persists +
  exits edit mode).
- `bank_statement_imports` — one row per CSV statement upload.
  business_bank_id FK + filename + imported_at + column_mapping
  (JSON, so re-imports remember the column assignment).
- `bank_statement_rows` — one row per parsed statement line.
  Signed amount_cents, optional balance, dedupe_hash (sha256 of
  date|amount|description|reference) UNIQUE per bank so re-imports
  silently skip duplicates. matched_voucher_id nullable FK to
  vouchers (SET NULL on voucher delete so statement history
  survives).
- `vouchers.business_bank_id` — explicit FK to business_banks for
  per-bank reconciliation scoping. NULL for cash vouchers.
  Backfilled to default bank for existing non-cash vouchers in
  migration 0033.
- `vouchers.reconciled_at` — ISO timestamp set when a voucher is
  matched to a statement row; cleared on unlink.
- `document_attachments` — scans / photos attached to any document
  (quote / invoice / bill / voucher). Polymorphic: keyed by
  `(document_type, document_id)`, **no FK** — so each document store's
  delete path calls `purgeDocumentAttachments()` to clear the rows +
  files. The file bytes live on disk under
  `app_data_dir/attachments/<tenant_id>/<document_type>/<document_id>/`;
  the row stores `file_path` + `filename` + `size_bytes` + `mime` +
  `source` (`local` = desktop file dialog, `phone` = LAN phone upload).
  Managed by `app/stores/document_attachments.ts`; the shared
  `AttachmentsCard.vue` renders it on every document detail page.
- `recurring_invoices` + `recurring_invoice_lines` — invoice TEMPLATES
  that the user materialises into real draft invoices on a cadence.
  Templates carry `client_id` FK + `client_snapshot` + denormalised
  `client_name`, a schedule (`frequency` ∈ weekly/monthly/quarterly/
  yearly, `start_date`, `next_issue_date`, optional `end_date`), and
  invoice defaults (`pricing_mode`, `vat_rate_basis_points`,
  `payment_terms_days`, `project_title`, `notes`, `business_bank_id`)
  cloned onto each generation. `is_paused` flips a template off
  without deleting it. `invoices_generated` + `last_generated_at`
  track materialisation history. Lines table uses a simpler shape
  than `invoice_lines` — no `unit`, no per-line computed totals
  (recomputed at generation time from the qty / unit price / VAT bp
  so a rate edit on the template flows into the next generated
  invoice cleanly). Generation is **user-initiated** —
  `useRecurringInvoicesStore.generateOne(id)` allocates an invoice
  number, inserts an `invoices` row in `draft` status, clones the
  lines with recomputed totals, advances `next_issue_date` by one
  frequency step, increments the counter. No background job, no
  Tauri command — pure sequential SQL inserts. The list page shows
  a "pending count" of templates ready to generate
  (`is_paused=0 AND next_issue_date <= today AND
  (end_date IS NULL OR next_issue_date <= end_date)`) and a
  RecurringGenerateModal lets the user bulk-confirm.
- `recurring_bills` + `recurring_bill_lines` — vendor-side mirror of
  `recurring_invoices`. Templates that materialise into real bills
  (status `unpaid`) on a user-initiated cadence. Same schedule shape
  (`frequency`, `start_date`, `next_issue_date`, optional `end_date`)
  and the same `is_paused` flag. Carries `vendor_id` FK +
  `vendor_snapshot` + denormalised `vendor_name`, plus an optional
  `category_id` FK + `category_snapshot` + the denormalised trio
  (`category_name`/`color`/`icon`) so the list page can render the
  category cell without parsing the snapshot — mirrors the bills
  table's shape post-migration 0028. Bill defaults cloned onto each
  generation: `pricing_mode`, `bundle_subtotal_cents`,
  `vat_rate_basis_points`, `payment_terms_days`, `notes`. No
  `business_bank_id` (bills don't carry one — we're paying THEM) and
  no `project_title` (vendor invoices typically don't have one). Lines
  table mirrors `recurring_invoice_lines` verbatim — no per-line
  computed totals (recomputed at generation time). Generation is
  **user-initiated** — `useRecurringBillsStore.generateOne(id)`
  allocates a bill number, inserts a `bills` row in status `open` (the
  bills store derives `unpaid` from it), clones the lines with
  recomputed totals, advances `next_issue_date` by one frequency step,
  increments `bills_generated`. Unlike recurring invoices (which
  produce drafts for review), generated bills are real liabilities the
  moment they land — the user records payment via a voucher on the
  bills page when it's actually paid. `RecurringGenerateBillsModal` is
  the bulk-confirm flow.

`PRAGMA table_info(...)` is used in `data_io.rs` to discover columns
dynamically — adding a column to a migration auto-flows into export.

---

## Status state machines

Each store has a `STATUS_TRANSITIONS` map and a `canTransition()`
predicate. The UI offers only legal transitions in dropdowns; the DB
also enforces via CHECK constraints. **If you add a state, update both
sides.**

```
quotes:    draft → sent → accepted → converted (terminal)
                       ↘ rejected | expired
                draft → rejected (cancel)
                sent | accepted | rejected | expired → draft (reopen — common
                mistake escape; sent = un-send, accepted = misclick /
                renegotiation before conversion. Quotes carry no payments,
                so nothing to guard)
                converted → draft (revertConversion() — NOT a STATUS_TRANSITIONS
                entry; a named compound op that DELETES the linked invoice and
                reopens the quote. Refused while receipt vouchers exist on the
                invoice — the confirm dialog lists them with links. v0.141.0)

invoices:  persisted: draft ↔ sent ↔ cancelled (the only user transitions)
           derived:   draft           → draft
                      sent + payments → partial | paid
                      sent + credits  → partial | credited
                      sent + due < today + balance > 0 → overdue
                      cancelled is sticky
           Derived precedence (deriveInvoiceStatus in app/lib/derived-status.ts):
                      paid       — receipts ALONE cover the total
                      credited   — receipts + issued credit notes cover it,
                                   but cash alone didn't. A mixed 40-cash /
                                   60-credit settlement lands here: the point
                                   of the state is surfacing that the invoice
                                   was not collected in full.
                      overdue    — balance > 0 and due_date < today
                      partial    — some receipts OR credit, short of total
                      sent       — nothing paid or credited
           Only `issued` credit notes count (drafts aren't real, cancelled
           are void), and only when their source_invoice_id names this
           invoice. `credited` is DERIVED — never persisted on the row.
           ("Record payment" creates a receipt voucher with
            related_invoice_id; partial/paid/overdue states fall
            out of that.) Cancel AND revert-to-draft are refused once
            any receipt voucher is linked — vouchers must be deleted
            first (the setStatus guard counts vouchers via direct SQL,
            not the maybe-unloaded vouchers store). "Revert to draft"
            is offered on sent-with-no-payments and on cancelled
            (detail header + list row menu, v0.142.0). The detail page
            also hides "Record payment" once the balance hits zero.

bills:     persisted: open ↔ cancelled (the only user transitions)
           derived:   open + payments → unpaid | partial | paid
                      open + due_date < today + balance > 0 → overdue
                      cancelled is sticky
           ("Record payment" creates a voucher with related_bill_id.)
           Cancel is refused once the bill is fully paid — payment
           vouchers must be deleted first.

payslips:  persisted: draft ↔ issued ↔ cancelled
           derived:   draft           → draft
                      issued + payments → unpaid | partial | paid
                      cancelled is sticky
           ("Record payment" creates a payment voucher with
            related_payslip_id. Cancel AND revert-to-draft are refused
            once any payment is linked — voucher must be deleted first
            (setStatus guard counts vouchers via direct SQL). "Revert
            to draft" is offered on issued-with-no-payments and on
            cancelled — detail header + list row menu, v0.142.0. The
            detail page hides Cancel in that state.)

vouchers:  no transitions; voucher_type (receipt/payment) is locked at create

Detail-page UI for transitions: each legal next-state is rendered as an
explicit button in the header (no dropdown). On the list pages, the
row context menu and overflow ⋯ menu surface the most common ones.

Date invariants enforced via DateField's min-value + a watcher that
drags the second date forward when the first moves past it:
  - quotes:    valid_until >= issue_date
  - invoices:  due_date    >= issue_date
  - bills:     due_date    >= issue_date
  - payslips:  pay_date in [period_start, period_end]
```
