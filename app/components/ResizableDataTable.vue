<template>
	<div ref="tableWrap" @keydown="onKeydown" @focusin="onFocusin">
		<!-- Read out once when a row takes focus: nothing visible says a row
			answers to the keyboard. -->
		<span :id="hintId" class="sr-only">{{ keyboardHint }}</span>
		<DataTable
			:key="tableKey"
			v-model:context-menu-selection="ctxRow"
			:selection="selectable ? selection : undefined"
			:value="rows"
			:data-key="dataKey"
			striped-rows
			show-gridlines
			removable-sort
			resizable-columns
			column-resize-mode="expand"
			state-storage="local"
			:state-key="stateKey"
			paginator
			:lazy="server"
			:total-records="server ? total : undefined"
			:first="server ? first : undefined"
			:rows="effectiveRows"
			:rows-per-page-options="rowsPerPageOptions"
			current-page-report-template="{first}–{last} of {totalRecords}"
			paginator-template="FirstPageLink PrevPageLink NextPageLink LastPageLink CurrentPageReport"
			:sort-field="defaultSortField"
			:sort-order="defaultSortOrder"
			class="text-sm"
			:table-style="tableStyle"
			:context-menu="!!rowActions"
			:pt="rowPassThrough"
			@state-restore="onStateRestore"
			@page="onPage"
			@sort="onSort"
			@row-click="onRowClickInternal"
			@row-contextmenu="onRowContextMenu"
			@update:selection="(value: T[] | T | null) => emit('update:selection', Array.isArray(value) ? value : [])"
		>
			<!-- Prepend a checkbox selection column when `selectable` is on.
				PrimeVue stamps each cell with `data-p-selection-column='true'`
				so the row-click handler + CSS can identify and skip it
				when picking the "first clickable cell".

				`selectionMode="multiple"` is set on the column only, NOT
				on the parent DataTable — setting it on the DataTable
				would also enable click-anywhere-on-a-row to toggle
				selection, which fights our `@row-click → open detail`
				flow (a click on the first cell would both open AND
				tick). Column-only keeps selection scoped to the
				checkbox itself; `v-model:selection` still works the
				same way. -->
			<Column
				v-if="selectable"
				selection-mode="multiple"
				:exportable="false"
				header-style="width: 3rem"
				:style="{ width: '3rem' }"
			/>
			<!-- Pass-through: PrimeVue's `<DataTable>` discovers `<Column>`
				children from its default slot, so projecting the parent's
				default slot here works the same as nesting Columns
				directly under DataTable. -->
			<slot />

			<!-- Custom rows-per-page picker rendered at the end of the
				paginator strip. PrimeVue's built-in RowsPerPageDropdown
				only takes a number[] — we want a "Fit" option that
				auto-sizes the page to the viewport, so we drop the
				built-in dropdown from paginator-template and render our
				own here.

				Paginator strip layout reads left → right as
				`[<<] [<] [>] [>>] N–M of T  /  totals  [Fit: N rows] [auto-fit]`.

				The buttons come first in `paginator-template` (above)
				so the "N–M of T" report — whose width changes as
				the user pages through — grows / shrinks to the RIGHT
				of the buttons rather than pushing them around. Was
				the other way before; every page click visibly shifted
				the nav buttons horizontally. -->
			<template #paginatorend>
				<div class="flex items-center justify-end gap-x-4 gap-y-2 flex-wrap text-sm">
					<!-- Totals for the filtered rows, under the columns they
						add up. -->
					<div v-if="$slots.summary" class="flex items-center gap-2 flex-wrap">
						<slot name="summary" />
					</div>
					<div class="flex items-center gap-1.5">
						<USelect
							v-model="pageSizeChoice"
							:items="pageSizeOptions"
							value-key="value"
							label-key="label"
							size="sm"
							class="w-32"
							aria-label="Rows per page"
						/>
						<UButton
							size="sm"
							variant="ghost"
							color="neutral"
							icon="i-lucide-table-columns-split"
							title="Auto-fit columns"
							aria-label="Auto-fit columns"
							@click="autoFit"
						/>
					</div>
				</div>
			</template>
		</DataTable>

		<!-- Row right-click menu. Renders only when the parent supplied a
			`row-actions` callback. Same `{ label, icon, onSelect }`
			grouped-by-divider shape every list page was already using;
			we adapt to PrimeVue's `MenuItem` (`command`, `separator`)
			inside this component so callers don't need to know. -->
		<ContextMenu
			v-if="rowActions"
			ref="rowCtxMenu"
			:model="ctxItems"
			@hide="onRowMenuHide"
		>
			<template #item="{ item, props: itemProps }">
				<a
					v-if="!item.separator"
					class="flex items-center cursor-pointer text-sm select-none"
					v-bind="itemProps.action"
				>
					<UIcon
						v-if="item.icon"
						:name="item.icon"
						class="size-5 text-(--ui-text-muted) shrink-0"
					/>
					<span>{{ item.label }}</span>
				</a>
			</template>
		</ContextMenu>
	</div>
