import { describe, expect, it } from "vitest";
import { DEFAULT_THEME_COLOR, isHexColor, THEME_COLORS, themeHex, uiFontStack } from "./theme";

describe("isHexColor", () => {
	it("accepts 6-digit and 3-digit hex, case-insensitively", () => {
		expect(isHexColor("#1d4ed8")).toBe(true);
		expect(isHexColor("#1D4ED8")).toBe(true);
		expect(isHexColor("#fff")).toBe(true);
	});

	it("tolerates surrounding whitespace", () => {
		expect(isHexColor("  #1d4ed8  ")).toBe(true);
	});

	it("rejects malformed values", () => {
		expect(isHexColor("#12345")).toBe(false);
		expect(isHexColor("#12")).toBe(false);
		expect(isHexColor("1d4ed8")).toBe(false);
		expect(isHexColor("#gggggg")).toBe(false);
		expect(isHexColor("blue")).toBe(false);
		expect(isHexColor("")).toBe(false);
		expect(isHexColor(null)).toBe(false);
		expect(isHexColor(undefined)).toBe(false);
	});
});

describe("themeHex", () => {
	it("resolves a preset name to its hex", () => {
		const blue = THEME_COLORS.find((c) => c.value === "blue")!;
		expect(themeHex("blue")).toBe(blue.hex);
	});

	it("passes a custom hex straight through", () => {
		expect(themeHex("#1d4ed8")).toBe("#1d4ed8");
	});

	it("normalises case and trims a custom hex", () => {
		expect(themeHex("  #AABBCC  ")).toBe("#aabbcc");
	});

	// The whole point of the passthrough: without it these would silently
	// render the fallback on every generated PDF.
	it("does not fall back for a valid custom hex", () => {
		expect(themeHex("#000000")).toBe("#000000");
		expect(themeHex("#fff")).toBe("#fff");
	});

	it("falls back to Petrol for malformed or unknown values", () => {
		const petrol = THEME_COLORS.find((c) => c.label === "Petrol")?.hex;
		expect(petrol).toBeDefined();
		for (const v of ["#12345", "nonsense", null, undefined]) expect(themeHex(v)).toBe(petrol);
	});
});

describe("default theme colour", () => {
	it("is not red, which means overdue, expense and delete", () => {
		expect(DEFAULT_THEME_COLOR).toBe("cyan");
		expect(THEME_COLORS.find((c) => c.value === DEFAULT_THEME_COLOR)?.label).toBe("Petrol");
	});
});

describe("uiFontStack", () => {
	it("puts the chosen UI font first, then the bundled fallbacks", () => {
		expect(uiFontStack("Inter Tight")).toBe("'Inter Tight', 'Akt', 'Inter', system-ui, sans-serif");
	});

	it("falls back to Akt when none is set", () => {
		expect(uiFontStack(null)).toBe("'Akt', 'Akt', 'Inter', system-ui, sans-serif");
		expect(uiFontStack("  ")).toBe("'Akt', 'Akt', 'Inter', system-ui, sans-serif");
	});
});
