import { describe, expect, it } from "vitest";
import { activeGroupKey, isGroupOpen, isLinkActive, matchEntries, NAV, NEW_ACTIONS, pageEntries, toggleGroup } from "./nav";

const block = (key: string) => NAV.find((b) => b.key === key)!;
const labels = (key: string) => block(key).items.map((i) => i.label);

describe("the sidebar", () => {
	it("keeps people next to the documents they belong to", () => {
		expect(labels("sales")).toContain("Clients");
		expect(labels("purchases")).toContain("Vendors");
	});

	it("shows at most 14 links before a group is opened", () => {
		const links = NAV.filter((b) => !b.collapsible).flatMap((b) => b.items);
		expect(links.length).toBeLessThanOrEqual(14);
	});

	it("lists every page once", () => {
		const paths = NAV.flatMap((b) => b.items.map((i) => i.to));
		expect(new Set(paths).size).toBe(paths.length);
	});
});

describe("isLinkActive", () => {
	it("covers a page and the records under it", () => {
		expect(isLinkActive("/invoices", "/invoices")).toBe(true);
		expect(isLinkActive("/invoices", "/invoices/12")).toBe(true);
		expect(isLinkActive("/invoices", "/invoices-old")).toBe(false);
	});

	it("marks the dashboard only on the dashboard", () => {
		expect(isLinkActive("/", "/")).toBe(true);
		expect(isLinkActive("/", "/invoices")).toBe(false);
	});
});

describe("groups", () => {
	const none = { open: [], closedActive: null };

	it("finds the group of the current page", () => {
		expect(activeGroupKey("/employees/4")).toBe("payroll");
		expect(activeGroupKey("/settings/payroll")).toBe("payroll");
		expect(activeGroupKey("/settings/pdf")).toBe("settings");
		expect(activeGroupKey("/invoices")).toBeNull();
	});

	it("starts closed, and opens for the page you are on", () => {
		expect(isGroupOpen(none, "reports", null)).toBe(false);
		expect(isGroupOpen(none, "reports", "reports")).toBe(true);
	});

	it("closes again after you leave, unless you opened it yourself", () => {
		expect(isGroupOpen(none, "reports", "payroll")).toBe(false);
		const opened = toggleGroup(none, "reports", null);
		expect(isGroupOpen(opened, "reports", "payroll")).toBe(true);
	});

	it("can be closed while you are on one of its pages", () => {
		const closed = toggleGroup(none, "reports", "reports");
		expect(isGroupOpen(closed, "reports", "reports")).toBe(false);
		expect(isGroupOpen(toggleGroup(closed, "reports", "reports"), "reports", "reports")).toBe(true);
	});

	it("does not stay open when closing one you opened by hand", () => {
		const opened = toggleGroup(none, "reports", null);
		expect(toggleGroup(opened, "reports", "reports").open).toEqual([]);
	});
});

describe("finding a page", () => {
	const find = (q: string) => matchEntries(q, pageEntries(), 5).map((e) => e.label);

	it("matches the start of any word", () => {
		expect(find("rec")).toContain("Recurring invoices");
		expect(find("receiv")).toEqual(["Aged receivables"]);
		expect(find("voices")).toEqual([]);
	});

	it("puts a label that starts with the search first", () => {
		expect(find("inv")[0]).toBe("Invoices");
	});

	it("needs every word", () => {
		expect(find("aged pay")).toEqual(["Aged payables"]);
	});

	it("knows other names for things", () => {
		expect(find("customers")).toContain("Clients");
		expect(find("suppliers")).toContain("Vendors");
		expect(find("p&l")).toContain("Profit & Loss");
		expect(find("letterhead")).toContain("PDF");
	});

	it("names pages clearly outside their group", () => {
		const all = pageEntries().map((e) => e.label);
		expect(all).toContain("Payroll dashboard");
		expect(all).toContain("Payroll settings");
		expect(all.filter((l) => l === "Dashboard")).toHaveLength(1);
	});

	it("reaches a section inside a settings page", () => {
		const hit = matchEntries("bank accounts", pageEntries(), 5)[0]!;
		expect(hit.to).toBe("/settings/company#bank-accounts");
		expect(hit.context).toBe("Business details");
	});

	it("returns nothing for an empty search", () => {
		expect(find("  ")).toEqual([]);
	});

	it("finds New actions by document name or by 'new'", () => {
		const names = (q: string) => matchEntries(q, NEW_ACTIONS, 20).map((e) => e.label);
		expect(names("invoice")[0]).toBe("New invoice");
		expect(names("new")).toHaveLength(NEW_ACTIONS.length);
		expect(names("add client")).toEqual(["New client"]);
	});
});
