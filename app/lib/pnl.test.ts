import type { PnlRows } from "./pnl";
import { describe, expect, it } from "vitest";
import { pnlByMonth, pnlMonthSpan, pnlTotals } from "./pnl";

const doc = (issue_date: string, subtotal_cents: number) => ({ issue_date, subtotal_cents });
const payslip = (period_end: string, earnings_cents: number, epf_employer_cents = 0, etf_cents = 0) =>
	({ period_end, earnings_cents, epf_employer_cents, etf_cents });

const rows = (over: Partial<PnlRows> = {}): PnlRows =>
	({ invoices: [], creditNotes: [], bills: [], payslips: [], ...over });

const TODAY = new Date(2027, 0, 2);

describe("pnlTotals", () => {
	it("nets credit notes off income and adds employer EPF / ETF to expenses", () => {
		expect(pnlTotals(rows({
			invoices: [doc("2026-11-05", 500_00)],
			creditNotes: [doc("2026-12-01", 100_00)],
			bills: [doc("2026-11-20", 50_00)],
			payslips: [payslip("2026-11-30", 200_00, 24_00, 6_00)]
		}))).toEqual({
			grossIncome: 500_00,
			creditNotes: 100_00,
			income: 400_00,
			bills: 50_00,
			payrollGross: 200_00,
			employerContrib: 30_00,
			payroll: 230_00,
			expenses: 280_00,
			net: 120_00
		});
	});
});

describe("pnlByMonth", () => {
	it("counts employer EPF / ETF in the month the payslip's period ends", () => {
		const months = pnlByMonth(rows({ payslips: [payslip("2026-11-30", 200_00, 24_00, 6_00)] }));
		expect(months.get("2026-11")).toEqual({ income: 0, expense: 230_00 });
	});

	it("takes a credit note off the month it was issued, not the invoice's month", () => {
		const months = pnlByMonth(rows({
			invoices: [doc("2026-11-05", 500_00)],
			creditNotes: [doc("2026-12-01", 100_00)]
		}));
		expect(months.get("2026-11")?.income).toBe(500_00);
		expect(months.get("2026-12")?.income).toBe(-100_00);
	});

	it("adds up to the same income and expenses as the totals", () => {
		const all = rows({
			invoices: [doc("2026-10-01", 310_00), doc("2026-11-05", 500_00)],
			creditNotes: [doc("2026-11-09", 75_00)],
			bills: [doc("2026-10-20", 50_00), doc("2026-12-31", 12_34)],
			payslips: [payslip("2026-10-31", 200_00, 24_00, 6_00), payslip("2026-11-30", 90_00, 10_80, 2_70)]
		});
		const months = [...pnlByMonth(all).values()];
		const totals = pnlTotals(all);
		expect(months.reduce((s, m) => s + m.income, 0)).toBe(totals.income);
		expect(months.reduce((s, m) => s + m.expense, 0)).toBe(totals.expenses);
	});
});

describe("pnlMonthSpan", () => {
	const old = rows({ invoices: [doc("2024-03-10", 1_00)], payslips: [payslip("2026-08-31", 1_00)] });

	it("uses the chosen dates when both are set", () => {
		expect(pnlMonthSpan(old, "2026-04-01", "2027-03-31", TODAY)).toEqual({ start: "2026-04", end: "2027-03" });
	});

	it("covers every document when no dates are set", () => {
		expect(pnlMonthSpan(old, "", "", TODAY)).toEqual({ start: "2024-03", end: "2026-08" });
	});

	it("fills only the open end from the documents", () => {
		expect(pnlMonthSpan(old, "2024-01-01", "", TODAY)).toEqual({ start: "2024-01", end: "2026-08" });
		expect(pnlMonthSpan(old, "", "2026-12-31", TODAY)).toEqual({ start: "2024-03", end: "2026-12" });
	});

	it("shows the last 12 months when there is nothing to span", () => {
		expect(pnlMonthSpan(rows(), "", "", TODAY)).toEqual({ start: "2026-02", end: "2027-01" });
	});

	it("shows the chosen month alone when one date is set and nothing matches", () => {
		expect(pnlMonthSpan(rows(), "2026-05-01", "", TODAY)).toEqual({ start: "2026-05", end: "2026-05" });
	});
});
