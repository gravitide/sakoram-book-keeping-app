// Executes the REAL shipped SQL builders against a REAL SQLite database
// built from the actual migration files. Not a mock: every migration in
// src-tauri/migrations runs in order, then a fixture is inserted, then the
// exact query strings the app ships are executed.
//
// Fixture (the plan's acceptance scenario):
//   Client A: invoice INV-0001 for 10,000.00 (1,000,000 cents), sent
//             linked credit note CRN-0001 for 4,000.00, issued
//             standalone credit note CRN-0002 for 1,000.00, issued
//   Expected: invoice balance 600,000 · status partial
//             client outstanding 500,000 (600,000 − 100,000 unapplied)
//             dashboard outstanding 600,000 (invoice-level only)
//
// Run: bun run verify:sql
//
// Why this isn't a vitest test: it needs a real SQLite engine, and the
// suite runs under vitest's node environment where `bun:sqlite` isn't
// available. Keeping it as a standalone bun script is the cheap way to
// exercise the actual SQL rather than asserting on query strings.

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { Database } from "bun:sqlite";
import { billDerivedFrom, clientDerivedFrom, invoiceDerivedFrom } from "../app/lib/derived-status.ts";
import { buildRecordSearch } from "../app/lib/global-search.ts";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..");
const MIGRATIONS = join(REPO, "src-tauri/migrations");

const db = new Database(":memory:");
db.exec("PRAGMA foreign_keys = ON;");

const files = readdirSync(MIGRATIONS).filter((f: string) => f.endsWith(".sql")).sort();
for (const f of files) {
	try {
		db.exec(readFileSync(join(MIGRATIONS, f), "utf8"));
	} catch (e) {
		console.error(`MIGRATION FAILED: ${f}\n${(e as Error).message}`);
		process.exit(1);
	}
}
console.log(`✓ applied ${files.length} migrations`);

const snap = JSON.stringify({ name: "Client A" });
db.exec(`INSERT INTO clients (id, name) VALUES (1, 'Client A'), (2, 'Client B')`);
db.exec(`
	INSERT INTO invoices (id, number, client_id, client_snapshot, client_name, issue_date, due_date, status, total_cents, subtotal_cents, tax_cents)
	VALUES (1, 'INV-0001', 1, '${snap}', 'Client A', '2026-01-01', '2026-12-31', 'sent', 1000000, 1000000, 0)
`);
db.exec(`
	INSERT INTO credit_notes (id, number, client_id, client_snapshot, client_name, source_invoice_id, issue_date, status, total_cents, subtotal_cents, tax_cents)
	VALUES
		(1, 'CRN-0001', 1, '${snap}', 'Client A', 1,    '2026-02-01', 'issued', 400000, 400000, 0),
		(2, 'CRN-0002', 1, '${snap}', 'Client A', NULL, '2026-02-01', 'issued', 100000, 100000, 0),
		(3, 'CRN-0003', 1, '${snap}', 'Client A', 1,    '2026-02-01', 'draft',  900000, 900000, 0)
`);

const TODAY = "2026-06-01";
let failures = 0;
const check = (label: string, actual: unknown, expected: unknown) => {
	const ok = actual === expected;
	if (!ok) failures++;
	console.log(`${ok ? "✓" : "✗"} ${label}: got ${actual}${ok ? "" : `, expected ${expected}`}`);
};

// --- 1. invoiceDerivedFrom: the real shipped SQL -----------------------
const inv = db.query(`SELECT _paid, _credited, _balance, _status FROM ${invoiceDerivedFrom(TODAY)} WHERE id = 1`).get() as Record<string, unknown>;
console.log("\n-- invoiceDerivedFrom --");
check("_paid", inv._paid, 0);
check("_credited (issued only, draft CRN-0003 ignored)", inv._credited, 400000);
check("_balance", inv._balance, 600000);
check("_status", inv._status, "partial");

// --- 2. clientDerivedFrom --------------------------------------------
const cli = db.query(`SELECT _outstanding FROM ${clientDerivedFrom()} WHERE id = 1`).get() as Record<string, unknown>;
console.log("\n-- clientDerivedFrom --");
check("_outstanding (600,000 − 100,000 unapplied)", cli._outstanding, 500000);

