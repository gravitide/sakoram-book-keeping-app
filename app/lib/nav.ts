// The app's navigation: one list, read by the sidebar (layouts/default.vue)
// and by Ctrl+K search (components/CommandSearch.vue).
//
// The sidebar is a column of cards ("islands"), one per part of the business,
// and every named part opens and closes. Documents sit next to the people they
// belong to (Clients with sales, Vendors with purchases). Only Sales starts
// open, and as it starts the sidebar fits the default window without scrolling;
// nav.test.ts checks that, so a new row may need room made for it.
//
// Pure, store-free, relative imports only (vitest).

import { pdfSettingsSections } from "./pdf-settings-sections";

/** An #anchor inside a page; shown in the sidebar only while on that page. */
export interface NavSection { hash: string, label: string, icon: string }

export interface NavLink {
	to: string
	label: string
	icon: string
	/** Name to use in search, where the group around it isn't visible. */
	searchLabel?: string
	/** Other words people look for. */
	keywords?: string
	/** Small heading above this link and the ones after it with the same value. */
	group?: string
	sections?: NavSection[]
}

export interface NavBlock {
	key: string
	label?: string
	/** Collapsible blocks without an icon read as a heading, not as a row. */
	icon?: string
	/** The label is a button that opens and closes the links. */
	collapsible?: boolean
	/** Open until the user closes it. */
	startsOpen?: boolean
	/** Shares the card of the block above instead of starting its own. */
	sameCard?: boolean
	items: NavLink[]
}

const THIS_BUSINESS = "This business";
const THIS_APP = "The app";

