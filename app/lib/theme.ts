// Single source of truth for the theme-color picker.
//
// The same name (e.g. "blue") is sent to:
//   - NuxtUI:    appConfig.ui.colors.primary = name  → drives all UI accents
//   - The PDF:   data.theme_color = THEME_HEX[name]  → drives the header rule
//                                                       + accents in document.typ
//                                                       and voucher.typ
//
// The PDF hex is the -500 Tailwind shade, except Petrol: that is Tailwind's
// cyan scale used at its dark end, and cyan-500 would be a different colour.

export type ThemeColor
	= | "red"
		| "orange"
		| "amber"
		| "green"
		| "emerald"
		| "cyan"
		| "sky"
		| "blue"
		| "violet";

/**
 * Where an unrecognised stored colour lands. Shared so the applied accent,
 * the swatch the picker shows as selected, and the PDF hex fallback can't
 * drift apart. Not red: that means overdue, expense and delete.
 */
export const DEFAULT_THEME_COLOR: ThemeColor = "cyan";

export const THEME_COLORS: ReadonlyArray<{ value: ThemeColor, label: string, hex: string }> = [
	{ value: "red", label: "Red", hex: "#ef4444" },
	{ value: "orange", label: "Orange", hex: "#f97316" },
	{ value: "amber", label: "Amber", hex: "#f59e0b" },
	{ value: "green", label: "Green", hex: "#22c55e" },
	{ value: "emerald", label: "Emerald", hex: "#10b981" },
	{ value: "cyan", label: "Petrol", hex: "#005f78" },
	{ value: "sky", label: "Sky", hex: "#0ea5e9" },
	{ value: "blue", label: "Blue", hex: "#3b82f6" },
	{ value: "violet", label: "Violet", hex: "#8b5cf6" }
] as const;

/**
 * True for `#rgb` / `#rrggbb`, case-insensitive, surrounding space tolerated.
 * Exported because the settings page needs the same rule to decide whether
 * the custom-colour row is the active selection.
 */
/**
 * The CSS font stack for the app's UI font (company_settings.ui_font): the
 * chosen font, then the bundled Akt and Inter (always there), then the
 * system's. Akt when none is chosen.
 */
export const uiFontStack = (font: string | null | undefined): string =>
	`'${font?.trim() || "Akt"}', 'Akt', 'Inter', system-ui, sans-serif`;

export const isHexColor = (v: string | null | undefined): boolean =>
	typeof v === "string" && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(v.trim());

export const themeHex = (name: string | null | undefined): string => {
	// A custom PDF accent is stored as a literal hex in the same column that
	// otherwise holds a preset name — pass it straight through. Without this
	// the lookup below misses and EVERY generated PDF silently renders the
	// fallback colour.
	if (isHexColor(name)) return name!.trim().toLowerCase();
	const found = THEME_COLORS.find((c) => c.value === name);
	return found?.hex ?? THEME_COLORS.find((c) => c.value === DEFAULT_THEME_COLOR)!.hex;
};

// The PDF accent is split from the UI theme colour (company_settings has a
// dedicated `pdf_theme_color`), so a business can run, say, a green app UI
// with red invoices. Businesses that predate the split — or haven't picked a
// separate PDF colour yet — fall back to their UI theme_color, so nothing
// changes visually until they choose. Every PDF payload builder resolves its
// accent through here.
export const pdfThemeHex = (
	settings: { pdf_theme_color?: string | null, theme_color?: string | null } | null | undefined
): string => themeHex(settings?.pdf_theme_color ?? settings?.theme_color);

export const isValidThemeColor = (name: string | null | undefined): name is ThemeColor =>
	THEME_COLORS.some((c) => c.value === name);
