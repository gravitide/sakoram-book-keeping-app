<template>
	<div class="h-screen flex flex-col bg-(--ui-bg-muted)">
		<TitleBar :show-sidebar-toggle="true" />
		<div class="flex-1 min-h-0 flex">
			<!-- A column of cards on the page background: business + search, then
				one card per part of the business (ISLANDS in app/lib/nav.ts). -->
			<aside v-show="!sidebarCollapsed" class="app-chrome w-60 shrink-0 m-2 mt-0 flex flex-col gap-2">
				<div class="overflow-hidden" :class="CARD">
					<UDropdownMenu :items="tenantMenuItems">
						<button
							type="button"
							class="w-full px-3 py-2 flex items-center gap-2 min-w-0 hover:bg-(--ui-bg-accented) transition text-left"
							title="Switch business"
						>
							<!-- White plate when a logo is present: business marks are
								usually drawn for light backgrounds, and a dark-on-transparent
								one vanishes against the themed surface. The empty state keeps
								the muted background so the placeholder icon stays legible. -->
							<div
								class="size-9 shrink-0 rounded-md border border-(--ui-border) flex items-center justify-center overflow-hidden"
								:class="settings.logoSrc ? 'bg-white' : 'bg-(--ui-bg-muted)'"
							>
								<img
									v-if="settings.logoSrc"
									:src="settings.logoSrc"
									alt="Logo"
									class="max-w-full max-h-full object-contain"
								>
								<UIcon v-else name="i-lucide-building-2" class="size-5 text-(--ui-primary)" />
							</div>
							<div class="leading-tight min-w-0 flex-1">
								<div class="font-semibold text-sm truncate">
									{{ tenants.activeTenant?.name ?? settings.businessName }}
								</div>
								<!-- Only a functional "Switch business" hint when there's
									more than one tenant; a single business shows just its
									name (no app-tagline filler). -->
								<div v-if="tenants.tenants.length > 1" class="text-xs text-(--ui-text-muted)">
									Switch business
								</div>
							</div>
							<UIcon name="i-lucide-chevrons-up-down" class="size-4 text-(--ui-text-muted) shrink-0" />
						</button>
					</UDropdownMenu>

					<!-- Looks like a field, opens the Ctrl+K dialog. -->
					<button
						type="button"
						class="w-[calc(100%-0.75rem)] mx-1.5 mt-0.5 mb-1.5 flex items-center gap-2 h-8 px-3 rounded-md border border-(--ui-border) bg-(--ui-bg-muted) text-[0.8125rem] text-(--ui-text-muted) hover:text-(--ui-text) hover:border-(--ui-border-accented) cursor-pointer"
						aria-keyshortcuts="Control+K Meta+K"
						@click="searchOpen = true"
					>
						<UIcon name="i-lucide-search" class="size-4" />
						Search
						<span class="ml-auto flex items-center gap-0.5" aria-hidden="true"><UKbd value="meta" size="sm" /><UKbd value="K" size="sm" /></span>
					</button>
				</div>

				<!-- Wider than the cards by the gutter on each side, so the scroll
					thumb sits beside them. OverlayScrollbar clips to the cards' width
					and corners: keep px-2 and rounded-xl in step with it. -->
				<OverlayScrollbar class="flex-1 min-h-0 -mx-2">
					<nav ref="navEl" class="px-2 pb-1 flex flex-col gap-2" aria-label="Main">
						<div v-for="blocks in ISLANDS" :key="blocks[0]!.key" class="p-[3px]" :class="CARD">
							<div v-for="block in blocks" :key="block.key" :data-block="block.key">
								<!-- The whole row opens and closes the links and never navigates.
									It is tinted while you are on one of its pages, so a closed
									group still shows where you are. -->
								<button
									v-if="block.collapsible"
									type="button"
									class="w-full text-left cursor-pointer"
									:class="[ROW, block.icon ? '' : HEADING, activeKey === block.key ? 'text-(--ui-primary) font-medium' : ROW_IDLE]"
									:aria-expanded="isOpen(block.key)"
									@click="onToggleGroup(block.key)"
								>
									<UIcon v-if="block.icon" :name="block.icon" class="size-4 shrink-0" />
									{{ block.label }}
									<UIcon
										name="i-lucide-chevron-down"
										class="size-4 ml-auto shrink-0 transition-transform motion-reduce:transition-none"
										:class="isOpen(block.key) ? '' : '-rotate-90'"
									/>
								</button>

								<div
									v-if="!block.collapsible || isOpen(block.key)"
									:class="block.collapsible && block.icon ? 'ml-5 pl-2 border-l border-(--ui-border)' : ''"
								>
									<template v-for="(item, i) in block.items" :key="item.to">
										<div
											v-if="item.group && item.group !== block.items[i - 1]?.group"
											class="px-2.5 pt-2 pb-0.5 text-(--ui-text-muted) select-none"
											:class="HEADING"
										>
											{{ item.group }}
										</div>
										<NuxtLink
											:to="item.to"
											:class="[ROW, isLinkActive(item.to, route.path) ? 'bg-(--ui-primary)/10 text-(--ui-primary) font-medium' : ROW_IDLE]"
											:data-active="isLinkActive(item.to, route.path) || undefined"
										>
											<UIcon :name="item.icon" class="size-4 shrink-0" />
											<span class="truncate">{{ item.label }}</span>
										</NuxtLink>

										<!-- Sections of the page, only while on it. -->
										<div
											v-if="item.sections && route.path === item.to"
											class="ml-5 pl-2 border-l border-(--ui-border) my-0.5"
										>
											<NuxtLink
												v-for="section in item.sections"
												:key="section.hash"
												:to="`${item.to}${section.hash}`"
												class="flex items-center gap-2 px-3 py-1 rounded-md text-xs hover:bg-(--ui-bg-elevated)"
												:class="route.hash === section.hash ? 'text-(--ui-primary) font-medium' : ROW_IDLE"
												@click="scrollToSection(section.hash)"
											>
												<UIcon :name="section.icon" class="size-3 shrink-0" />
												{{ section.label }}
											</NuxtLink>
										</div>
									</template>
								</div>
							</div>
						</div>
					</nav>
				</OverlayScrollbar>

				<div class="pl-3 pr-1 flex items-center gap-1">
					<!-- The wordmark is drawn for a light background; in dark mode
						invert + hue-rotate 180° turns the strokes light and brings the
						coloured glyph back to its own hue. The version is on hover. -->
					<img
						:src="sakoramLogo"
						alt="Sakoram"
						:title="`Sakoram - The desktop bookkeeper! · v${appVersion}`"
						class="h-5 w-auto mr-auto select-none dark:invert dark:hue-rotate-180"
						draggable="false"
					>
					<!-- Help opens its own window, see useHelpWindow. -->
					<UButton
						icon="i-lucide-book-open"
						size="xs"
						variant="ghost"
						color="neutral"
						@click="helpWindow.openHelpWindow()"
					>
						Help
					</UButton>
					<UButton
						icon="i-lucide-info"
						size="xs"
						variant="ghost"
						color="neutral"
						title="About Sakoram"
						aria-label="About Sakoram"
						@click="aboutOpen = true"
					/>
				</div>

				<UModal v-model:open="aboutOpen" title="About Sakoram">
					<template #content>
						<!-- About is read-only chrome (version, description,
							credits, links) — no inputs, no copyable data —
							so drop drag-select on the whole body. Matches
							the convention applied to other read-only
							surfaces across the app. -->
						<div class="p-6 space-y-5 select-none">
							<div class="flex flex-col items-center text-center gap-2">
								<!-- The wordmark PNG is designed for a light background.
								In dark mode we invert + 180° hue-rotate so the dark
								text reads as light while the coloured icon flips back
								to its original hue. -->
								<img
									:src="sakoramLogo"
									alt="Sakoram"
									class="h-14 w-auto dark:invert dark:hue-rotate-180"
								>
								<div class="text-sm text-(--ui-text-muted) tabular-nums">
									The desktop bookkeeper! · Version {{ appVersion }}
								</div>
							</div>

							<p class="text-sm leading-relaxed">
								A single-user desktop bookkeeping app — quotes, invoices, bills,
								and vouchers with professional PDFs. Multi-business by design,
								runs fully offline, your data stays on this machine.
							</p>

							<dl class="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-2 text-sm">
								<dt class="text-(--ui-text-muted)">
									Active business
								</dt>
								<dd class="font-medium truncate">
									{{ settings.businessName }}
								</dd>

								<dt class="text-(--ui-text-muted)">
									Built with
								</dt>
								<dd>
									Tauri · Nuxt · Typst
								</dd>

								<dt class="text-(--ui-text-muted)">
									Website
								</dt>
								<dd>
									<button
										type="button"
										class="text-(--ui-primary) hover:underline inline-flex items-center gap-1 cursor-pointer"
										@click="openLink('https://sakoram.gravitide.dev')"
									>
										sakoram.gravitide.dev
										<UIcon name="i-lucide-external-link" class="size-3.5" />
									</button>
								</dd>

								<dt class="text-(--ui-text-muted)">
									Made by
								</dt>
								<dd>
									<button
										type="button"
										class="text-(--ui-primary) hover:underline inline-flex items-center gap-1 cursor-pointer"
										@click="openLink('https://gravitide.dev')"
									>
										Gravitide
										<UIcon name="i-lucide-external-link" class="size-3.5" />
									</button>
								</dd>
							</dl>

							<!-- GPL §0 "Appropriate Legal Notices": copyright, no warranty, that it
								may be shared under the licence, and where to read it. Never
								"All rights reserved" — that contradicts the licence. -->
							<p class="text-xs text-(--ui-text-muted) leading-relaxed">
								Sakoram is free software: you may use, study, share and change it under the
								<button type="button" class="text-(--ui-primary) hover:underline cursor-pointer" @click="openLink('https://www.gnu.org/licenses/gpl-3.0.html')">
									GNU General Public License v3
								</button>.
								It comes with <strong>no warranty</strong>. The
								<button type="button" class="text-(--ui-primary) hover:underline cursor-pointer" @click="openLink('https://github.com/gravitide/sakoram-book-keeping-app')">
									source code
								</button>
								is public. The Sakoram name and logo are trademarks of Gravitide.
							</p>

							<div class="text-xs text-(--ui-text-muted) border-t border-(--ui-border) pt-4 flex items-center justify-between gap-3">
								<span>© {{ copyrightYear }} Gravitide</span>
								<div class="flex items-center gap-3 shrink-0">
									<button
										type="button"
										class="text-(--ui-primary) hover:underline cursor-pointer"
										@click="licencesOpen = true"
									>
										Fonts &amp; licences
									</button>
									<button
										type="button"
										class="text-(--ui-primary) hover:underline cursor-pointer"
										@click="termsOpen = true"
									>
										Terms &amp; conditions
									</button>
								</div>
							</div>
						</div>
					</template>
					<template #footer>
						<div class="flex justify-end w-full">
							<UButton color="neutral" variant="ghost" @click="aboutOpen = false">
								Close
							</UButton>
						</div>
					</template>
				</UModal>

				<UModal v-model:open="termsOpen" title="Terms &amp; conditions">
					<template #body>
						<div class="max-h-[60vh] overflow-y-auto pr-1">
							<TermsContent />
						</div>
					</template>
				</UModal>

				<!-- Attribution for the bundled fonts. Every family is OFL 1.1,
					which requires the copyright notice and licence to travel with
					the files — `src-tauri/fonts/OFL.txt` is the on-disk copy, this
					is the in-app one. -->
				<UModal v-model:open="licencesOpen" title="Fonts &amp; licences">
					<template #body>
						<div class="max-h-[60vh] overflow-y-auto pr-1 space-y-4 select-none">
							<p class="text-sm text-(--ui-text-muted) leading-relaxed">
								Sakoram bundles these typefaces so documents look identical on
								every machine, online or off. All are licensed under the
								{{ FONT_LICENCE_NAME }}. Our thanks to their designers.
							</p>

							<ul class="space-y-3">
								<li
									v-for="f in FONT_LICENCES"
									:key="f.name"
									class="border-b border-(--ui-border) last:border-b-0 pb-3 last:pb-0"
								>
									<div class="text-sm font-medium" :style="{ fontFamily: `'${f.name}', sans-serif` }">
										{{ f.name }}
									</div>
									<div class="text-xs text-(--ui-text-muted) mt-0.5">
										Designed by {{ f.designer }}
									</div>
									<div class="text-xs text-(--ui-text-muted)">
										{{ f.copyright }}
									</div>
									<button
										v-if="f.url"
										type="button"
										class="text-xs text-(--ui-primary) hover:underline inline-flex items-center gap-1 cursor-pointer mt-0.5"
										@click="openLink(f.url)"
									>
										{{ f.url }}
										<UIcon name="i-lucide-external-link" class="size-3" />
									</button>
								</li>
							</ul>

							<div class="text-xs text-(--ui-text-muted) border-t border-(--ui-border) pt-3">
								The full licence text ships with the app in
								<code class="text-(--ui-text)">fonts/OFL.txt</code> and is
								available online at
								<button
									type="button"
									class="text-(--ui-primary) hover:underline cursor-pointer"
									@click="openLink(FONT_LICENCE_URL)"
								>
									{{ FONT_LICENCE_URL }}
								</button>.
								Sakoram itself is not licensed under the OFL — these terms
								cover the bundled font files only.
							</div>
						</div>
					</template>
				</UModal>
			</aside>

			<div class="flex-1 min-w-0 flex flex-col min-h-0">
				<main ref="mainEl" class="flex-1 min-h-0 overflow-auto">
					<!-- Content cap: 96rem (1536px) — matches Tailwind's `2xl`
					breakpoint. Wider than the default `max-w-7xl` (1280px) so
					multi-column list pages have more room on a wide desktop
					monitor without stretching edge-to-edge on ultrawide. -->
					<!-- Bottom pad matches the sidebar's m-2 outer gap (8px)
						so the main content's lower edge lines up with the
						sidebar's floating card. Other sides stay at 16px. -->
					<div class="p-4 pb-2 max-w-[96rem] mx-auto">
						<BackupReminderBanner />
						<slot />
					</div>
				</main>
				<DriveBackupProgressModal />
			</div>
		</div>

		<!-- Opt-in floating chip showing the active Tailwind breakpoint +
			viewport width. Self-gates on the Settings → Developer switch. -->
		<BreakpointBadge />
		<CommandSearch />
	</div>