export const NAV: NavBlock[] = [
	{
		key: "home",
		items: [
			{ to: "/", label: "Dashboard", icon: "i-lucide-layout-dashboard", keywords: "home overview" },
			{ to: "/calendar", label: "Calendar", icon: "i-lucide-calendar-days", keywords: "due dates upcoming" }
		]
	},
	{
		key: "sales",
		label: "Sales",
		collapsible: true,
		startsOpen: true,
		items: [
			{ to: "/quotes", label: "Quotes", icon: "i-lucide-file-text", keywords: "quotations estimates proposals" },
			{ to: "/invoices", label: "Invoices", icon: "i-lucide-receipt", keywords: "billing" },
			{ to: "/recurring-invoices", label: "Recurring invoices", icon: "i-lucide-repeat", keywords: "repeat monthly" },
			{ to: "/credit-notes", label: "Credit notes", icon: "i-lucide-rotate-ccw", keywords: "refunds returns" },
			{ to: "/clients", label: "Clients", icon: "i-lucide-users", keywords: "customers contacts" }
		]
	},
	{
		key: "purchases",
		label: "Purchases",
		collapsible: true,
		items: [
			{ to: "/bills", label: "Bills", icon: "i-lucide-file-input", keywords: "expenses" },
			{ to: "/recurring-bills", label: "Recurring bills", icon: "i-lucide-repeat-2", keywords: "repeat monthly expenses" },
			{ to: "/vendors", label: "Vendors", icon: "i-lucide-store", keywords: "suppliers contacts" },
			{ to: "/categories", label: "Bill categories", icon: "i-lucide-tags", keywords: "expense types" }
		]
	},
	{
		key: "banking",
		label: "Banking",
		collapsible: true,
		items: [
			{ to: "/vouchers", label: "Vouchers", icon: "i-lucide-ticket", keywords: "receipts payments cash money" },
			{ to: "/reconcile", label: "Reconcile", icon: "i-lucide-scale", keywords: "bank statement import reconciliation" }
		]
	},
	{
		key: "payroll",
		label: "Payroll",
		collapsible: true,
		items: [
			{ to: "/payroll/dashboard", label: "Dashboard", searchLabel: "Payroll dashboard", icon: "i-lucide-layout-dashboard" },
			{ to: "/employees", label: "Employees", icon: "i-lucide-users-round", keywords: "staff" },
			{ to: "/payslips", label: "Payslips", icon: "i-lucide-file-spreadsheet", keywords: "salary wages" },
			{
				// Lives under /settings for historical reasons, but people look
				// for it with the rest of payroll.
				to: "/settings/payroll",
				label: "Settings",
				searchLabel: "Payroll settings",
				icon: "i-lucide-calendar-clock",
				sections: [
					{ hash: "#cycle", label: "Cycle template", icon: "i-lucide-calendar-clock" },
					{ hash: "#statutory", label: "EPF / ETF", icon: "i-lucide-landmark" },
					{ hash: "#paye", label: "PAYE (APIT)", icon: "i-lucide-percent" }
				]
			}
		]
	},
	{
		key: "reports",
		label: "Reports",
		collapsible: true,
		items: [
			{ to: "/reports/profit-loss", label: "Profit & Loss", icon: "i-lucide-trending-up", keywords: "p&l pnl income" },
			{ to: "/reports/vat", label: "VAT", searchLabel: "VAT report", icon: "i-lucide-percent", keywords: "tax" },
			{ to: "/reports/aged-receivables", label: "Aged receivables", icon: "i-lucide-clock", keywords: "overdue owed debtors" },
			{ to: "/reports/aged-payables", label: "Aged payables", icon: "i-lucide-clock-alert", keywords: "overdue owe creditors" },
			{ to: "/reports/cash-flow", label: "Cash flow", icon: "i-lucide-arrow-left-right" },
			{ to: "/reports/sales-by-client", label: "Sales by client", icon: "i-lucide-users-round", keywords: "customers" },
			{ to: "/reports/expenses-by-vendor", label: "Expenses by vendor", icon: "i-lucide-store", keywords: "suppliers" },
			{ to: "/reports/payroll-register", label: "Payroll register", icon: "i-lucide-clipboard-list", keywords: "salary" }
		]
	},
	{
		key: "letters",
		items: [
			{ to: "/letters", label: "Letters", icon: "i-lucide-mail", keywords: "correspondence" }
		]
	},
	{
		// Two kinds of settings in one group. "This business" belongs to the
		// open business and mostly travels with its backup; "The app" is
		// per-machine or covers every business.
		key: "settings",
		label: "Settings",
		icon: "i-lucide-settings",
		collapsible: true,
		sameCard: true,
		items: [
			{
				to: "/settings/company",
				label: "Business details",
				icon: "i-lucide-building-2",
				keywords: "company logo currency",
				group: THIS_BUSINESS,
				sections: [
					{ hash: "#company", label: "Name and tax number", icon: "i-lucide-building-2" },
					{ hash: "#logo", label: "Logo", icon: "i-lucide-image" },
					{ hash: "#contact", label: "Contact", icon: "i-lucide-phone" },
					{ hash: "#address", label: "Address", icon: "i-lucide-map-pin" },
					{ hash: "#bank-accounts", label: "Bank accounts", icon: "i-lucide-landmark" },
					{ hash: "#signatures", label: "Signatures", icon: "i-lucide-pen-line" },
					{ hash: "#currency", label: "Currency", icon: "i-lucide-coins" },
					{ hash: "#defaults", label: "New documents", icon: "i-lucide-file-plus" },
					{ hash: "#fiscal-year", label: "Fiscal year", icon: "i-lucide-calendar-range" }
				]
			},
			{
				to: "/settings/documents",
				label: "Quotes & invoices",
				searchLabel: "Quote & invoice settings",
				icon: "i-lucide-files",
				group: THIS_BUSINESS,
				sections: [
					{ hash: "#prepared-by", label: "Prepared by", icon: "i-lucide-pen-line" },
					{ hash: "#invoice-note", label: "Invoice note", icon: "i-lucide-receipt-text" },
					{ hash: "#quote-note", label: "Quote note", icon: "i-lucide-file-text" }
				]
			},
			{
				to: "/settings/pdf",
				label: "PDF",
				icon: "i-lucide-file-text",
				keywords: "letterhead template page design",
				group: THIS_BUSINESS,
				sections: pdfSettingsSections()
			},
			{
				to: "/settings/letters",
				label: "Letters",
				searchLabel: "Letter settings",
				icon: "i-lucide-mail",
				group: THIS_BUSINESS,
				sections: [
					{ hash: "#categories", label: "Categories", icon: "i-lucide-tags" },
					{ hash: "#page-design", label: "Page design", icon: "i-lucide-layout-template" }
				]
			},
			{
				to: "/settings/security",
				label: "Security",
				icon: "i-lucide-shield-check",
				keywords: "password encryption lock",
				group: THIS_BUSINESS,
				sections: [
					{ hash: "#encryption", label: "Database encryption", icon: "i-lucide-database" },
					{ hash: "#pdf-protection", label: "PDF protection", icon: "i-lucide-file-text" }
				]
			},
			{
				to: "/settings/maintenance",
				label: "Maintenance",
				icon: "i-lucide-database",
				group: THIS_BUSINESS,
				sections: [
					{ hash: "#optimize", label: "Optimize", icon: "i-lucide-sparkles" },
					{ hash: "#integrity", label: "Check integrity", icon: "i-lucide-shield-check" }
				]
			},
			{
				to: "/settings/appearance",
				label: "Appearance",
				icon: "i-lucide-palette",
				keywords: "dark light",
				group: THIS_APP,
				sections: [
					{ hash: "#theme", label: "Theme", icon: "i-lucide-sun-moon" },
					{ hash: "#zoom", label: "Zoom", icon: "i-lucide-zoom-in" },
					{ hash: "#theme-color", label: "Theme color", icon: "i-lucide-palette" },
					{ hash: "#ui-font", label: "UI font", icon: "i-lucide-type" }
				]
			},
			{ to: "/settings/businesses", label: "Businesses", icon: "i-lucide-briefcase", keywords: "switch companies export import", group: THIS_APP },
			{ to: "/settings/backup", label: "Backup", icon: "i-lucide-cloud-upload", keywords: "google drive restore", group: THIS_APP },
			{ to: "/settings/developer", label: "Developer", icon: "i-lucide-code-xml", group: THIS_APP }
		]
	}
];