</template>

<script setup lang="ts" generic="T extends Record<string, unknown>">
	import type { DataTablePageEvent, DataTableRowClickEvent, DataTableRowContextMenuEvent, DataTableSortEvent } from "primevue/datatable";
	import type { MenuItem } from "primevue/menuitem";
	import { useDragToScroll } from "~/composables/useDragToScroll";
	import { fitRowCount, rowNavTarget } from "~/lib/table-rows";

	/**
	 * Shared wrapper around PrimeVue's `<DataTable>` that bundles every
	 * cross-list piece of UX we'd otherwise repeat on every page:
	 *
	 *  - Wrapping `<div>` + `useDragToScroll` so the body pans on
	 *    left-click-drag once columns exceed the viewport.
	 *  - LocalStorage persistence (sort / page / page-size) via PrimeVue's
	 *    `state-storage="local"` + `:state-key`, plus an opt-out for
	 *    column widths: persisted widths are stripped on every entry so
	 *    the table always opens content-fitted across `width: 100%`.
	 *    Within the session, resizes still grow the table as expected.
	 *  - Optional right-click context menu fed by a `rowActions` callback
	 *    that returns grouped `{ label, icon, onSelect }` items — same
	 *    shape every list page was already producing.
	 *
	 *  - Keyboard access to rows: Tab reaches the table once, arrows / Home /
	 *    End move, Enter opens, Space ticks, Page Up / Down turn the page,
	 *    Menu or Shift+F10 opens the row menu.
	 *
	 * Callers stay in control of column definitions (default slot) and can
	 * put filtered totals in the bottom bar (`#summary` slot). The auto-fit
	 * button lives in that bar too, so every table has it.
	 *
	 * The component is generic over the row type `T`; `@row-click` emits
	 * the typed row so callers can route to detail pages without
	 * casting.
	 */

	interface RowAction {
		label: string
		icon: string
		onSelect: () => void
	}

	interface Props {
		rows: T[]
		stateKey: string
		dataKey?: string
		rowActions?: (row: T) => RowAction[][]
		defaultSortField?: string
		defaultSortOrder?: 1 | -1
		tableStyle?: string
		rowsPerPage?: number
		rowsPerPageOptions?: number[]
		// When true, prepends a multi-select checkbox column and binds
		// PrimeVue's `:selection`/`@update:selection` through the
		// `selection` v-model. The page receives the selection array and
		// owns whatever it wants to do with it (e.g. bulk PDF on payslips).
		selectable?: boolean
		selection?: T[]
		// Initial page-size choice when no value is persisted in
		// localStorage yet (i.e. fresh visit). Defaults to "fit" — the
		// list pages want the table to auto-fill the viewport. Pages
		// where "fit" makes less sense (e.g. report drill-downs that
		// are usually short tabular extracts the user wants to scan
		// without paging) can pass a fixed number like 50 instead.
		// Once the user picks any value from the dropdown that pick
		// wins on subsequent visits — this prop is only the seed.
		defaultPageSize?: number | "fit"
		// When provided, the table runs in SERVER mode: `rows` is the
		// current page only, `total` is the full DB row count, and the
		// table emits `request` whenever the user pages or sorts (or the
		// page size changes) so the parent can fetch the next page via
		// `useServerTable`. Undefined (default, every existing caller) =
		// CLIENT mode: paginate/sort the full `rows` array in memory as
		// before. This prop is the only thing that flips the behaviour, so
		// untouched callers are byte-for-byte unchanged.
		total?: number
		/**
		 * Server mode: offset of the page the parent has loaded
		 * (`useServerTable().first`). The parent moves it on its own when a
		 * filter changes, so the table shows this one and keeps no copy.
		 */
		first?: number
	}

	const props = withDefaults(defineProps<Props>(), {
		dataKey: "id",
		rowActions: undefined,
		defaultSortField: undefined,
		defaultSortOrder: -1,
		// `width: 100%` so the table always fills its container on first
		// paint; no `min-width` floor — content drives the natural
		// width, and resize-mode="expand" still grows the table past the
		// container when the user widens a column. Pages with very wide
		// content (and that want a guaranteed scroll-region) can still
		// pass their own `:table-style="'width: 100%; min-width: 60rem'"`.
		tableStyle: "width: 100%",
		rowsPerPage: 15,
		rowsPerPageOptions: () => [10, 15, 25, 50, 100],
		selectable: false,
		selection: () => [],
		defaultPageSize: "fit",
		total: undefined
	});

	const emit = defineEmits<{
		rowClick: [row: T]
		"update:selection": [rows: T[]]
		request: [payload: { first: number, rows: number, sortField: string | null, sortOrder: 1 | -1 }]
	}>();

	// Strip persisted layout + paging state on every page entry:
	//
	//   - columnWidths / tableWidth — the table opens at the browser's
	//     content-fitted natural widths every time; `width: 100%` then
	//     stretches it across the container.
	//   - rows / first — pagination is owned by our own page-size
	//     storage at `${stateKey}:pageSize` + the effectiveRows
	//     computed below, NOT by PrimeVue's state-storage. Keeping a
	//     PrimeVue-persisted `rows` value around fights the prop:
	//     PrimeVue restores its old `rows` on mount and our
	//     `:rows="effectiveRows"` binding loses, so the dropdown can
	//     show one page size while the table paginates at another.
	//     `first` is the row offset; stripping it lands the user on
	//     page 1 on entry, which is the expected behaviour anyway.
	//
	// Runs synchronously in setup (before mount) so PrimeVue never reads
	// the stale values.
	if (typeof localStorage !== "undefined") {
		try {
			const raw = localStorage.getItem(props.stateKey);
			if (raw) {
				const state = JSON.parse(raw) as Record<string, unknown>;
				delete state.columnWidths;
				delete state.tableWidth;
				delete state.rows;
				delete state.first;
				localStorage.setItem(props.stateKey, JSON.stringify(state));
			}
		} catch {
			// Malformed state — nuke it; next render writes fresh defaults.
			localStorage.removeItem(props.stateKey);
		}
	}

	const tableWrap = ref<HTMLElement | null>(null);
	useDragToScroll(".p-datatable-table-container", tableWrap);

	// --- Page-size picker (with "Fit") ------------------------------------
	// Replaces PrimeVue's built-in RowsPerPageDropdown so we can offer a
	// "Fit" option that auto-sizes the page to whatever rows the current
	// viewport can comfortably hold. PrimeVue's :rows is driven from our
	// `effectiveRows` computed; everything else (paging buttons, current
	// page indicator) stays untouched.
	type PageSizeChoice = number | "fit";
	const pageSizeStorageKey = `${props.stateKey}:pageSize`;

	// Only an explicit numeric pick (10 / 15 / 25 / 50 / 100) is treated
	// as user intent that overrides the page's `defaultPageSize` prop.
	//
	// `"fit"` in storage is treated as "no explicit preference" — it
	// either came from a previous session where the component
	// hard-defaulted to fit (before this prop existed), or the user
	// picked fit from the dropdown on a page whose default IS fit.
	// Either way, we honor the page's current prop default for fit-shaped
	// preferences. Concretely:
	//
	//   - List pages (defaultPageSize="fit"): "fit" in storage → "fit".
	//   - Report pages (defaultPageSize=50): stale "fit" in storage → 50.
	//   - Either page type: explicit numeric pick → wins.
	const readPersisted = (): PageSizeChoice => {
		if (typeof localStorage === "undefined") return props.defaultPageSize;
		try {
			const raw = localStorage.getItem(pageSizeStorageKey);
			if (raw === null || raw === "fit") return props.defaultPageSize;
			const n = Number(raw);
			return Number.isFinite(n) && n > 0 ? n : props.defaultPageSize;
		} catch {
			return props.defaultPageSize;
		}
	};

	const pageSizeChoice = ref<PageSizeChoice>(readPersisted());

	watch(pageSizeChoice, (v) => {
		if (typeof localStorage === "undefined") return;
		try {
			localStorage.setItem(pageSizeStorageKey, String(v));
		} catch { /* quota / disabled storage — ignore */ }
	});

	// `fitCount` is the number of rows the page can hold without scrolling.
	// Measured from the real table, never from pixel constants: row height
	// follows the UI zoom and font, and the old constants left two rows of
	// empty space on every list.
	const fitCount = ref<number>(props.rowsPerPage);

	// Space kept clear under the table when it isn't on a page (a picker in a
	// modal, whose own footer and margin we can't measure from here).
	const MODAL_BELOW_PX = 96;
	// Cap for what counts as "padding under the table". More than this is other
	// content, which is expected to scroll.
	const MAX_BELOW_PX = 64;

	// Table top at the last measurement, in page coordinates.
	let fittedTop: number | null = null;

	const scrollAreaOf = (wrap: HTMLElement) => wrap.closest("main");
	const tableTopIn = (wrap: HTMLElement): number => {
		const area = scrollAreaOf(wrap);
		const top = wrap.getBoundingClientRect().top;
		return area ? top - area.getBoundingClientRect().top + area.scrollTop : top;
	};

	const recomputeFit = () => {
		const wrap = tableWrap.value;
		const body = wrap?.querySelector(".p-datatable-tbody");
		if (!wrap || !body) return;
		const rows = bodyRows();
		if (rows.length === 0) return;

		const area = scrollAreaOf(wrap);
		const content = area?.firstElementChild;
		const wrapRect = wrap.getBoundingClientRect();
		const below = content
			? Math.min(MAX_BELOW_PX, Math.max(0, content.getBoundingClientRect().bottom - wrapRect.bottom))
			: MODAL_BELOW_PX;

		fittedTop = tableTopIn(wrap);
		fitCount.value = fitRowCount({
			areaHeight: area ? area.clientHeight : window.innerHeight,
			tableTop: fittedTop,
			chromeHeight: wrapRect.height - body.getBoundingClientRect().height,
			belowHeight: below,
			rowHeight: Math.max(...rows.map((r) => r.getBoundingClientRect().height))
		});
	};

	// Something above the table can change height after mount: the backup
	// banner appears once Drive status loads. Refit only when the table itself
	// MOVED, never because its own rows changed — refitting sends a server-mode
	// table back to page 1. Skipped while rows are ticked for the same reason:
	// ticking one shows a bar above the table.
	let layoutObserver: ResizeObserver | null = null;
	const refitIfMoved = () => {
		const wrap = tableWrap.value;
		if (!wrap || fittedTop === null || props.selection.length > 0) return;
		if (Math.abs(tableTopIn(wrap) - fittedTop) >= 1) recomputeFit();
	};

	const effectiveRows = computed<number>(() =>
		pageSizeChoice.value === "fit" ? fitCount.value : pageSizeChoice.value
	);

	// --- Server (lazy) mode -----------------------------------------------
	// Opt-in via the `total` prop: the parent owns the data through
	// useServerTable and we just surface PrimeVue's page/sort events as a
	// single normalised `request`. Everything below is a no-op in client mode.
	const server = computed(() => props.total !== undefined);

	// The sort the header arrow shows. Kept here because most requests don't
	// come from a sort: paging or a refit used to fall back to the default
	// sort, so the arrow said one thing and the rows another.
	const sortField = ref<string | null>(null);
	const sortOrder = ref<1 | -1>(-1);

	function emitRequest(first: number) {
		emit("request", {
			first,
			rows: effectiveRows.value,
			sortField: sortField.value ?? props.defaultSortField ?? null,
			sortOrder: sortField.value ? sortOrder.value : props.defaultSortOrder
		});
	}

	// PrimeVue restores the saved sort into its own header without emitting
	// `sort`, and the parent has already fetched page 1 in the default order.
	function onStateRestore(state: { sortField?: unknown, sortOrder?: unknown }) {
		if (typeof state?.sortField !== "string") return;
		sortField.value = state.sortField;
		sortOrder.value = state.sortOrder === 1 ? 1 : -1;
		const isDefault = sortField.value === props.defaultSortField && sortOrder.value === props.defaultSortOrder;
		if (server.value && !isDefault) emitRequest(0);
	}

	function onPage(e: DataTablePageEvent) {
		if (server.value) {
			emitRequest(e.first);
			return;
		}
		nextTick(settleFocus);
	}
	function onSort(e: DataTableSortEvent) {
		// A sort always returns to page 1. `sortField` can be a getter fn in
		// PrimeVue's typings — we only ever pass string field names, so coerce.
		sortField.value = typeof e.sortField === "string" ? e.sortField : null;
		sortOrder.value = e.sortOrder === 1 ? 1 : -1;
		if (server.value) emitRequest(0);
	}

	// Our custom page-size picker drives `:rows` directly; PrimeVue doesn't
	// emit @page for a programmatic rows change, so in server mode we must
	// re-request (reset to page 1) when the effective page size changes. This
	// also fires once shortly after mount when `fitCount` resolves from the
	// viewport, syncing the server page size to the fitted row count — the
	// parent's `useServerTable` already did the very first fetch eagerly.
	watch(effectiveRows, (n, old) => {
		if (server.value && n !== old) emitRequest(0);
	});

	// Build the dropdown options. The "Fit" entry shows the resolved
	// count so the user can see what the auto-sizing arrived at.
	const pageSizeOptions = computed<{ label: string, value: PageSizeChoice }[]>(() => {
		const fitLabel = `Fit: ${fitCount.value} rows`;
		return [
			{ label: fitLabel, value: "fit" },
			...props.rowsPerPageOptions.map((n) => ({ label: `${n} rows`, value: n }))
		];
	});

	// Listen for resizes only while this table is actually ON SCREEN.
	//
	// List pages are kept alive, so onBeforeUnmount never fires for them: the
	// listener used to outlive every visited list. On a window resize each
	// cached (detached) table measured `getBoundingClientRect().top === 0`,
	// inflated its Fit row count, and — in server mode — emitted a `request`,
	// so visiting four lists then resizing fired four background page fetches
	// and left Fit over-estimated on return.
	//
	// onActivated also fires on first mount inside <KeepAlive>; adding the same
	// function reference twice is a no-op, so both hooks can attach. onMounted
	// stays for tables rendered outside a kept-alive page.
	const attachResize = () => {
		window.addEventListener("resize", recomputeFit);
		const content = tableWrap.value?.closest("main")?.firstElementChild;
		if (content && !layoutObserver) {
			layoutObserver = new ResizeObserver(refitIfMoved);
			layoutObserver.observe(content);
		}
		// The window may have been resized while this page was cached.
		nextTick(recomputeFit);
	};
	const detachResize = () => {
		window.removeEventListener("resize", recomputeFit);
		layoutObserver?.disconnect();
		layoutObserver = null;
	};
	onMounted(attachResize);
	onActivated(attachResize);
	onDeactivated(detachResize);
	onBeforeUnmount(detachResize);

	// When the user switches to "Fit" from a fixed number, recompute
	// straight away so the table doesn't stay at the old size for a beat.
	watch(pageSizeChoice, (v) => {
		if (v === "fit") recomputeFit();
	});

	// `tableKey` forces a DataTable remount when `autoFit()` is called,
	// which lets the browser re-measure content widths from scratch
	// without a full page reload. The remount goes back to the default sort
	// on page 1, so a server-mode parent has to be told.
	const tableKey = ref(0);
	function autoFit() {
		if (typeof localStorage !== "undefined") {
			localStorage.removeItem(props.stateKey);
		}
		sortField.value = null;
		tableKey.value++;
		if (server.value) emitRequest(0);
	}

	// --- Keyboard access to rows --------------------------------------------
	// One row at a time is in the tab order (a "roving tabindex"), so Tab steps
	// over the table instead of through every row. Keys act by clicking the
	// same elements a mouse would, so there is one path for opening a row and
	// one for ticking it.
	const hintId = useId();
	const keyboardHint = computed(() => [
		"Enter to open, arrow keys to move between rows",
		props.selectable ? "Space to select" : "",
		props.rowActions ? "Shift F10 for more actions" : ""
	].filter(Boolean).join(", "));

	const activeRow = ref(0);
	// PrimeVue gives every row tabindex -1 unless its own row selection is on,
	// which would make a click anywhere on a row select it.
	const rowPassThrough = {
		bodyRow: ({ context }: { context: { index: number } }) => ({
			tabindex: context.index === activeRow.value ? 0 : -1,
			"aria-describedby": hintId
		})
	};

	function bodyRows(): HTMLElement[] {
		return [...(tableWrap.value?.querySelectorAll<HTMLElement>(".p-datatable-tbody > tr[data-p-index]") ?? [])];
	}
	function focusRow(index: number) {
		const row = bodyRows()[index];
		if (!row) return;
		activeRow.value = index;
		row.focus();
	}
	const rowIndexOf = (target: EventTarget | null): number =>
		target instanceof HTMLElement && target.matches("tr") ? bodyRows().indexOf(target) : -1;

	// Clicking a row, or tabbing into its checkbox, moves the tab stop there.
	function onFocusin(e: FocusEvent) {
		const row = (e.target as HTMLElement | null)?.closest<HTMLElement>("tr[data-p-index]");
		const index = row ? bodyRows().indexOf(row) : -1;
		if (index >= 0) activeRow.value = index;
	}

	// After the rows change: land on the first row if a page key turned the
	// page, otherwise just keep the tab stop on a row that still exists.
	let focusFirstRow = false;
	function settleFocus() {
		if (focusFirstRow) {
			focusFirstRow = false;
			focusRow(0);
		} else if (activeRow.value >= bodyRows().length) {
			activeRow.value = 0;
		}
	}
	watch(() => props.rows, settleFocus, { flush: "post" });

	// The row opened from the keyboard gets focus back when the user returns to
	// the (kept-alive) list, so they carry on from where they were.
	let returnFocus = false;
	onActivated(() => {
		if (!returnFocus) return;
		returnFocus = false;
		nextTick(() => focusRow(activeRow.value));
	});

	function onKeydown(e: KeyboardEvent) {
		// Only when the row itself has focus — a checkbox or button inside it
		// keeps its own keys. Modified keys belong to the app or the browser.
		const index = rowIndexOf(e.target);
		if (index < 0 || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
		const row = bodyRows()[index]!;

		const target = rowNavTarget(e.key, index, bodyRows().length);
		if (target !== null) {
			e.preventDefault();
			focusRow(target);
			return;
		}
		if (e.key === "Enter") {
			e.preventDefault();
			returnFocus = true;
			firstClickableCell(row)?.click();
		} else if (e.key === " ") {
			// Always swallow it, or Space scrolls the page.
			e.preventDefault();
			row.querySelector<HTMLInputElement>("td[data-p-selection-column='true'] input")?.click();
		} else if (e.key === "PageDown" || e.key === "PageUp") {
			e.preventDefault();
			const button = tableWrap.value?.querySelector<HTMLButtonElement>(
				e.key === "PageDown" ? ".p-paginator-next" : ".p-paginator-prev"
			);
			if (!button || button.disabled) return;
			focusFirstRow = true;
			button.click();
		}
	}

	// Row-click navigation is intentionally scoped to the **first body
	// cell** of each row, not the whole row. Two reasons:
	//   1. Drag-to-scroll: with the whole row clickable, even a short
	//      pan would tug on the 5px threshold and risk an accidental
	//      navigation. Limiting clicks to the first cell leaves every
	//      other cell as a clean drag surface.
	//   2. Cleaner mental model: the leading column (number, name, id)
	//      reads as the "link" the way it does on GitHub / GitLab
	//      tables — supported visually by the cursor + hover-color
	//      treatment in `main.css`.
	// Right-click still opens the context menu on the entire row via
	// `@row-contextmenu` — that handler doesn't care about cell scope.
	//
	// "First clickable cell" = the first <td> that isn't the selection column.
	// PrimeVue stamps selection cells with `data-p-selection-column="true"`,
	// so we walk past any of those.
	function firstClickableCell(row: Element): HTMLElement | null {
		return row.querySelector<HTMLElement>(":scope > td:not([data-p-selection-column='true'])");
	}

	const onRowClickInternal = (e: DataTableRowClickEvent) => {
		const target = e.originalEvent.target as HTMLElement | null;
		const cell = target?.closest("td");
		const cellRow = cell?.parentElement;
		if (!cell || !cellRow) return;
		if (cell !== firstClickableCell(cellRow)) return;
		const row = e.data as T | undefined;
		if (row) emit("rowClick", row);
	};

	// ContextMenu wiring. The DataTable's `v-model:context-menu-selection`
	// is bound to `ctxRow` so the theme-coloured focus ring lands on the
	// right-clicked row (cleared on menu hide so the highlight doesn't
	// linger).
	const rowCtxMenu = ref<{ show: (e: Event) => void } | null>(null);
	const ctxRow = ref<T | null>(null);
	const ctxItems = ref<MenuItem[]>([]);

	// The Menu key and Shift+F10 raise the same browser `contextmenu` event as a
	// right-click, aimed at the focused row, so they need no key handling.
	// Opened that way, the menu hands focus back to its row when it closes.
	let menuFromKeyboard = false;
	const onRowMenuHide = () => {
		ctxRow.value = null;
		if (!menuFromKeyboard) return;
		menuFromKeyboard = false;
		focusRow(activeRow.value);
	};

	const onRowContextMenu = (e: DataTableRowContextMenuEvent) => {
		if (!props.rowActions) return;
		const row = e.data as T | undefined;
		if (!row) return;
		menuFromKeyboard = (e.originalEvent as MouseEvent).button !== 2;
		ctxItems.value = toContextMenuItems(props.rowActions(row));
		rowCtxMenu.value?.show(e.originalEvent);
	};

	// Adapt the page's `{ label, icon, onSelect }` grouped shape into
	// PrimeVue's `MenuItem` (`command` for the handler, `{ separator: true }`
	// between groups).
	function toContextMenuItems(groups: RowAction[][]): MenuItem[] {
		const flat: MenuItem[] = [];
		groups.forEach((group, gi) => {
			if (gi > 0 && group.length > 0) flat.push({ separator: true });
			for (const item of group) {
				flat.push({ label: item.label, icon: item.icon, command: item.onSelect });
			}
		});
		return flat;
	}
</script>
