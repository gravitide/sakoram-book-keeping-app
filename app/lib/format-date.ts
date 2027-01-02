// Readable dates for list tables. Storage and logic stay ISO `YYYY-MM-DD`
// (Golden Rule 9) — this is display only, so never sort or compare the result.
//
// The month is always a word: "02/01/2027" means two different days depending
// on who reads it. Order follows the computer's language, the same as the
// dashboard and reports.

const OPTIONS: Intl.DateTimeFormatOptions = { year: "numeric", month: "short", day: "numeric" };

// A list formats the same few options hundreds of times; building an Intl
// formatter is the slow part, so keep one per locale.
const formatters = new Map<string, Intl.DateTimeFormat>();
function formatterFor(locale?: string): Intl.DateTimeFormat {
	const key = locale ?? "";
	let formatter = formatters.get(key);
	if (!formatter) {
		formatter = new Intl.DateTimeFormat(locale, OPTIONS);
		formatters.set(key, formatter);
	}
	return formatter;
}

// Built from parts, not `new Date(iso)`, which reads a bare date as UTC and
// shows the day before anywhere west of Greenwich.
function parseIso(iso: string): Date | null {
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
	return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

/** "Jan 2, 2027" / "2 Jan 2027". A missing date shows as a dash. */
export function formatDate(iso: string | null | undefined, locale?: string): string {
	if (!iso) return "—";
	const date = parseIso(iso);
	return date ? formatterFor(locale).format(date) : iso;
}

/** A period, saying the shared month / year once: "Jan 1 – 31, 2027". */
export function formatDateRange(from: string | null | undefined, to: string | null | undefined, locale?: string): string {
	const start = from ? parseIso(from) : null;
	const end = to ? parseIso(to) : null;
	if (!start || !end) return formatDate(from || to, locale);
	return formatterFor(locale).formatRange(start, end);
}