/** The blocks, grouped into the cards they are drawn on. */
export const ISLANDS: NavBlock[][] = NAV.reduce<NavBlock[][]>((cards, block) => {
	if (block.sameCard) cards.at(-1)?.push(block);
	else cards.push([block]);
	return cards;
}, []);

// --- Where am I ------------------------------------------------------------

/** A link owns its page and everything under it (`/employees/12`). */
export function isLinkActive(to: string, path: string): boolean {
	return path === to || (to !== "/" && path.startsWith(`${to}/`));
}

/** Key of the collapsible group the page belongs to, if any. */
export function activeGroupKey(path: string): string | null {
	return NAV.find((b) => b.collapsible && b.items.some((i) => isLinkActive(i.to, path)))?.key ?? null;
}

// --- Open and closed groups ------------------------------------------------
// A group is open when the user opened it (or it starts open and they haven't
// closed it), or while they are on one of its pages. The second kind closes by
// itself on leaving, so visiting a report doesn't leave eight more rows in the
// sidebar for the rest of the day.

export interface NavGroupState {
	/** Groups the user opened (true) or closed (false). Remembered between sessions. */
	choices: Record<string, boolean>
	/** The current page's group, if the user closed it. Cleared on leaving it. */
	closedActive: string | null
}

export function isGroupOpen(state: NavGroupState, key: string, activeKey: string | null): boolean {
	const chosen = state.choices[key] ?? NAV.find((b) => b.key === key)?.startsOpen ?? false;
	return chosen || (key === activeKey && state.closedActive !== key);
}

export function toggleGroup(state: NavGroupState, key: string, activeKey: string | null): NavGroupState {
	if (isGroupOpen(state, key, activeKey)) {
		return { choices: { ...state.choices, [key]: false }, closedActive: key === activeKey ? key : state.closedActive };
	}
	return { choices: { ...state.choices, [key]: true }, closedActive: state.closedActive === key ? null : state.closedActive };
}

