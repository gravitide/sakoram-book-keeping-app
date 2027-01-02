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
   - Row 2: status chips and date-preset chips in one
     `flex flex-wrap justify-between` row, so the two groups share a
     line when they fit and the dates wrap below when they don't.
     Every chip carries `:aria-pressed`.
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
5. **The table runs edge to edge in its card** (`<UCard
   class="list-card">`, styled in `main.css`). Nothing sits between the
   filters and the column headers: the old action-bar row cost a row of
   data on every list.
6. **Bottom bar** (PrimeVue paginator): page buttons and "N–M of T" on
   the left; on the right, in `#paginatorend`:
   - the page's `#summary` slot: **filtered totals** as `<StatChip>`s
     (in/out/net on vouchers). The Total leaves cancelled documents out
     unless the user picked statuses (`liveTotalExpr` in `list-query.ts`);
   - our page-size picker: **Fit: N rows · 10 · 15 · 25 · 50 · 100**;
   - the **auto-fit columns** icon button. It belongs to the component;
     pages don't wire it up.

   "Fit" is the default. It measures the real table (row height, header,
   paginator, padding below) and `fitRowCount` in `app/lib/table-rows.ts`
   does the arithmetic. Don't go back to pixel constants: row height
   follows the UI zoom. It re-measures on window resize and when the table
   MOVES (the backup banner loads late), never because its rows changed: a
   refit sends a server-mode table back to page 1. A picked number persists
   per `stateKey` and opts out of auto-sizing.

**Column widths.** Dates, amounts and status keep their natural width.
Text columns (names, project, subject, reference) take
`class="col-fill"` plus a `:title` with the full text: they share what is
left and shorten with "…". Without it one long name pushes Balance and
Status off the right edge at 1280px. Add `col-main` to the most important
one when there are three or more.

**Dates** are shown through `formatDate` / `formatDateRange`
(`app/lib/format-date.ts`), never raw ISO. The row field stays ISO, so
sorting still works.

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

**Keyboard.** `ResizableDataTable` gives every list row access through a
roving tabindex (one tab stop for the table): arrows / Home / End move,
Enter opens, Space ticks, Page Up / Down turn the page, Menu or Shift+F10
opens the row menu. Enter and Space click the same elements a mouse would,
so a page only ever handles `@row-click` and `v-model:selection`. Returning
to a kept-alive list puts focus back on the row that was opened. PrimeVue's
own `selectionMode` on the DataTable stays off: it would make a click
anywhere on a row select it.

**Sort.** The component tracks the sort its header shows, including one
restored from localStorage, and sends it with every `@request`. PrimeVue
restores a saved sort without emitting `sort`, which used to leave the
arrow on one column and the rows in the default order.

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
`:rows :total :first @request` (`:first` keeps the page indicator right when
a filter sends the list back to page 1), and call `table.reload()` after in-page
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
