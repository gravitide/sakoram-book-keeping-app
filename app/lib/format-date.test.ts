import { describe, expect, it } from "vitest";
import { formatDate, formatDateRange } from "./format-date";

describe("formatDate", () => {
	it("writes the month as a word, so day and month can't be confused", () => {
		expect(formatDate("2027-01-02", "en-US")).toBe("Jan 2, 2027");
		expect(formatDate("2027-01-02", "en-GB")).toBe("2 Jan 2027");
	});

	it("shows a dash for a missing date", () => {
		expect(formatDate(null)).toBe("—");
		expect(formatDate("")).toBe("—");
	});

	it("returns text that isn't a date unchanged", () => {
		expect(formatDate("soon")).toBe("soon");
	});
});

describe("formatDateRange", () => {
	it("says a shared month and year once", () => {
		// Intl puts thin spaces around the dash; compare without them.
		const text = formatDateRange("2027-01-01", "2027-01-31", "en-US").replace(/\s+/g, " ");
		expect(text).toBe("Jan 1 – 31, 2027");
	});

	it("falls back to the one date it has", () => {
		expect(formatDateRange("2027-01-01", "", "en-US")).toBe("Jan 1, 2027");
	});
});
