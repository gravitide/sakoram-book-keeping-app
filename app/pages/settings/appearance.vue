<template>
	<div class="select-none">
		<!-- select-none on the page root: static labels and copy aren't
			selectable; form fields stay selectable via the input rule
			in main.css. -->
		<!-- Two cards, split by where a setting is kept, because that decides
			how it behaves: "This computer" applies at once, "This business" is
			saved with the business and needs the save bar. One row per setting;
			a row stacks when the CARD gets narrow (container query), so a high
			zoom counts as well as a small window. -->

		<header class="mb-6 max-w-4xl mx-auto">
			<h1 class="text-2xl font-semibold">
				Appearance
			</h1>
			<p class="text-sm text-(--ui-text-muted)">
				How Sakoram looks on screen. Fonts for PDFs are set under Settings → PDF.
			</p>
		</header>

		<div class="max-w-4xl mx-auto">
			<div class="space-y-6">
				<UCard :ui="CARD_UI">
					<template #header>
						<h2 class="font-medium">
							This computer
						</h2>
						<p class="text-xs text-(--ui-text-muted) mt-1">
							Applies right away, for every business you open here.
						</p>
					</template>

					<section id="theme" :class="ROW">
						<div>
							<h3 class="text-sm font-medium">
								Theme
							</h3>
							<p class="text-xs text-(--ui-text-muted) mt-1">
								System follows your computer's own light or dark setting.
							</p>
						</div>
						<div class="flex flex-wrap gap-3">
							<button
								v-for="t in THEME_OPTIONS"
								:key="t.value"
								type="button"
								class="w-32 rounded-lg border-2 p-1 text-left transition cursor-pointer"
								:class="colorMode.preference === t.value
									? 'border-(--ui-primary)'
									: 'border-(--ui-border) hover:border-(--ui-border-accented)'"
								:aria-pressed="colorMode.preference === t.value"
								@click="colorMode.preference = t.value"
							>
								<!-- A tiny window in that theme's own colours, so a choice
									looks the same whichever theme is on now. System
									shows half of each. -->
								<span class="flex h-16 overflow-hidden rounded" aria-hidden="true">
									<span
										v-for="look in t.looks"
										:key="look"
										class="flex flex-1 gap-1 p-1.5"
										:style="{ backgroundColor: LOOKS[look].page }"
									>
										<span class="w-1/4 rounded-xs" :style="{ backgroundColor: LOOKS[look].card }" />
										<span class="flex flex-1 flex-col gap-1 rounded-xs p-1" :style="{ backgroundColor: LOOKS[look].card }">
											<span class="h-1 w-3/4 rounded-full" :style="{ backgroundColor: LOOKS[look].text }" />
											<span class="h-1 w-1/2 rounded-full opacity-50" :style="{ backgroundColor: LOOKS[look].text }" />
											<span class="mt-auto h-1.5 w-1/3 rounded-full bg-(--ui-primary)" />
										</span>
									</span>
								</span>
								<span
									class="flex items-center gap-1.5 px-1 pt-1.5 pb-0.5 text-sm"
									:class="colorMode.preference === t.value ? 'text-(--ui-primary) font-medium' : ''"
								>
									<UIcon :name="t.icon" class="size-4" />
									{{ t.label }}
								</span>
							</button>
						</div>
					</section>

					<section id="zoom" :class="ROW">
						<div>
							<h3 class="text-sm font-medium">
								Zoom
							</h3>
							<p class="text-xs text-(--ui-text-muted) mt-1">
								Makes text, icons and spacing bigger or smaller. Changes
								when you let go. The title bar and PDFs stay the same size.
							</p>
						</div>
						<div class="min-w-0">
							<SteppedSlider
								:model-value="zoomLevel"
								:steps="ZOOM_LEVELS"
								unit="%"
								label="Zoom"
								@update:model-value="setZoomLevel($event as ZoomLevel)"
							/>
							<!-- Keeps its place when hidden, so nothing below moves. -->
							<UButton
								variant="link"
								color="neutral"
								size="xs"
								icon="i-lucide-rotate-ccw"
								class="mt-2 px-0"
								:class="zoomLevel === DEFAULT_ZOOM ? 'invisible' : ''"
								@click="setZoomLevel(DEFAULT_ZOOM)"
							>
								Back to {{ DEFAULT_ZOOM }}%
							</UButton>
						</div>
					</section>
				</UCard>

				<UCard :ui="CARD_UI">
					<template #header>
						<h2 class="font-medium">
							This business
						</h2>
						<p class="text-xs text-(--ui-text-muted) mt-1">
							Saved with {{ store.businessName }}, so each business can look different.
						</p>
					</template>

					<section id="theme-color" :class="ROW">
						<div>
							<h3 class="text-sm font-medium">
								Theme color
							</h3>
							<p class="text-xs text-(--ui-text-muted) mt-1">
								Buttons, links and highlights. PDFs use it too, unless you
								choose a separate color under Settings → PDF.
							</p>
						</div>
						<div class="min-w-0">
							<div class="flex flex-wrap gap-x-3 gap-y-3">
								<button
									v-for="c in colors"
									:key="c.value"
									type="button"
									class="group flex w-12 flex-col items-center gap-1.5 rounded-md cursor-pointer"
									:aria-pressed="themeColor === c.value"
									@click="themeColor = c.value"
								>
									<span
										class="size-9 rounded-full border-2 transition"
										:class="themeColor === c.value ? 'border-(--ui-text) scale-110' : 'border-(--ui-border) group-hover:border-(--ui-text-muted)'"
										:style="{ backgroundColor: c.hex }"
									/>
									<span class="text-xs" :class="themeColor === c.value ? 'text-(--ui-text) font-medium' : 'text-(--ui-text-muted)'">
										{{ c.label }}
									</span>
								</button>
							</div>

							<!-- Custom accent. The native colour input opens the OS picker
								(no dependency, works offline); the hex field is for pasting
								an exact brand colour, which is the more common case. The
								input hides inside the swatch label so the click target
								matches the circles above — a bare colour input renders
								as an OS-styled control that would look nothing like them. -->
							<div class="mt-5 flex items-center gap-3 pl-1.5">
								<label
									class="size-9 rounded-full border-2 shrink-0 cursor-pointer transition relative overflow-hidden focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-(--ui-primary)"
									:class="isCustomColor ? 'border-(--ui-text) scale-110' : 'border-(--ui-border) hover:border-(--ui-text-muted)'"
									:style="{ backgroundColor: currentHex }"
									title="Pick a custom color"
								>
									<input
										v-model="customColorWell"
										type="color"
										aria-label="Pick a custom color"
										class="absolute inset-0 opacity-0 cursor-pointer"
									>
								</label>
								<div class="text-sm" :class="isCustomColor ? 'text-(--ui-text) font-medium' : 'text-(--ui-text-muted)'">
									Your own color
								</div>
								<UInput
									:model-value="customHexDraft"
									placeholder="#1d4ed8"
									aria-label="Your own color, as a hex code"
									class="w-32"
									@update:model-value="onHexInput(String($event))"
								/>
							</div>
						</div>
					</section>

					<section id="ui-font" :class="ROW">
						<div>
							<h3 class="text-sm font-medium">
								UI font
							</h3>
							<p class="text-xs text-(--ui-text-muted) mt-1">
								Bundled fonts always work. System fonts, and any other name
								you type, only work if they're installed on this computer.
							</p>
						</div>
						<div class="min-w-0">
							<USelectMenu
								v-model="uiFont"
								:items="fontOptions"
								value-key="value"
								label-key="label"
								icon="i-lucide-type"
								class="w-full"
								aria-label="UI font"
								create-item
								:search-input="{ placeholder: 'Search or type a font name…' }"
								@create="uiFont = String($event)"
							>
								<template #item-label="{ item }">
									<span :style="{ fontFamily: `'${item.value}', ${item.mono ? 'monospace' : 'sans-serif'}` }">
										{{ item.label }}
									</span>
								</template>
							</USelectMenu>

							<div :style="{ fontFamily: previewFontStack }" class="mt-3 rounded-md border border-(--ui-border) bg-(--ui-bg-muted) p-4">
								<div class="text-xs text-(--ui-text-muted)">
									Invoice INV-0042
								</div>
								<div class="mt-1 text-2xl font-semibold tabular-nums">
									{{ formatMoney(123456789) }}
								</div>
								<div class="mt-1 text-sm">
									The quick brown fox jumps over the lazy dog. 0123456789
								</div>
							</div>
						</div>
					</section>
				</UCard>
			</div>

			<!-- Sticky save bar — same pattern as the other detail / settings
				pages. Fades in when the form is dirty; live preview already
				shows the font/colour change, the bar just persists it. -->
			<div
				class="sticky bottom-0 -mx-2 mt-6 transition-all duration-200"
				:class="dirty
					? 'opacity-100 translate-y-0 pointer-events-auto'
					: 'opacity-0 translate-y-3 pointer-events-none'"
			>
				<div class="rounded-xl backdrop-blur-md bg-(--ui-bg)/90 border-2 border-(--ui-primary)/50 shadow-2xl px-4 py-3 flex items-center justify-between gap-4">
					<div class="flex items-center gap-2 text-sm">
						<span class="relative flex size-2">
							<span class="absolute inline-flex h-full w-full rounded-full bg-(--ui-warning) opacity-75 animate-ping" />
							<span class="relative inline-flex size-2 rounded-full bg-(--ui-warning)" />
						</span>
						<span class="text-(--ui-text)">Unsaved changes</span>
					</div>
					<div class="flex items-center gap-2">
						<UButton
							variant="ghost"
							color="neutral"
							:disabled="saving"
							@click="reset"
						>
							Discard
						</UButton>
						<UButton :loading="saving" :disabled="!dirty" icon="i-lucide-save" @click="onSave">
							Save changes
						</UButton>
					</div>
				</div>
			</div>
		</div>
	</div>
