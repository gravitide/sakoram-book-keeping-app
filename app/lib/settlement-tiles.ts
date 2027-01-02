// The figures in the header of a document page: what it is worth, what has
// settled it so far, and what is left.
//
// `balanceCents` is passed in, never worked out here — the stores'
// `balanceCentsFor` is the one place a page gets a balance from. The invoice
// page used to do its own `total − paid`, so an invoice settled by a credit
// note still asked for a payment.

export type TileTone = "default" | "success" | "warning" | "error";

export interface MoneyTile {
	label: string
	cents: number
	tone: TileTone
}

interface Settlement {
	totalCents: number
	paidCents: number
	/** Issued credit notes. Invoices only. */
	creditedCents?: number
}

/** Money received beyond what the document still asks for after credit notes. */
export function overpaidCents({ totalCents, paidCents, creditedCents = 0 }: Settlement): number {
	return Math.max(0, paidCents - Math.max(0, totalCents - creditedCents));
}

export function settlementTiles(doc: Settlement & {
	balanceCents: number
	overdue?: boolean
	totalLabel?: string
}): MoneyTile[] {
	const credited = doc.creditedCents ?? 0;
	const overpaid = overpaidCents(doc);
	const tiles: MoneyTile[] = [{ label: doc.totalLabel ?? "Total", cents: doc.totalCents, tone: "default" }];
	if (doc.paidCents > 0) tiles.push({ label: "Paid", cents: doc.paidCents, tone: "success" });
	if (credited > 0) tiles.push({ label: "Credited", cents: credited, tone: "default" });
	if (overpaid > 0) {
		tiles.push({ label: "Overpaid by", cents: overpaid, tone: "warning" });
	} else if (doc.paidCents > 0 || credited > 0) {
		tiles.push({ label: "Balance", cents: doc.balanceCents, tone: doc.overdue && doc.balanceCents > 0 ? "error" : "default" });
	}
	return tiles;
}