// --- 3. dashboard-data.ts query (copied verbatim from source) ---------
const dashSql = readFileSync(join(REPO, "app/lib/dashboard-data.ts"), "utf8");
const m = dashSql.match(/const row = await selectOne<InvoiceKpis>\(`([\s\S]*?)`\);/);
if (!m) {
	console.error("✗ could not extract dashboard SQL — has the query in getInvoiceKpis been reshaped?");
	process.exit(1);
}
const dash = db.query(m[1]!).get() as Record<string, unknown>;
console.log("\n-- dashboard getInvoiceKpis (SQL read from source) --");
check("outstanding_cents", dash.outstanding_cents, 600000);
check("open_count", dash.open_count, 1);

// --- 4. fully-credited invoice flips to `credited` --------------------
db.exec(`UPDATE credit_notes SET total_cents = 1000000 WHERE id = 1`);
const inv2 = db.query(`SELECT _balance, _status FROM ${invoiceDerivedFrom(TODAY)} WHERE id = 1`).get() as Record<string, unknown>;
console.log("\n-- fully credited --");
check("_balance floors at 0", inv2._balance, 0);
check("_status", inv2._status, "credited");

// --- 5. over-credited never goes negative -----------------------------
db.exec(`UPDATE credit_notes SET total_cents = 5000000 WHERE id = 1`);
const inv3 = db.query(`SELECT _balance, _status FROM ${invoiceDerivedFrom(TODAY)} WHERE id = 1`).get() as Record<string, unknown>;
const cli3 = db.query(`SELECT _outstanding FROM ${clientDerivedFrom()} WHERE id = 1`).get() as Record<string, unknown>;
console.log("\n-- over credited --");
check("_balance still 0", inv3._balance, 0);
check("_status", inv3._status, "credited");
check("client _outstanding floors at 0", cli3._outstanding, 0);

// --- 6. cash-paid invoice still reads `paid`, not `credited` ----------
db.exec(`UPDATE credit_notes SET total_cents = 400000 WHERE id = 1`);
db.exec(`INSERT INTO vouchers (id, number, voucher_type, voucher_date, party_name, amount_cents, related_invoice_id) VALUES (1, 'VCH-0001', 'receipt', '2026-03-01', 'Client A', 1000000, 1)`);
const inv4 = db.query(`SELECT _paid, _status FROM ${invoiceDerivedFrom(TODAY)} WHERE id = 1`).get() as Record<string, unknown>;
console.log("\n-- cash covers full total, credit also present --");
check("_paid", inv4._paid, 1000000);
check("_status is paid (cash wins over credited)", inv4._status, "paid");