</template>

<script setup lang="ts">
// Appearance settings. Theme and zoom are per machine and apply at once; the
// UI font (free-text) and theme color (curated set) belong to the business.
// Saving those mutates the global appConfig and CSS variable, so the change
// is visible immediately app-wide. Persisted to company_settings so it
// sticks across launches.

	import type { ZoomLevel } from "~/composables/useUiState";
	import { DEFAULT_ZOOM, useUiState, ZOOM_LEVELS } from "~/composables/useUiState";
	import { applyPrimaryColor } from "~/lib/color-ramp";
	import { BUNDLED_FONTS, isBundledFont } from "~/lib/fonts";
	import { formatMoney } from "~/lib/money";
	import { DEFAULT_THEME_COLOR, isHexColor, isValidThemeColor, THEME_COLORS, themeHex } from "~/lib/theme";
	import { useSettingsStore } from "~/stores/settings";

	definePageMeta({ title: "Appearance" });

	const store = useSettingsStore();
	const toast = useToast();
	const appConfig = useAppConfig() as { ui: { colors: { primary: string } } };
	// Zoom is a per-machine UI preference (localStorage-backed) rather
	// than a per-tenant business field. Sits on this page since it's
	// part of the same 'how the app looks' bucket the user expects.
	const { zoomLevel, setZoomLevel } = useUiState();
	// Color mode (light / dark / system) — backed by @nuxtjs/color-mode
	// which persists the choice to localStorage and flips the `.dark`
	// class on <html> in real time. Per-machine, not per-tenant.
	const colorMode = useColorMode();
	const THEME_OPTIONS = [
		{ value: "system", label: "System", icon: "i-lucide-monitor", looks: ["light", "dark"] },
		{ value: "light", label: "Light", icon: "i-lucide-sun", looks: ["light"] },
		{ value: "dark", label: "Dark", icon: "i-lucide-moon", looks: ["dark"] }
	] as const;
	// Fixed copies of the two themes' surfaces (main.css), for the tiles.
	const LOOKS = {
		light: { page: "#f4efe2", card: "#fffefa", text: "#5c5548" },
		dark: { page: "#27272a", card: "#18181b", text: "#b4b4bd" }
	};

	const CARD_UI = { body: "p-0! @container divide-y divide-(--ui-border)" };
	const ROW = "scroll-mt-6 grid gap-x-8 gap-y-4 p-6 @2xl:grid-cols-[13rem_1fr]";

	await store.ensureLoaded();

	const colors = THEME_COLORS;
	// Bundled fonts ship with the app via @font-face (UI) and Typst's
	// --font-path arg (PDF) — guaranteed to render regardless of what's
	// installed locally. System fonts are common picks but only render
	// when present on the user's machine; the cascade falls back to the
	// bundled Akt (the current default — see migration 0024) and then
	// Inter as a secondary fallback if not.
	// Bundled faces (sans + monospaced) come from the shared registry in
	// app/lib/fonts.ts — the single source of truth, also used by the PDF
	// settings page. Adding a font is a one-line edit there.
	const systemFonts = [
		"system-ui",
		"Georgia",
		"Times New Roman",
		"Courier New"
	];

	const uiFont = ref<string>(store.settings?.ui_font ?? "Akt");
	// A plain string, not the ThemeColor union: the field holds either one of
	// the preset names or a literal custom hex.
	const storedColor = store.settings?.theme_color;
	const themeColor = ref<string>(
		isValidThemeColor(storedColor) || isHexColor(storedColor) ? String(storedColor) : DEFAULT_THEME_COLOR
	);

	const initialUiFont = ref<string>(uiFont.value);
	const initialColor = ref<string>(themeColor.value);

	const dirty = computed(() =>
		uiFont.value.trim() !== initialUiFont.value
		|| themeColor.value !== initialColor.value
	);

	// Live preview: change the CSS variable + appConfig as the user picks,
	// so they don't have to save to see the effect. We snap back to the
	// last-saved values if they cancel.
	// Four groups. Unlike the PDF picker this list is OPEN (create-item): it
	// replaces a free-text field, and any font installed on the machine renders
	// in the webview even though Typst can't see it.
	const fontOptions = computed(() => {
		const groups: Array<Array<Record<string, unknown>>> = [
			[
				{ type: "label", label: "Bundled" },
				...BUNDLED_FONTS.filter((f) => !f.mono).map((f) => ({ label: f.name, value: f.name, mono: false }))
			],
			[
				{ type: "label", label: "Monospaced" },
				...BUNDLED_FONTS.filter((f) => f.mono).map((f) => ({ label: f.name, value: f.name, mono: true }))
			],
			[
				{ type: "label", label: "System fonts (only if installed)" },
				...systemFonts.map((name) => ({ label: name, value: name, mono: false }))
			]
		];
		const current = uiFont.value;
		if (current && !isBundledFont(current) && !systemFonts.includes(current)) {
			groups.push([
				{ type: "label", label: "Not listed" },
				{ label: `${current} (custom)`, value: current, mono: false }
			]);
		}
		return groups;
	});

	const previewFontStack = computed(() =>
		`'${uiFont.value || "Akt"}', 'Akt', 'Inter', system-ui, sans-serif`
	);

	// Live preview: override Tailwind's --font-sans on :root + flip the
	// NuxtUI primary so the user sees changes app-wide (sidebar, toasts,
	// teleported popovers) without saving. The layout watches the saved
	// settings and re-applies them on save, so cancelling snaps back via
	// the layout watcher firing with the unchanged DB value.
	watch([uiFont, themeColor], () => {
		document.documentElement.style.setProperty("--font-sans", previewFontStack.value);
		applyPrimaryColor(appConfig, themeColor.value);
	}, { immediate: true });

	// Custom accent. Writes the same `themeColor` field the presets do, just as
	// a literal hex, so dirty tracking, save and the live preview all work
	// unchanged.
	const isCustomColor = computed(() => isHexColor(themeColor.value));
	const currentHex = computed(() => themeHex(themeColor.value));
	// The native colour well always holds a literal hex; writing to it is what
	// makes the selection custom.
	const customColorWell = computed({
		get: () => currentHex.value,
		set: (v: string) => {
			themeColor.value = v.toLowerCase();
		}
	});
	// The text field keeps its own draft so a half-typed hex doesn't blow away
	// the applied colour on every keystroke.
	const customHexDraft = ref("");
	watch(themeColor, (v) => {
		if (isHexColor(v)) customHexDraft.value = v.toLowerCase();
	}, { immediate: true });
	const onHexInput = (v: string) => {
		customHexDraft.value = v;
		if (isHexColor(v)) themeColor.value = v.trim().toLowerCase();
	};

	const saving = ref(false);

	const onSave = async () => {
		saving.value = true;
		try {
			const u = uiFont.value.trim() || "Akt";
			await store.save({
				ui_font: u,
				theme_color: themeColor.value
			});
			initialUiFont.value = u;
			initialColor.value = themeColor.value;
			toast.add({ title: "Appearance saved", color: "success", icon: "i-lucide-check" });
		} catch (err) {
			toast.add({
				title: "Save failed",
				description: err instanceof Error ? err.message : String(err),
				color: "error",
				icon: "i-lucide-circle-alert"
			});
		} finally {
			saving.value = false;
		}
	};

	const reset = () => {
		uiFont.value = initialUiFont.value;
		themeColor.value = initialColor.value;
	};
</script>