/** The saved choices. Before v0.179 only a list of the opened groups was saved. */
export function readGroupChoices(raw: string | null): Record<string, boolean> {
	let saved: unknown;
	try {
		saved = JSON.parse(raw ?? "{}");
	} catch {
		return {};
	}
	if (Array.isArray(saved)) return Object.fromEntries(saved.filter((k) => typeof k === "string").map((k) => [k, true]));
	if (typeof saved !== "object" || saved === null) return {};
	return Object.fromEntries(Object.entries(saved).filter(([, open]) => typeof open === "boolean"));
}

// --- Search ----------------------------------------------------------------

export interface NavEntry {
	label: string
	to: string
	icon: string
	/** Where the entry lives: a group, or the page a section is on. */
	context?: string
	keywords?: string
}

const NEW = "new add create";

/** Everything that can be created, as shown in search. */
export const NEW_ACTIONS: NavEntry[] = [
	{ label: "New quote", to: "/quotes?new=1", icon: "i-lucide-file-text", keywords: `${NEW} quotation estimate` },
	{ label: "New invoice", to: "/invoices?new=1", icon: "i-lucide-receipt", keywords: NEW },
	{ label: "New bill", to: "/bills?new=1", icon: "i-lucide-file-input", keywords: `${NEW} expense` },
	{ label: "New voucher", to: "/vouchers/new", icon: "i-lucide-ticket", keywords: `${NEW} receipt payment record` },
	{ label: "New payslip", to: "/payslips?new=1", icon: "i-lucide-file-spreadsheet", keywords: `${NEW} salary` },
	{ label: "New credit note", to: "/credit-notes?new=1", icon: "i-lucide-rotate-ccw", keywords: `${NEW} refund` },
	{ label: "New letter", to: "/letters?new=1", icon: "i-lucide-mail", keywords: NEW },
	{ label: "New client", to: "/clients/new", icon: "i-lucide-users", keywords: `${NEW} customer` },
	{ label: "New vendor", to: "/vendors/new", icon: "i-lucide-store", keywords: `${NEW} supplier` },
	{ label: "New employee", to: "/employees/new", icon: "i-lucide-users-round", keywords: `${NEW} staff` },
	{ label: "New recurring invoice", to: "/recurring-invoices?new=1", icon: "i-lucide-repeat", keywords: NEW },
	{ label: "New recurring bill", to: "/recurring-bills?new=1", icon: "i-lucide-repeat-2", keywords: NEW }
];

/** Every page, and every section inside a page. */
export function pageEntries(): NavEntry[] {
	return NAV.flatMap((block) => block.items.flatMap((item): NavEntry[] => [
		{
			label: item.searchLabel ?? item.label,
			to: item.to,
			icon: item.icon,
			context: block.collapsible ? block.label : undefined,
			keywords: item.keywords
		},
		...(item.sections ?? []).map((s) => ({
			label: s.label,
			to: `${item.to}${s.hash}`,
			icon: s.icon,
			context: item.searchLabel ?? item.label
		}))
	]));
}

const words = (text: string | undefined): string[] =>
	(text ?? "").toLowerCase().split(/[^\p{L}\p{N}&]+/u).filter(Boolean);

/**
 * Entries where every typed word starts some word of the label, its other
 * names or its context. Best first: the label starts with the search, then the
 * label contains it, then another name, then only the context.
 */
export function matchEntries(query: string, entries: readonly NavEntry[], limit: number): NavEntry[] {
	const tokens = words(query);
	if (tokens.length === 0) return [];
	const startsSome = (token: string, list: string[]) => list.some((w) => w.startsWith(token));
	return entries
		.flatMap((entry) => {
			const label = words(entry.label);
			const names = [...label, ...words(entry.keywords)];
			const all = [...names, ...words(entry.context)];
			if (!tokens.every((t) => startsSome(t, all))) return [];
			let score = 3;
			if (entry.label.toLowerCase().startsWith(query.trim().toLowerCase())) score = 0;
			else if (tokens.every((t) => startsSome(t, label))) score = 1;
			else if (tokens.every((t) => startsSome(t, names))) score = 2;
			return [{ entry, score }];
		})
		.sort((a, b) => a.score - b.score)
		.slice(0, limit)
		.map((m) => m.entry);
}
