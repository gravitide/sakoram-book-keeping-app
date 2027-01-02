import { describe, expect, it } from "vitest";
import { fitRowCount, rowNavTarget } from "./table-rows";

describe("rowNavTarget", () => {
	it("moves one row at a time", () => {
		expect(rowNavTarget("ArrowDown", 2, 10)).toBe(3);
		expect(rowNavTarget("ArrowUp", 2, 10)).toBe(1);
	});

	it("stops at the ends instead of wrapping", () => {
		expect(rowNavTarget("ArrowDown", 9, 10)).toBe(9);
		expect(rowNavTarget("ArrowUp", 0, 10)).toBe(0);
	});

	it("jumps to the first and last row", () => {
		expect(rowNavTarget("Home", 5, 10)).toBe(0);
		expect(rowNavTarget("End", 5, 10)).toBe(9);
	});

	it("ignores other keys, and a table with no rows", () => {
		expect(rowNavTarget("a", 5, 10)).toBeNull();
		expect(rowNavTarget("ArrowLeft", 5, 10)).toBeNull();
		expect(rowNavTarget("ArrowDown", 0, 0)).toBeNull();
	});
});

describe("fitRowCount", () => {
	// A 600px tall area; the table starts 200px down it. Header + paginator
	// take 90px and 20px of card padding sits under the table.
	const base = { areaHeight: 600, tableTop: 200, chromeHeight: 90, belowHeight: 20, rowHeight: 37 };

	it("fills the space that is left with whole rows", () => {
		// 600 - 200 - 90 - 20 = 290 → 7 rows of 37 (259), not 8 (296).
		expect(fitRowCount(base)).toBe(7);
	});

	it("uses the last pixel but never overflows by one", () => {
		expect(fitRowCount({ ...base, areaHeight: 310 + 37 * 8 })).toBe(8);
		expect(fitRowCount({ ...base, areaHeight: 310 + 37 * 8 - 1 })).toBe(7);
	});

	it("fits fewer rows when the UI zoom makes each one taller", () => {
		expect(fitRowCount({ ...base, rowHeight: 50 })).toBe(5);
	});

	it("keeps at least 3 rows, and at most 200", () => {
		expect(fitRowCount({ ...base, areaHeight: 250 })).toBe(3);
		expect(fitRowCount({ ...base, areaHeight: 100_000 })).toBe(200);
	});

	it("falls back to the minimum when nothing could be measured", () => {
		expect(fitRowCount({ ...base, rowHeight: 0 })).toBe(3);
	});
});