</template>

<script setup lang="ts">
// Layout mounts before any page; ensure the singleton settings row is loaded
// once for the whole app. Subsequent calls from pages no-op.

	import type { NavGroupState } from "~/lib/nav";
	import { open as openDialog } from "@tauri-apps/plugin-dialog";
	import { open as openExternal } from "@tauri-apps/plugin-shell";
	import pkg from "~~/package.json";
	// Sakoram brand wordmark — bundled into the build by Vite (resolves at
	// compile time, no runtime fetch). Wide PNG, rendered in the About modal.
	import sakoramLogo from "~/assets/sakoram-wordmark.svg?url";
	import { useHelpWindow } from "~/composables/useHelpWindow";
	import { FONT_LICENCE_NAME, FONT_LICENCE_URL, FONT_LICENCES } from "~/lib/font-licences";
	import { activeGroupKey, isGroupOpen, ISLANDS, isLinkActive, readGroupChoices, toggleGroup } from "~/lib/nav";
	import { useSettingsStore } from "~/stores/settings";
	import { useTenantsStore } from "~/stores/tenants";

	// Sidebar Help item handler — spawns the docs window (or focuses
	// it if already open). See useHelpWindow + app/layouts/help-window.vue.
	const helpWindow = useHelpWindow();

	// Pulls from package.json so we never forget to update the sidebar
	// label when bumping the app version.
	const appVersion = pkg.version;
	const copyrightYear = new Date().getFullYear();

	// Hand external URLs to the OS default browser. A plain `<a href>` in
	// a Tauri webview would navigate the in-app window (no chrome to come
	// back from) — `@tauri-apps/plugin-shell`'s `open()` shells out
	// instead. Capability is already granted in capabilities/main.json.
	const openLink = (url: string) => {
		openExternal(url).catch(() => { /* best-effort */ });
	};

	// Sidebar-footer About modal. Lives at the layout level so any page
	// gets it for free; the toggle is the small info button next to the
	// version number.
	const aboutOpen = ref(false);
	const termsOpen = ref(false);
	const licencesOpen = ref(false);

	const settings = useSettingsStore();
	const tenants = useTenantsStore();
	const router = useRouter();
	const { sidebarCollapsed } = useUiState();
	const searchOpen = useCommandSearch();
	const toast = useToast();

	// Open an existing business folder from anywhere in the app: pick the
	// folder, register + activate it, then hard-reload so every store starts
	// fresh on the new business (same as a switch).
	const onOpenBusinessFolder = async () => {
		try {
			const picked = await openDialog({ directory: true, title: "Open a business folder" });
			const path = typeof picked === "string" ? picked : Array.isArray(picked) ? picked[0] ?? null : null;
			if (!path) return;
			const t = await tenants.open(path);
			await tenants.activate(t.id);
			window.location.assign("/");
		} catch (err) {
			toast.add({
				title: "Couldn't open that folder",
				description: err instanceof Error ? err.message : String(err),
				color: "error",
				icon: "i-lucide-circle-alert"
			});
		}
	};

	// Close the current business — deactivate it and return to the welcome
	// screen with nothing open. The folder + data are untouched.
	const onCloseBusiness = async () => {
		try {
			await tenants.close();
			void router.push("/welcome");
		} catch (err) {
			toast.add({
				title: "Couldn't close the business",
				description: err instanceof Error ? err.message : String(err),
				color: "error",
				icon: "i-lucide-circle-alert"
			});
		}
	};

	// Tenant switcher menu — lists every business the user has, plus actions to
	// open an existing folder, add a new business, manage them, or close the
	// current one.
	const tenantMenuItems = computed(() => {
		const others = tenants.tenants
			.filter((t) => t.id !== tenants.activeTenantId)
			.map((t) => ({
				label: t.name,
				icon: "i-lucide-building-2",
				onSelect: async () => {
					try {
						await tenants.activate(t.id);
						window.location.assign("/");
					} catch (err) {
						console.error("Could not switch business:", err);
					}
				}
			}));

		const sections: { label: string, icon: string, onSelect: () => void }[][] = [];
		if (others.length > 0) sections.push(others);
		sections.push([
			{
				label: "Manage businesses",
				icon: "i-lucide-settings",
				onSelect: () => {
					void router.push("/settings/businesses");
				}
			},
			{
				label: "Open a business folder…",
				icon: "i-lucide-folder-open",
				onSelect: onOpenBusinessFolder
			},
			{
				label: "Add another business",
				icon: "i-lucide-plus",
				onSelect: () => {
					void router.push("/welcome");
				}
			}
		]);
		sections.push([
			{
				label: "Close business",
				icon: "i-lucide-log-out",
				onSelect: onCloseBusiness
			}
		]);
		return sections;
	});

	// The UI font, theme colour and light / dark — shared with the page
	// designer's window (composables/useAppTheme.ts).
	useAppTheme();

	onMounted(() => {
		settings.ensureLoaded().catch(() => { /* surfaced on dashboard */ });
	});

	// Reactive current route — used to reveal a child's in-page section
	// anchors (third nav level) only while that child's page is open.
	const route = useRoute();

	// Scroll a section anchor into view. The `:to` on the link still
	// updates the URL hash (which drives the active-section highlight),
	// but the visible scroll has to be done by hand: the main content
	// scrolls inside its own container, so Vue Router's hash handling —
	// which only moves the window — does nothing here. scrollIntoView
	// walks up to the real scrollable ancestor and respects scroll-margin.
	const scrollToSection = (hash: string) => {
		if (typeof document === "undefined") return;
		const el = document.getElementById(hash.replace(/^#/, ""));
		el?.scrollIntoView({ behavior: "smooth", block: "start" });
	};

	// Snap the main scroll container back to the top whenever the user
	// navigates between pages. Vue Router's default scroll-to-top only
	// touches the window, but our content scrolls inside <main> (the
	// floating-sidebar layout), so we have to reset it ourselves.
	// Watching `route.path` rather than the full route keeps in-page
	// hash links — the third-level section anchors on /settings/pdf and
	// /settings/appearance — from triggering an unwanted top-snap.
	const mainEl = ref<HTMLElement | null>(null);
	watch(() => route.path, async () => {
		mainEl.value?.scrollTo({ top: 0 });
		// A link to a section of another page: the page may still be loading, so
		// give the section a second to appear.
		const { path, hash } = route;
		if (!hash) return;
		for (let tries = 0; tries < 10; tries++) {
			await new Promise((resolve) => setTimeout(resolve, 100));
			if (route.path !== path) return;
			if (document.getElementById(hash.slice(1))) return scrollToSection(hash);
		}
	});

	// --- Sidebar -------------------------------------------------------------
	const CARD = "rounded-xl border border-(--ui-border) bg-(--ui-bg) shadow-md shadow-black/10";
	// 13px, one under page text, on a 20px line: 30px tall. See the height check in nav.test.ts before changing it.
	const ROW = "flex items-center gap-2 px-2.5 py-1.25 rounded-lg text-[0.8125rem]/5";
	// Capitals read larger than they measure, so headings are 10px (the user's pick).
	const HEADING = "text-[0.625rem]/5! font-semibold! uppercase tracking-wide";
	const ROW_IDLE = "text-(--ui-text-muted) hover:bg-(--ui-bg-elevated) hover:text-(--ui-text)";

	const navEl = ref<HTMLElement | null>(null);
	// A group near the bottom can open its links below the fold.
	const showBlock = (key: string | null) =>
		navEl.value?.querySelector(`[data-block="${key}"]`)?.scrollIntoView({ block: "nearest" });

	// Groups the user opened or closed stay that way after a restart; see "Open and closed groups" in
	// app/lib/nav.ts for the rules.
	const OPEN_GROUPS_KEY = "sakoram.ui.openNavGroups";
	const groupState = ref<NavGroupState>({ choices: {}, closedActive: null });
	const activeKey = computed(() => activeGroupKey(route.path));
	const isOpen = (key: string): boolean => isGroupOpen(groupState.value, key, activeKey.value);
	const onToggleGroup = (key: string): void => {
		groupState.value = toggleGroup(groupState.value, key, activeKey.value);
		try {
			localStorage.setItem(OPEN_GROUPS_KEY, JSON.stringify(groupState.value.choices));
		} catch { /* private mode etc. */ }
		if (isOpen(key)) nextTick(() => showBlock(key));
	};
	watch(activeKey, () => {
		groupState.value = { ...groupState.value, closedActive: null };
	});

	// Arriving from search or a dashboard tile opens the page's group.
	watch(activeKey, (key) => nextTick(() => showBlock(key)));

	onMounted(() => {
		try {
			groupState.value.choices = readGroupChoices(localStorage.getItem(OPEN_GROUPS_KEY));
			localStorage.removeItem("sidebar-collapsed-groups");
		} catch { /* private mode etc. */ }
		nextTick(() => showBlock(activeKey.value));
	});
</script>
