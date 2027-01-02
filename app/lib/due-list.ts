// What the dashboard puts first: money that is late, then what falls due in
// the next two weeks. Works on the calendar's events, so a balance here is
// the same one the calendar shows.

import type { CalendarEvent } from "./calendar-events";

const DAY_MS = 86_400_000;

// Whole days since 1970 for a bare date. UTC on both sides, so a clock change
// can't make a day 23 hours long.
const dayNumber = (iso: string): number => Date.parse(`${iso}T00:00:00Z`) / DAY_MS;

export const daysBetween = (from: string, to: string): number => dayNumber(to) - dayNumber(from);

export const addDaysISO = (iso: string, days: number): string =>
	new Date((dayNumber(iso) + days) * DAY_MS).toISOString().slice(0, 10);

const byDateThenAmount = (a: CalendarEvent, b: CalendarEvent): number =>
	a.date < b.date ? -1 : a.date > b.date ? 1 : b.balanceCents - a.balanceCents;

/**
 * Overdue (longest first) and coming up (soonest first). A quote past its
 * "valid until" date is in neither: nobody owes money on it yet.
 */
export function splitDueEvents(
	events: readonly CalendarEvent[],
	today: string
): { overdue: CalendarEvent[], upcoming: CalendarEvent[] } {
	return {
		overdue: events.filter((e) => e.date < today && e.kind !== "quote").sort(byDateThenAmount),
		upcoming: events.filter((e) => e.date >= today).sort(byDateThenAmount)
	};
}

export function lateLabel(dueISO: string, today: string): string {
	const days = daysBetween(dueISO, today);
	return `${days} ${days === 1 ? "day" : "days"} late`;
}

/** "Today", "Tomorrow", then "Tue, Jan 5". */
export function dayLabel(iso: string, today: string, locale?: string): string {
	const days = daysBetween(today, iso);
	if (days === 0) return "Today";
	if (days === 1) return "Tomorrow";
	return new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale, {
		weekday: "short",
		month: "short",
		day: "numeric",
		timeZone: "UTC"
	});
}
