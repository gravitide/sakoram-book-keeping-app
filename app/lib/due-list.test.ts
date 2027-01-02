import type { CalendarEvent, CalendarEventKind } from "./calendar-events";
import { describe, expect, it } from "vitest";
import { addDaysISO, dayLabel, daysBetween, lateLabel, splitDueEvents } from "./due-list";

const ev = (kind: CalendarEventKind, id: number, date: string, balanceCents = 100): CalendarEvent => ({
	id: `${kind}:${id}`,
	date,
	kind,
	title: `${kind}-${id}`,
	party: "Acme",
	amountCents: balanceCents,
	balanceCents,
	href: `/${kind}s/${id}`,
	overdue: false
});

const TODAY = "2027-01-02";

describe("splitDueEvents", () => {
	it("puts the longest overdue first, across a year end", () => {
		const { overdue } = splitDueEvents([
			ev("invoice", 1, "2027-01-01"),
			ev("bill", 2, "2026-11-23"),
			ev("invoice", 3, "2026-12-23")
		], TODAY);
		expect(overdue.map((e) => e.date)).toEqual(["2026-11-23", "2026-12-23", "2027-01-01"]);
	});

	it("puts the larger amount first when two are equally late", () => {
		const { overdue } = splitDueEvents([ev("bill", 1, "2026-12-01", 100), ev("bill", 2, "2026-12-01", 900)], TODAY);
		expect(overdue.map((e) => e.balanceCents)).toEqual([900, 100]);
	});

	it("counts something due today as coming up, not overdue", () => {
		const r = splitDueEvents([ev("invoice", 1, TODAY)], TODAY);
		expect(r.overdue).toEqual([]);
		expect(r.upcoming).toHaveLength(1);
	});

	it("lists what is coming up soonest first", () => {
		const { upcoming } = splitDueEvents([ev("payslip", 1, "2027-01-10"), ev("quote", 2, "2027-01-05")], TODAY);
		expect(upcoming.map((e) => e.date)).toEqual(["2027-01-05", "2027-01-10"]);
	});

	it("leaves a lapsed quote out, since no money is late", () => {
		const r = splitDueEvents([ev("quote", 1, "2026-12-01")], TODAY);
		expect(r).toEqual({ overdue: [], upcoming: [] });
	});
});

describe("date wording", () => {
	it("adds days across a month and year end", () => {
		expect(addDaysISO("2026-12-25", 14)).toBe("2027-01-08");
	});

	it("counts whole days between two dates", () => {
		expect(daysBetween("2026-12-23", TODAY)).toBe(10);
		expect(daysBetween(TODAY, TODAY)).toBe(0);
	});

	it("says how late something is", () => {
		expect(lateLabel("2027-01-01", TODAY)).toBe("1 day late");
		expect(lateLabel("2026-12-23", TODAY)).toBe("10 days late");
	});

	it("names today and tomorrow, then gives the weekday and date", () => {
		expect(dayLabel(TODAY, TODAY)).toBe("Today");
		expect(dayLabel("2027-01-03", TODAY)).toBe("Tomorrow");
		expect(dayLabel("2027-01-05", TODAY, "en-US")).toBe("Tue, Jan 5");
	});
});
