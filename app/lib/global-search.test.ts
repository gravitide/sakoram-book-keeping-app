import type { SearchRow } from "./global-search";
import { describe, expect, it } from "vitest";
import { buildRecordSearch, groupSearchRows, searchTokens } from "./global-search";

describe("searchTokens", () => {
	it("splits on spaces and lowercases", () => {
		expect(searchTokens("  Galle  Hotels ")).toEqual(["galle", "hotels"]);
	});

	it("splits a document number so the zeros can be left out", () => {
		expect(searchTokens("inv-8")).toEqual(["inv", "8"]);
		expect(searchTokens("INV8")).toEqual(["inv", "8"]);
		expect(searchTokens("INV-0008")).toEqual(["inv", "8"]);
	});

	it("leaves other text with digits alone", () => {
		expect(searchTokens("077-123")).toEqual(["077-123"]);
		expect(searchTokens("a@b2.com")).toEqual(["a@b2.com"]);
	});
});

describe("buildRecordSearch", () => {
	it("is empty for a blank search", () => {
		expect(buildRecordSearch("   ")).toBeNull();
	});

	it("binds one value per placeholder", () => {
		for (const q of ["8", "inv-8", "galle hotels", "50%_off"]) {
			const { sql, params } = buildRecordSearch(q)!;
			expect(sql.split("?").length - 1).toBe(params.length);
		}
	});

	it("never puts the typed text into the SQL", () => {
		expect(buildRecordSearch("zz'); DROP TABLE invoices;--")!.sql).not.toContain("zz");
	});

	it("treats % and _ as plain characters", () => {
		expect(buildRecordSearch("50%_")!.params).toContain("%50\\%\\_%");
	});
});

describe("groupSearchRows", () => {
	const row = (kind: SearchRow["kind"], id: number, rank = 1): SearchRow =>
		({ kind, id, rank, title: `${kind} ${id}`, detail: null, date: null, date_to: null, amount_cents: null, state: null });

	it("groups by kind and links to the record", () => {
		const groups = groupSearchRows([row("invoice", 4), row("client", 2), row("invoice", 5)]);
		expect(groups.map((g) => g.kind)).toEqual(["client", "invoice"]);
		expect(groups[1]!.rows.map((r) => r.to)).toEqual(["/invoices/4", "/invoices/5"]);
		expect(groups[1]!.label).toBe("Invoices");
	});

	it("puts kinds with a close match first", () => {
		const groups = groupSearchRows([row("client", 2), row("voucher", 8, 0)]);
		expect(groups.map((g) => g.kind)).toEqual(["voucher", "client"]);
	});
});