// --- 7. invoice lifecycle guard counts (invoices.assertMutable) --------
// Read out of the store source so the asserted SQL is the shipped SQL.
// Fixture at this point: invoice 1 has ONE receipt voucher, ONE issued
// linked credit note (CRN-0001) and one DRAFT linked note (CRN-0003 — must
// not count). CRN-0002 is issued but unlinked (must not count either).
const invSrc = readFileSync(join(REPO, "app/stores/invoices.ts"), "utf8");
const guardSql = invSrc.match(/const links = await selectOne<[^(]*\(\s*`([\s\S]*?)`,/);
if (!guardSql) {
	console.error("✗ could not locate the assertMutable SQL in app/stores/invoices.ts");
	process.exit(1);
}
const links = db.query(guardSql[1]!).get(1, 1) as Record<string, unknown>;
console.log("\n-- invoice lifecycle guard (SQL read from source) --");
check("receipts", links.receipts, 1);
check("issued linked credit notes only", links.credit_notes, 1);

// --- 8. calendar due-date query (useCalendarEvents.fetchInvoiceEvents) --
// A fifth balance site that used to subtract receipts only. Same fixture:
// receipt 1,000,000; issued linked credit 400,000; draft + unlinked ignored.
const calSrc = readFileSync(join(REPO, "app/composables/useCalendarEvents.ts"), "utf8");
const calSql = calSrc.match(/select<InvoiceEventRow>\(\s*`([\s\S]*?)`,/);
if (!calSql) {
	console.error("✗ could not locate the invoice events SQL in app/composables/useCalendarEvents.ts");
	process.exit(1);
}
const cal = db.query(calSql[1]!).get("2026-01-01", "2026-12-31") as Record<string, unknown>;
console.log("\n-- calendar invoice events (SQL read from source) --");
check("paid_cents", cal.paid_cents, 1000000);
check("credited_cents (issued + linked only)", cal.credited_cents, 400000);

// --- 9. letter counter advance (numbering.advanceDocumentCounter) -------
// The stuck state: a letter hand-numbered AHEAD to LET-0010 with the counter
// at 9. The old path refused to bump onto an in-use number, so LET-0010 was
// suggested forever. The statement must move the counter onto 10 regardless,
// and must never move it backwards.
const numSrc = readFileSync(join(REPO, "app/lib/numbering.ts"), "utf8");
const bumpSql = numSrc.match(/export const advanceDocumentCounter = [\s\S]*?await execute\(\s*`([\s\S]*?)`,/);
if (!bumpSql) {
	console.error("✗ could not locate the advanceDocumentCounter SQL in app/lib/numbering.ts");
	process.exit(1);
}
db.exec(`INSERT INTO letters (number, letter_date, subject, body_json) VALUES ('LET-0010', '2026-04-01', 'ahead', '')`);
db.exec(`INSERT INTO document_counters (document_type, last_number) VALUES ('letter', 9)`);
const lastLetter = () => (db.query(`SELECT last_number FROM document_counters WHERE document_type = 'letter'`).get() as Record<string, unknown>).last_number;
db.query(bumpSql[1]!).run("letter", 10);
console.log("\n-- letter counter advance (SQL read from source) --");
check("advances onto a reference already in use", lastLetter(), 10);
db.query(bumpSql[1]!).run("letter", 4);
check("never moves backwards", lastLetter(), 10);

// --- 10. bill balance floors at zero (billDerivedFrom) -----------------
// Overpaying a bill is only a WARNING on /vouchers/new, so it is reachable.
// invoiceDerivedFrom floored its balance; the bill + payslip mirrors did not,
// and the /bills row showed a negative balance ("Rs -50.00").
db.exec(`INSERT INTO vendors (id, name) VALUES (1, 'Vendor A')`);
db.exec(`
	INSERT INTO bills (id, number, vendor_id, vendor_snapshot, vendor_name, issue_date, due_date, status, total_cents, subtotal_cents, tax_cents)
	VALUES (1, 'BIL-0001', 1, '{"name":"Vendor A"}', 'Vendor A', '2026-01-01', '2026-12-31', 'open', 1000000, 1000000, 0)
`);
db.exec(`INSERT INTO vouchers (id, number, voucher_type, voucher_date, party_name, amount_cents, related_bill_id) VALUES (2, 'VCH-0002', 'payment', '2026-03-01', 'Vendor A', 1005000, 1)`);
const bill = db.query(`SELECT _paid, _balance, _status FROM ${billDerivedFrom(TODAY)} WHERE id = 1`).get() as Record<string, unknown>;
console.log("\n-- overpaid bill --");
check("_paid", bill._paid, 1005000);
check("_balance floors at 0 (was -5000)", bill._balance, 0);
check("_status", bill._status, "paid");

// --- 11. Layout (migration 0055) ----------------------------------------
// The retired Letterhead template must land on Classic; other templates keep
// their Layout. Each case runs every migration up to 0054, sets the old
// template, then applies 0055. (0055's Stationery columns are dropped again
// by 0057 — pre-1.0, no data carried — so only the Layout is checked.)
console.log("\n-- migration 0055: pdf_template → pdf_layout + stationery --");
const before0055 = files.filter((f: string) => f < "0055");
const at0055 = files.find((f: string) => f.startsWith("0055"));
if (!at0055) {
	console.log("✗ no 0055 migration");
	failures++;
}
for (const [template, layout] of [
	["letterhead", "classic"],
	["modern", "modern"],
	["compact", "compact"],
	["classic", "classic"]
] as const) {
	const m = new Database(":memory:");
	for (const f of before0055) m.exec(readFileSync(join(MIGRATIONS, f), "utf8"));
	m.exec(`UPDATE company_settings SET pdf_template = '${template}', letter_preprinted_top_margin_mm = 60, letter_preprinted_bottom_margin_mm = 25`);
	m.exec(readFileSync(join(MIGRATIONS, at0055!), "utf8"));
	const row = m.query(`SELECT pdf_layout FROM company_settings`).get() as Record<string, string>;
	check(`${template} → layout`, row.pdf_layout, layout);
}
const fresh = db.query(`SELECT pdf_layout, pdf_design FROM company_settings`).get() as Record<string, string | null>;
check("fresh business layout", fresh.pdf_layout, "classic");
check("fresh business has no design yet (renders Classic)", fresh.pdf_design, null);
let rejected = false;
try {
	db.exec(`UPDATE company_settings SET pdf_layout = 'letterhead'`);
} catch {
	rejected = true;
}
check("pdf_layout refuses 'letterhead'", rejected, true);

// --- 12. Letter pre-printed margins retired (migration 0056) -----------
console.log("\n-- migration 0056: letter_preprinted_* dropped --");
const settingsColumns = (db.query(`SELECT name FROM pragma_table_info('company_settings')`).all() as { name: string }[]).map((c) => c.name);
check("letter_preprinted_top_margin_mm is gone", settingsColumns.includes("letter_preprinted_top_margin_mm"), false);
check("letter_preprinted_bottom_margin_mm is gone", settingsColumns.includes("letter_preprinted_bottom_margin_mm"), false);

// --- 13. Page design replaces the Stationery (migration 0057) ------------
// Pre-1.0: the old Stationery / PDF-header columns are dropped, not converted.
console.log("\n-- migration 0057: page design --");
check("pdf_design exists", settingsColumns.includes("pdf_design"), true);
for (const gone of ["pdf_stationery_mode", "pdf_stationery", "pdf_header_logo_path", "pdf_logo_scale", "pdf_logo_crop", "pdf_header_custom", "pdf_header_text", "pdf_footer_custom", "pdf_footer_text"]) {
	check(`${gone} is gone`, settingsColumns.includes(gone), false);
}

// --- 14. Petrol replaces red as the default accent (migration 0058) ------
console.log("\n-- migration 0058: red accent → Petrol --");
const at0058 = files.find((f: string) => f.startsWith("0058"));
check("0058 exists", Boolean(at0058), true);
for (const [theme, pdf, wantTheme, wantPdf] of [
	["red", null, "cyan", "red"],
	["red", "green", "cyan", "green"],
	["violet", null, "violet", null],
	["#1d4ed8", "red", "#1d4ed8", "red"]
] as const) {
	const m = new Database(":memory:");
	for (const f of files.filter((f: string) => f < "0058")) m.exec(readFileSync(join(MIGRATIONS, f), "utf8"));
	m.query(`UPDATE company_settings SET theme_color = ?, pdf_theme_color = ?`).run(theme, pdf);
	if (at0058) m.exec(readFileSync(join(MIGRATIONS, at0058), "utf8"));
	const row = m.query(`SELECT theme_color, pdf_theme_color FROM company_settings`).get() as Record<string, string | null>;
	check(`app ${theme} → ${wantTheme}`, row.theme_color, wantTheme);
	check(`PDF ${pdf ?? "unset"} → ${wantPdf ?? "unset"}`, row.pdf_theme_color, wantPdf);
}
check("fresh business starts on Petrol", (db.query(`SELECT theme_color FROM company_settings`).get() as { theme_color: string }).theme_color, "cyan");

// --- 15. Ctrl+K record search: the real builder, every table it reads -----
console.log("\n-- Ctrl+K record search --");
{
	const s = new Database(":memory:");
	for (const f of files) s.exec(readFileSync(join(MIGRATIONS, f), "utf8"));
	s.exec(`
		INSERT INTO clients (id, name, phone, is_archived) VALUES (1, 'Galle Hotels Ltd', '0778 888', 0), (2, 'Old Galle Cafe', NULL, 1), (3, '50% Off Store', NULL, 0);
		INSERT INTO invoices (id, number, client_id, client_snapshot, client_name, issue_date, due_date, status, total_cents, subtotal_cents, tax_cents) VALUES
			(1, 'INV-0008', 1, '{}', 'Galle Hotels Ltd', '2026-01-01', '2026-02-01', 'sent', 100, 100, 0),
			(2, 'INV-0018', 1, '{}', 'Galle Hotels Ltd', '2026-03-01', '2026-04-01', 'draft', 200, 200, 0),
			(3, 'INV-0028', 1, '{}', 'Galle Hotels Ltd', '2026-05-01', '2026-06-01', 'cancelled', 300, 300, 0);
	`);
	const find = (q: string) => {
		const built = buildRecordSearch(q)!;
		const rows = s.query(built.sql).all(...built.params as string[]) as { kind: string, title: string, state: string | null }[];
		return rows.map((r) => `${r.title}${r.state ? ` (${r.state})` : ""}`).join(", ");
	};
	check("inv-8 finds the exact number first", find("inv-8"), "INV-0008, INV-0028 (cancelled), INV-0018 (draft)");
	check("every word must match", find("hotels 18"), "INV-0018 (draft)");
	check("a name that starts with the search comes first, archived is marked", find("galle").startsWith("Galle Hotels Ltd, Old Galle Cafe (archived)"), true);
	check("a single digit does not search phone numbers", find("8").includes("Galle"), false);
	check("% is a plain character", find("50%"), "50% Off Store");
	check("nothing found", find("zzz"), "");
}

console.log(`\n${failures === 0 ? "ALL CHECKS PASSED" : `${failures} CHECK(S) FAILED`}`);
process.exit(failures === 0 ? 0 : 1);
