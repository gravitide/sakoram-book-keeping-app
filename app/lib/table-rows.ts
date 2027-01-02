// Pure row arithmetic behind <ResizableDataTable>: where a key press moves the
// focused row, and how many rows the "Fit" page size can show. Kept out of the
// component so both are unit-testable without a DOM.

/**
 * The row a navigation key moves to from `index`, or null when the key doesn't
 * move between rows (the caller then leaves the event alone). Stops at the
 * ends rather than wrapping: on a list, wrapping hides that you reached the end.
 */
export function rowNavTarget(key: string, index: number, count: number): number | null {
	if (count <= 0) return null;
	switch (key) {
		case "ArrowDown": return Math.min(index + 1, count - 1);
		case "ArrowUp": return Math.max(index - 1, 0);
		case "Home": return 0;
		case "End": return count - 1;
		default: return null;
	}
}

export interface FitRowMeasurements {
	/** Height of the visible scroll area the page sits in. */
	areaHeight: number
	/** Table top, measured from the top of that area with the page unscrolled. */
	tableTop: number
	/** Everything in the table that isn't a body row: header, scrollbar, paginator. */
	chromeHeight: number
	/** Padding under the table that should stay on screen (card + page). */
	belowHeight: number
	/** Height of one body row. */
	rowHeight: number
}

const MIN_FIT_ROWS = 3;
const MAX_FIT_ROWS = 200;

/** Whole rows that fit without the page needing to scroll. */
export function fitRowCount(m: FitRowMeasurements): number {
	if (!(m.rowHeight > 0)) return MIN_FIT_ROWS;
	const space = m.areaHeight - m.tableTop - m.chromeHeight - m.belowHeight;
	return Math.max(MIN_FIT_ROWS, Math.min(MAX_FIT_ROWS, Math.floor(space / m.rowHeight)));
}
