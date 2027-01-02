// Contrast guard for the colour tokens in main.css (WCAG 2.2 AA: 4.5:1 text).
//
// Reads the REAL stylesheet and Tailwind palette, so a token that gets too pale
// fails here rather than on screen. Covers every accent a business can pick.

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildPrimaryRamp, SHADES } from "./color-ramp";
import { THEME_COLORS } from "./theme";

const MAIN_CSS = readFileSync("app/assets/css/main.css", "utf8");
const TAILWIND = readFileSync("node_modules/tailwindcss/theme.css", "utf8");

type Triple = [number, number, number];
type Mode = "light" | "dark";

/** NuxtUI's own palette names for the status colours (app.config sets none). */
const STATUS_PALETTE = { success: "green", warning: "yellow", info: "blue", error: "red" };
const STATUSES = Object.keys(STATUS_PALETTE) as Array<keyof typeof STATUS_PALETTE>;
/** What NuxtUI gives dark mode where main.css sets nothing. */
const DARK_DEFAULTS: Record<string, string> = {
	"--ui-bg": "var(--color-zinc-900)",
	"--ui-bg-muted": "var(--color-zinc-800)",
	"--ui-success": "var(--ui-color-success-400)",
	"--ui-warning": "var(--ui-color-warning-400)"
};

function declarations(css: string, selector: string): Record<string, string> {
	const start = css.indexOf(`\n${selector} {`);
	if (start < 0) return {};
	const block = css.slice(start, css.indexOf("\n}", start)).replace(/\/\*[\s\S]*?\*\//g, "");
	return Object.fromEntries([...block.matchAll(/(--[\w-]+):([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]));
}

const PALETTE = Object.fromEntries(
	[...TAILWIND.matchAll(/(--color-[a-z]+-\d+):([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()])
);

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGamma = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

function oklabToSrgb([L, a, b]: Triple): Triple {
	const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
	const linear = [
		4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
		-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
		-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
	];
	return linear.map((v) => toGamma(Math.min(1, Math.max(0, v)))) as Triple;
}

function srgbToOklab(rgb: Triple): Triple {
	const [r, g, b] = rgb.map(toLinear) as Triple;
	const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
	const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
	const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
	return [
		0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
		1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
		0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s
	];
}

/** A theme: every token main.css sets for a mode, with one accent applied. */
function theme(mode: Mode, accent: Record<number, string>) {
	const vars: Record<string, string> = {
		...PALETTE,
		...(mode === "dark" ? DARK_DEFAULTS : {}),
		...declarations(MAIN_CSS, mode === "light" ? "html:not(.dark)" : "html.dark")
	};
	for (const shade of SHADES) {
		vars[`--ui-color-primary-${shade}`] = accent[shade]!;
		for (const s of STATUSES) vars[`--ui-color-${s}-${shade}`] = `var(--color-${STATUS_PALETTE[s]}-${shade})`;
	}
	const resolve = (value: string): Triple => {
		const ref = /^var\((--[\w-]+)\)$/.exec(value);
		if (ref) {
			if (!vars[ref[1]!]) throw new Error(`${mode}: ${ref[1]} is not set`);
			return resolve(vars[ref[1]!]!);
		}
		const mix = /^color-mix\(in oklab, (\S+?\)?)(?: (\d+)%)?, (\S+)\)$/.exec(value);
		if (mix) {
			const share = mix[2] ? Number(mix[2]) / 100 : 0.5;
			const [x, y] = [srgbToOklab(resolve(mix[1]!)), srgbToOklab(resolve(mix[3]!))];
			return oklabToSrgb(x.map((v, i) => v * share + y[i]! * (1 - share)) as Triple);
		}
		const lch = /^oklch\(([\d.]+)(%?) ([\d.]+) ([\d.]+)\)$/.exec(value);
		if (lch) {
			const [L, C, h] = [Number(lch[1]) / (lch[2] ? 100 : 1), Number(lch[3]), (Number(lch[4]) * Math.PI) / 180];
			return oklabToSrgb([L, C * Math.cos(h), C * Math.sin(h)]);
		}
		if (/^#[0-9a-f]{6}$/i.test(value)) return [1, 3, 5].map((i) => Number.parseInt(value.slice(i, i + 2), 16) / 255) as Triple;
		throw new Error(`cannot read colour "${value}"`);
	};
	return (token: string) => resolve(token.startsWith("--") ? `var(${token})` : token);
}

const luminance = (rgb: Triple) => {
	const [r, g, b] = rgb.map(toLinear) as Triple;
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
function contrast(a: Triple, b: Triple): number {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
	return (hi + 0.05) / (lo + 0.05);
}
const over = (top: Triple, alpha: number, under: Triple) =>
	top.map((v, i) => v * alpha + under[i]! * (1 - alpha)) as Triple;

const named = (name: string) => Object.fromEntries(SHADES.map((s) => [s, `var(--color-${name}-${s})`]));
const ACCENTS: Array<[string, Record<number, string>]> = [
	...THEME_COLORS.map((c): [string, Record<number, string>] => [c.label, named(c.value)]),
	...["#00ffff", "#00ff00", "#ffff00", "#ff00ff", "#808080"].map((hex): [string, Record<number, string>] => [`custom ${hex}`, buildPrimaryRamp(hex)])
];
const SURFACES = { light: ["--ui-bg", "--ui-bg-muted", "--ui-bg-accented"], dark: ["--ui-bg", "--ui-bg-muted"] };
/** What sits on a filled button or chip: NuxtUI's text-inverted. */
const ON_FILL = { light: "#ffffff", dark: "var(--color-zinc-900)" };

describe.each(["light", "dark"] as const)("%s theme contrast", (mode) => {
	it.each(["--ui-text-muted", "--ui-text-dimmed"])("%s is readable on every surface", (token) => {
		const c = theme(mode, named("cyan"));
		for (const surface of SURFACES[mode]) expect(contrast(c(token), c(surface)), surface).toBeGreaterThanOrEqual(4.5);
	});

	it.each(STATUSES)("%s is readable on surfaces, on its tint and as a fill", (status) => {
		const c = theme(mode, named("cyan"));
		const color = c(`--ui-${status}`);
		for (const surface of [...SURFACES[mode], `--tint-${status}`]) {
			expect(contrast(color, c(surface)), surface).toBeGreaterThanOrEqual(4.5);
		}
		expect(contrast(c(ON_FILL[mode]), color), "fill").toBeGreaterThanOrEqual(4.5);
	});

	it.each(ACCENTS)("accent %s is readable on surfaces, on its tint and as a button", (_, accent) => {
		const c = theme(mode, accent);
		const color = c("--ui-primary");
		for (const surface of SURFACES[mode]) expect(contrast(color, c(surface)), surface).toBeGreaterThanOrEqual(4.5);
		// The active menu item and chips: text on a 15% tint of itself.
		expect(contrast(color, over(color, 0.15, c("--ui-bg"))), "tint").toBeGreaterThanOrEqual(4.5);
		expect(contrast(c(ON_FILL[mode]), color), "button").toBeGreaterThanOrEqual(4.5);
		expect(contrast(c(ON_FILL[mode]), over(color, 0.9, c("--ui-bg-muted"))), "hovered button").toBeGreaterThanOrEqual(4.5);
	});
});
