// Record search behind Ctrl+K: one SQL statement over every kind of record.
//
// The names searched on documents are the ones stored on the document
// (client_name, vendor_name, …), never a join to the address book: an issued
// document keeps the name it was issued with (Golden Rule 4).
//
// Pure, store-free, relative imports only. `bun run verify:sql` runs the real
// statement against a database built from the migrations.

export type SearchKind
	= "client" | "vendor" | "employee" | "invoice" | "quote" | "bill" | "voucher"
		| "payslip" | "credit_note" | "letter" | "recurring_invoice" | "recurring_bill";

export interface SearchRow {
	kind: SearchKind
	id: number
	title: string
	detail: string | null
	date: string | null
	/** End of the period, for payslips. */
	date_to: string | null
	amount_cents: number | null
	/** Only what the record itself stores; paid and overdue are worked out elsewhere. */
	state: "draft" | "cancelled" | "archived" | "paused" | null
	/** 0 = the number, or a name that starts with the search. 1 = anything else. */
	rank: number
}

interface SearchSource {
	kind: SearchKind
	label: string
	icon: string
	path: string
	table: string
	title: string
	detail: string
	date?: string
	dateTo?: string
	amount?: string
	state?: string
	/** ORDER BY after the rank. */
	order: string
	/** Title is a document number such as INV-0008. */
	numbered?: boolean
	columns: string[]
	/** Searched only by words of 3+ characters: "8" is in every phone number. */
	longColumns?: string[]
}

const DOC_STATE = "CASE WHEN status IN ('draft', 'cancelled') THEN status END";
const ARCHIVED = "CASE WHEN is_archived THEN 'archived' END";
const PAUSED = "CASE WHEN is_paused THEN 'paused' END";
const CONTACT = "COALESCE(NULLIF(contact_person, ''), NULLIF(email, ''), phone)";

// In display order.
const SOURCES: SearchSource[] = [
	{
		kind: "client",
		label: "Clients",
		icon: "i-lucide-users",
		path: "/clients",
		table: "clients",
		title: "name",
		detail: CONTACT,
		state: ARCHIVED,
		order: "is_archived, name COLLATE NOCASE",
		columns: ["name", "contact_person"],
		longColumns: ["email", "phone", "tax_id"]
	},
	{
		kind: "vendor",
		label: "Vendors",
		icon: "i-lucide-store",
		path: "/vendors",
		table: "vendors",
		title: "name",
		detail: CONTACT,
		state: ARCHIVED,
		order: "is_archived, name COLLATE NOCASE",
		columns: ["name", "contact_person"],
		longColumns: ["email", "phone", "tax_id"]
	},
	{
		kind: "employee",
		label: "Employees",
		icon: "i-lucide-users-round",
		path: "/employees",
		table: "employees",
		title: "full_name",
		detail: "COALESCE(NULLIF(designation, ''), employee_number)",
		state: ARCHIVED,
		order: "is_archived, full_name COLLATE NOCASE",
		columns: ["full_name", "employee_number"],
		longColumns: ["designation", "email", "phone", "nic"]
	},
	{
		kind: "invoice",
		label: "Invoices",
		icon: "i-lucide-receipt",
		path: "/invoices",
		table: "invoices",
		title: "number",
		detail: "client_name",
		date: "issue_date",
		amount: "total_cents",
		state: DOC_STATE,
		order: "issue_date DESC, id DESC",
		numbered: true,
		columns: ["number", "client_name"],
		longColumns: ["project_title"]
	},
	{
		kind: "quote",
		label: "Quotes",
		icon: "i-lucide-file-text",
		path: "/quotes",
		table: "quotes",
		title: "number",
		detail: "client_name",
		date: "issue_date",
		amount: "total_cents",
		state: DOC_STATE,
		order: "issue_date DESC, id DESC",
		numbered: true,
		columns: ["number", "client_name"],
		longColumns: ["project_title"]
	},
	{
		kind: "bill",
		label: "Bills",
		icon: "i-lucide-file-input",
		path: "/bills",
		table: "bills",
		title: "number",
		detail: "vendor_name",
		date: "issue_date",
		amount: "total_cents",
		state: DOC_STATE,
		order: "issue_date DESC, id DESC",
		numbered: true,
		columns: ["number", "vendor_name"],
		longColumns: ["vendor_invoice_number", "category_name"]
	},
	{
		kind: "voucher",
		label: "Vouchers",
		icon: "i-lucide-ticket",
		path: "/vouchers",
		table: "vouchers",
		title: "number",
		detail: "party_name",
		date: "voucher_date",
		amount: "amount_cents",
		order: "voucher_date DESC, id DESC",
		numbered: true,
		columns: ["number", "party_name"],
		longColumns: ["reference", "description"]
	},
	{
		kind: "payslip",
		label: "Payslips",
		icon: "i-lucide-file-spreadsheet",
		path: "/payslips",
		table: "payslips",
		title: "number",
		detail: "employee_name",
		date: "period_start",
		dateTo: "period_end",
		amount: "net_cents",
		state: DOC_STATE,
		order: "period_start DESC, id DESC",
		numbered: true,
		columns: ["number", "employee_name"]
	},
	{
		kind: "credit_note",
		label: "Credit notes",
		icon: "i-lucide-rotate-ccw",
		path: "/credit-notes",
		table: "credit_notes",
		title: "number",
		detail: "client_name",
		date: "issue_date",
		amount: "total_cents",
		state: DOC_STATE,
		order: "issue_date DESC, id DESC",
		numbered: true,
		columns: ["number", "client_name"],
		longColumns: ["project_title"]
	},
	{
		kind: "letter",
		label: "Letters",
		icon: "i-lucide-mail",
		path: "/letters",
		table: "letters",
		title: "COALESCE(NULLIF(number, ''), NULLIF(subject, ''), 'Letter')",
		detail: "COALESCE(NULLIF(recipient_name, ''), subject)",
		date: "letter_date",
		order: "letter_date DESC, id DESC",
		columns: ["number", "recipient_name", "subject"]
	},
	{
		kind: "recurring_invoice",
		label: "Recurring invoices",
		icon: "i-lucide-repeat",
		path: "/recurring-invoices",
		table: "recurring_invoices",
		title: "template_name",
		detail: "client_name",
		state: PAUSED,
		order: "template_name COLLATE NOCASE",
		columns: ["template_name", "client_name"]
	},
	{
		kind: "recurring_bill",
		label: "Recurring bills",
		icon: "i-lucide-repeat-2",
		path: "/recurring-bills",
		table: "recurring_bills",
		title: "template_name",
		detail: "vendor_name",
		state: PAUSED,
		order: "template_name COLLATE NOCASE",
		columns: ["template_name", "vendor_name"]
	}
];

