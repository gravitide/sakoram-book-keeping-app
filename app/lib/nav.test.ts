import { describe, expect, it } from "vitest";
import { activeGroupKey, isGroupOpen, ISLANDS, isLinkActive, matchEntries, NAV, NEW_ACTIONS, pageEntries, readGroupChoices, toggleGroup } from "./nav";

const block = (key: string) => NAV.find((b) => b.key === key)!;
const labels = (key: string) => block(key).items.map((i) => i.label);

describe("the sidebar", () => {
	it("keeps people next to the documents they belong to", () => {
		expect(labels("sales")).toContain("Clients");
		expect(labels("purchases")).toContain("Vendors");
	});

	it("fits the default window as it starts, with room for a small group", () => {
		// 30px rows, 8px gaps, 8px of card padding and border, in the 620px that
		// the 1280x800 window leaves between the search box and the logo.
		const open = [...NAV.filter((b) => b.startsOpen).map((b) => b.key), "banking"];
		const rows = NAV.flatMap((b) => [
			...(b.collapsible ? ["heading"] : []),
			...(!b.collapsible || open.includes(b.key) ? b.items : [])
		]).length;
		expect(rows * 30 + ISLANDS.length * 8 + (ISLANDS.length - 1) * 8).toBeLessThanOrEqual(620);
	});

	it("gives every named part its own card, and the leftovers share the last", () => {
		expect(ISLANDS.map((blocks) => blocks.map((b) => b.key).join("+"))).toEqual([
			"home",
			"sales",
			"purchases",
			"banking",
			"payroll",
			"reports",
			"letters+settings"
		]);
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
	const none = { choices: {}, closedActive: null };

	it("finds the group of the current page", () => {
		expect(activeGroupKey("/employees/4")).toBe("payroll");
		expect(activeGroupKey("/settings/payroll")).toBe("payroll");
		expect(activeGroupKey("/settings/pdf")).toBe("settings");
		expect(activeGroupKey("/invoices/12")).toBe("sales");
		expect(activeGroupKey("/letters")).toBeNull();
	});

	it("starts with only Sales open", () => {
		const open = NAV.filter((b) => b.collapsible && isGroupOpen(none, b.key, null)).map((b) => b.key);
		expect(open).toEqual(["sales"]);
	});

	it("opens for the page you are on", () => {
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
		const closed = toggleGroup(opened, "reports", "reports");
		expect(isGroupOpen(closed, "reports", null)).toBe(false);
	});

	it("keeps Sales closed once you close it", () => {
		const closed = toggleGroup(none, "sales", null);
		expect(isGroupOpen(closed, "sales", null)).toBe(false);
		expect(isGroupOpen({ choices: readGroupChoices(JSON.stringify(closed.choices)), closedActive: null }, "sales", null)).toBe(false);
	});
});

describe("remembered groups", () => {
	it("reads the list older versions saved, leaving Sales open", () => {
		const choices = readGroupChoices("[\"reports\"]");
		expect(choices).toEqual({ reports: true });
		expect(isGroupOpen({ choices, closedActive: null }, "sales", null)).toBe(true);
	});

	it("ignores anything it can't use", () => {
		expect(readGroupChoices(null)).toEqual({});
		expect(readGroupChoices("{oops")).toEqual({});
		expect(readGroupChoices("null")).toEqual({});
		expect(readGroupChoices("{\"sales\":\"no\",\"banking\":true}")).toEqual({ banking: true });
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
