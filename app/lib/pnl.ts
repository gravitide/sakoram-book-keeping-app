// Profit & Loss arithmetic (accrual basis), shared by the report page's tiles
// and breakdown (app/pages/reports/profit-loss.vue) and its monthly chart
// (app/components/PnlMonthlyChart.vue).
//
// Both read from here so they can't disagree about one period: the chart used
// to add the rows up itself, and left out credit notes and the employer's
// EPF / ETF that the tiles counted.
//
// Callers pass rows already filtered to the period and to the statuses that
// count. Amounts are integer cents, excluding VAT (a pass-through, not revenue).

export interface PnlDocumentRow { issue_date: string, subtotal_cents: number }
export interface PnlPayslipRow {
	period_end: string
	earnings_cents: number
	epf_employer_cents: number
	etf_cents: number
}

export interface PnlRows {
	invoices: readonly PnlDocumentRow[]
	creditNotes: readonly PnlDocumentRow[]
	bills: readonly PnlDocumentRow[]
	payslips: readonly PnlPayslipRow[]
}

export interface PnlTotals {
	grossIncome: number
	creditNotes: number
	/** Invoiced income less credit notes: a credit reverses recognised revenue. */
	income: number
	bills: number
	payrollGross: number
	/** Employer EPF + ETF: real expenses that are never part of the gross. */
	employerContrib: number
	payroll: number
	expenses: number
	net: number
}

export interface PnlMonth { income: number, expense: number }

const sum = <T>(rows: readonly T[], amount: (row: T) => number): number =>
	rows.reduce((total, row) => total + amount(row), 0);

export function pnlTotals(rows: PnlRows): PnlTotals {
	const grossIncome = sum(rows.invoices, (r) => r.subtotal_cents);
	const creditNotes = sum(rows.creditNotes, (r) => r.subtotal_cents);
	const income = grossIncome - creditNotes;
	const bills = sum(rows.bills, (r) => r.subtotal_cents);
	const payrollGross = sum(rows.payslips, (r) => r.earnings_cents);
	const employerContrib = sum(rows.payslips, (r) => r.epf_employer_cents + r.etf_cents);
	const payroll = payrollGross + employerContrib;
	const expenses = bills + payroll;
	return { grossIncome, creditNotes, income, bills, payrollGross, employerContrib, payroll, expenses, net: income - expenses };
}

/** Income and expense per `YYYY-MM`. Months without documents are absent. */
export function pnlByMonth(rows: PnlRows): Map<string, PnlMonth> {
	const months = new Map<string, PnlMonth>();
	const add = (iso: string, field: keyof PnlMonth, cents: number) => {
		const key = iso.slice(0, 7);
		const month = months.get(key) ?? { income: 0, expense: 0 };
		month[field] += cents;
		months.set(key, month);
	};
	for (const r of rows.invoices) add(r.issue_date, "income", r.subtotal_cents);
	for (const r of rows.creditNotes) add(r.issue_date, "income", -r.subtotal_cents);
	for (const r of rows.bills) add(r.issue_date, "expense", r.subtotal_cents);
	for (const r of rows.payslips) {
		add(r.period_end, "expense", r.earnings_cents + r.epf_employer_cents + r.etf_cents);
	}
	return months;
}

/**
 * First and last `YYYY-MM` the chart shows. A blank date means "no limit", so
 * that end stretches to the documents: the chart then covers the same rows the
 * tiles total. With nothing to cover, it shows the last 12 months.
 */
export function pnlMonthSpan(
	rows: PnlRows,
	dateFrom: string,
	dateTo: string,
	today: Date
): { start: string, end: string } {
	const used = [...pnlByMonth(rows).keys()].sort();
	const start = dateFrom.slice(0, 7) || used[0] || dateTo.slice(0, 7);
	const end = dateTo.slice(0, 7) || used.at(-1) || start;
	if (start && end) return { start, end };
	return { start: monthKey(today.getFullYear(), today.getMonth() - 11), end: monthKey(today.getFullYear(), today.getMonth()) };
}

/** `YYYY-MM` for a 0-based month; out-of-range months roll the year over. */
function monthKey(year: number, month: number): string {
	const d = new Date(year, month, 1);
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
