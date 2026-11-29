# List page conventions

> Moved out of the root `CLAUDE.md` (list view conventions). Section names it mentions —
> "Golden rules", "Connection pool caveat", "Known landmines" — are in the root file.

## List view conventions

Every list page (clients, vendors, employees, bill categories, quotes,
invoices, bills, vouchers, payslips) follows the same shape so the UX
stays consistent and each page stays small:

1. **Store** owns the data and `filtered` computed (search / status /
   date filters live here as refs the page binds to in the header).
2. **Page** renders `<ResizableDataTable :rows="…" state-key="…"
   :row-actions="itemsFor" default-sort-field="…">` with PrimeVue
   `<Column>` children for each column. ResizableDataTable is a thin
   wrapper around PrimeVue DataTable that bundles every cross-list
   piece of UX: drag-pan, sort/page localStorage persistence (per
   `state-key`), auto-fit-columns, "Fit" page-size, the right-click
   row context menu, and an optional multi-select checkbox column.
3. **Row actions** are defined as a single `itemsFor(row)` callback
   that returns grouped arrays `[[…], […]]` — rendered into both
   PrimeVue's context menu and (where present) the overflow ⋯ menu.
   Group boundaries become separators. New actions land in both
   places automatically. Pattern is on the quotes, invoices,
   payslips, employees, clients, and bill-categories lists.
4. **Filter strip** is consistent across the document lists (quotes,
   invoices, bills, vouchers, payslips):
   - Row 1: search + FK pickers (client/vendor/employee) + **Advanced**
     button (a `UPopover` hosting the date-range fields, with a small
     info-dot indicating when any date filter is active) + **Reset**.
   - Row 2 + 3 share a `grid grid-cols-1 md:grid-cols-2 items-start`
     wrapper — status chips on the left, date-preset chips on the
     right at md+; stacked at sm. `items-start` keeps each column
     flush with the top of the row when one wraps to two lines.
   - **Status chips**: multi-select. Empty set = show everything.
     Each chip's active colour matches the row's `StatusBadge` for
     visual continuity. Stored as `store.statusFilters` (array)
     with `toggleStatusFilter` / `clearStatusFilters` helpers.
   - **Date-preset chips** (Today / This week / This month / This
     year): each resolves to concrete ISO bounds at click time, so
     "This month" is always the current calendar month — no
     staleness. Clicking the active preset clears the range.
     Payslips replaces this with a month picker since the common
     payroll query is "show me April 2026".
5. **Table action bar** sits just below the header divider, above the
   table proper:
   - Left: **Auto-fit columns** button — strips persisted column
     widths and remounts the table so the browser re-measures from
     content.
   - Right: **filtered-rows summary** as a `<StatChip>` showing the
     sum of currently visible rows' totals (success/error/net split
     on vouchers). `X of Y shown` appendix appears when filters are
     narrowing the list.
6. **PrimeVue paginator** at the foot of the table, with our own
   page-size picker injected into `#paginatorend`. Options are
   **Fit (N) · 10 · 15 · 25 · 50 · 100**. "Fit" is the default for
   first-visit tables — it measures available viewport height and
   computes how many rows fit (a `FIT_SAFETY_ROWS = 2` nudge keeps
   the last row off the paginator border). Re-measures on resize and
   when the user switches into Fit. A picked numeric value persists
   per `stateKey` to localStorage and opts out of auto-sizing for
   that table.

**Sort defaults that match user expectations:** declared via
`default-sort-field` / `default-sort-order` on `<ResizableDataTable>`:
- Documents (quotes / invoices / bills): `issue_date` desc — newest first.
- Vouchers: `voucher_date` desc.
- Payslips: `period_start` desc.
- Clients / vendors / employees / categories: name (or full_name) asc.

**Snapshot-derived columns** (e.g. client name on a quote, employee
name on a payslip) are surfaced as `_client` / `_employee` / `_status`
fields on the view-model row so PrimeVue's by-field sorting matches
the visible cell, not the underlying JSON blob.

**Row click — first cell only.** ResizableDataTable's `@row-click`
emits the typed row but only when the click landed on the first
non-selection cell. Two reasons: drag-to-pan would otherwise tug on
a 5px threshold and risk an accidental nav; and the leading column
(number, name) reads as "the link" the way GitHub / GitLab tables
do. Right-click still opens the context menu on the whole row.

**Server-side pagination (opt-in, the norm for high-volume lists).**
`useServerTable` (composable) + `ResizableDataTable`'s opt-in lazy mode
(pass a `total` prop → PrimeVue lazy + `@request`) page / sort / filter /
sum in SQLite. Converted: quotes, vendors, employees, categories,
credit-notes, invoices, bills, payslips, clients. recurring-invoices /
recurring-bills stay client-mode (tiny + bulk-generate coupling).
**Converting a list:** build the WHERE from `app/lib/list-query.ts`
helpers (`likeClause` / `andClauses` / `inClause` / `eqClause` /
`rangeClause` + a `makeSortResolver` ORDER-BY allowlist), keep the store's
filter refs (cross-doc nav sets them) + add a `listFilters` computed
(the refetch dep) and a `fetchHeaderStats` / counts query, bind
`:rows :total @request`, and call `table.reload()` after in-page
mutations / New-modal close. Any list still small enough to stay
client-mode keeps `store.load()` + `:rows="store.filtered"`.

**Derived-status lists** (invoices / bills / payslips / clients) filter /
sort / sum on voucher-derived state via a subquery: `app/lib/derived-status.ts`
holds the pure `deriveX` fns (the stores' `derivedStatus` calls these —
single source of truth) + `xDerivedFrom(today)` SQL builders exposing
`_paid` / `_balance` / `_status` (`today` inlined as a literal to dodge
FROM-subquery param ordering). These pages also dropped the vouchers-store
load — the row carries `_paid` / `_balance` for the record-payment gate + PDFs.

**Legacy components** `ListPagination.vue`, `SortableTh.vue`, and
`useListView.ts` were removed in the post-PrimeVue cleanup — every
list page is on `ResizableDataTable` now.