/**
 * Lowercase words. A document number is split into its letters and its value,
 * so `inv-8`, `INV8` and `INV-0008` all find INV-0008.
 */
export function searchTokens(query: string): string[] {
	return query.toLowerCase().split(/\s+/).filter(Boolean).flatMap((word) => {
		const number = word.match(/^([a-z]{2,4})-?(\d+)$/);
		return number ? [number[1]!, String(Number(number[2]))] : [word];
	});
}

const escapeLike = (text: string): string => text.replace(/[\\%_]/g, "\\$&");
const LIKE = "LIKE ? ESCAPE '\\'";

/** Null when there is nothing to search for. */
export function buildRecordSearch(query: string, perKind = 5): { sql: string, params: (string | number)[] } | null {
	const tokens = searchTokens(query);
	if (tokens.length === 0) return null;
	const digits = tokens.find((t) => /^\d+$/.test(t));
	const params: (string | number)[] = [];

	const selects = SOURCES.map((s) => {
		// Placeholders bind in reading order, so push in the order written.
		let rank = "1";
		if (!s.numbered) {
			rank = `CASE WHEN LOWER(${s.title}) ${LIKE} THEN 0 ELSE 1 END`;
			params.push(`${escapeLike(query.trim().toLowerCase())}%`);
		} else if (digits) {
			rank = "CASE WHEN CAST(SUBSTR(number, INSTR(number, '-') + 1) AS INTEGER) = ? THEN 0 ELSE 1 END";
			params.push(Number(digits));
		}
		const where = tokens.map((token) => {
			const columns = token.length >= 3 ? [...s.columns, ...(s.longColumns ?? [])] : s.columns;
			params.push(...columns.map(() => `%${escapeLike(token)}%`));
			return `(${columns.map((c) => `LOWER(${c}) ${LIKE}`).join(" OR ")})`;
		});
		return `SELECT * FROM (SELECT '${s.kind}' AS kind, id, ${s.title} AS title, ${s.detail} AS detail, `
			+ `${s.date ?? "NULL"} AS date, ${s.dateTo ?? "NULL"} AS date_to, ${s.amount ?? "NULL"} AS amount_cents, `
			+ `${s.state ?? "NULL"} AS state, ${rank} AS rank `
			+ `FROM ${s.table} WHERE ${where.join(" AND ")} ORDER BY rank, ${s.order} LIMIT ${perKind})`;
	});
	return { sql: selects.join(" UNION ALL "), params };
}

export interface SearchGroup {
	kind: SearchKind
	label: string
	icon: string
	rows: (SearchRow & { to: string })[]
}

/** Rows by kind, kinds with a close match first, otherwise in display order. */
export function groupSearchRows(rows: readonly SearchRow[]): SearchGroup[] {
	return SOURCES
		.map((s) => ({
			kind: s.kind,
			label: s.label,
			icon: s.icon,
			rows: rows.filter((r) => r.kind === s.kind).map((r) => ({ ...r, to: `${s.path}/${r.id}` }))
		}))
		.filter((g) => g.rows.length > 0)
		.sort((a, b) => Math.min(...a.rows.map((r) => r.rank)) - Math.min(...b.rows.map((r) => r.rank)));
}
