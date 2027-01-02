import { describe, expect, it } from "vitest";
import { overpaidCents, settlementTiles } from "./settlement-tiles";

const tiles = (over: Partial<Parameters<typeof settlementTiles>[0]> = {}) =>
	settlementTiles({ totalCents: 11800000, paidCents: 0, creditedCents: 0, balanceCents: 11800000, overdue: false, ...over })
		.map((t) => `${t.label} ${t.cents}${t.tone === "default" ? "" : ` ${t.tone}`}`);

describe("overpaidCents", () => {
	it("is what was received beyond the total", () => {
		expect(overpaidCents({ totalCents: 1000, paidCents: 1200, creditedCents: 0 })).toBe(200);
	});

	it("counts a credit note given after the invoice was paid in full", () => {
		expect(overpaidCents({ totalCents: 1000, paidCents: 1000, creditedCents: 300 })).toBe(300);
	});

	it("is zero when nothing was paid, however much was credited", () => {
		expect(overpaidCents({ totalCents: 1000, paidCents: 0, creditedCents: 1000 })).toBe(0);
	});
});

describe("settlementTiles", () => {
	it("shows only the total while nothing has happened", () => {
		expect(tiles()).toEqual(["Total 11800000"]);
	});

	it("shows what was credited and what is left on a credit-only invoice", () => {
		expect(tiles({ creditedCents: 11800000, balanceCents: 0 })).toEqual(["Total 11800000", "Credited 11800000", "Balance 0"]);
	});

	it("shows paid, credited and balance together", () => {
		expect(tiles({ paidCents: 5000000, creditedCents: 1800000, balanceCents: 5000000 })).toEqual([
			"Total 11800000",
			"Paid 5000000 success",
			"Credited 1800000",
			"Balance 5000000"
		]);
	});

	it("marks an overdue balance", () => {
		expect(tiles({ paidCents: 5000000, balanceCents: 6800000, overdue: true }).at(-1)).toBe("Balance 6800000 error");
	});

	it("does not mark a settled balance as overdue", () => {
		expect(tiles({ paidCents: 11800000, balanceCents: 0, overdue: true }).at(-1)).toBe("Balance 0");
	});

	it("replaces the balance with the overpayment", () => {
		expect(tiles({ paidCents: 12000000, balanceCents: 0 })).toEqual([
			"Total 11800000",
			"Paid 12000000 success",
			"Overpaid by 200000 warning"
		]);
	});

	it("can name the total after the document", () => {
		expect(tiles({ totalLabel: "Net pay" })).toEqual(["Net pay 11800000"]);
	});
});
