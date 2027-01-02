<template>
	<!-- Ctrl+K: go to a page, start something new, or open a record. Mounted once,
		in the default layout. Matching happens in app/lib (nav.ts for pages and
		actions, global-search.ts for records), so every group is `ignoreFilter`:
		the palette only draws what it is given. -->
	<UModal
		v-model:open="open"
		title="Search"
		description="Find a page, a record or something to create"
		:ui="{ content: 'sm:max-w-2xl top-[12vh] translate-y-0' }"
	>
		<template #content>
			<UCommandPalette
				v-model:search-term="term"
				data-command-search
				:groups="groups"
				:fuse="{ resultLimit: 50 }"
				preserve-group-order
				:loading="loading"
				placeholder="Search invoices, clients, pages…"
				class="h-[min(30rem,70vh)]"
				:ui="{
					content: 'flex-1',
					label: 'text-xs text-(--ui-text-muted)',
					item: 'data-highlighted:not-data-disabled:before:bg-(--ui-primary)/15',
					itemLabelSuffix: 'text-(--ui-text-muted)'
				}"
				@keydown.enter.capture="onEnter"
			>
				<template #record-trailing="{ item }">
					<span v-if="item.state" class="text-xs text-(--ui-text-muted)">{{ item.state }}</span>
					<span v-if="item.amount" class="text-sm tabular-nums">{{ item.amount }}</span>
				</template>
				<template #empty>
					<span v-if="!loading">Nothing matches "{{ term.trim() }}"</span>
				</template>
				<template #footer>
					<div class="flex items-center gap-4 px-2 py-1 text-xs text-(--ui-text-muted) select-none">
						<span v-if="failed" class="text-(--ui-error)">Couldn't search your records. Pages still work.</span>
						<template v-else>
							<span class="flex items-center gap-1"><UKbd value="arrowup" size="sm" /><UKbd value="arrowdown" size="sm" /> move</span>
							<span class="flex items-center gap-1"><UKbd value="enter" size="sm" /> open</span>
							<span class="flex items-center gap-1"><UKbd value="escape" size="sm" /> close</span>
						</template>
					</div>
				</template>
			</UCommandPalette>
		</template>
	</UModal>
</template>

<script setup lang="ts">
	import type { SearchGroup, SearchRow } from "~/lib/global-search";
	import type { NavEntry } from "~/lib/nav";
	import { select } from "~/lib/db";
	import { formatDate, formatDateRange } from "~/lib/format-date";
	import { buildRecordSearch, groupSearchRows } from "~/lib/global-search";
	import { formatMoney } from "~/lib/money";
	import { matchEntries, NEW_ACTIONS, pageEntries } from "~/lib/nav";
	import { useTenantsStore } from "~/stores/tenants";

	const open = useCommandSearch();
	const router = useRouter();
	const tenants = useTenantsStore();
	const helpWindow = useHelpWindow();
	const colorMode = useColorMode();

	defineShortcuts({
		meta_k: {
			usingInput: true,
			handler: () => {
				// Leaving a page from under an open dialog would strand it: pages are
				// kept alive, so it would still be open on coming back.
				if (!open.value && document.querySelector("[role=dialog][data-state=open]")) return;
				open.value = !open.value;
			}
		}
	});

	const term = ref("");
	const records = ref<SearchGroup[]>([]);
	const loading = ref(false);
	const failed = ref(false);

	// The palette highlights the first result as you type, but records arrive a
	// moment later, so a search that only finds records would leave Enter with
	// nothing to open. And until they arrive the list still shows the previous
	// letter's records, so Enter waits for the right ones (`onEnter`).
	let enterPending = false;
	const dialog = () => document.querySelector("[data-command-search]");
	const highlighted = () => dialog()?.querySelector<HTMLElement>("[data-slot=item][data-highlighted]");
	const highlightFirst = () => {
		if (highlighted()) return;
		dialog()?.querySelector("input")?.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true }));
	};

	// Later searches overtake earlier ones, so only the newest may answer.
	let seq = 0;
	let timer: ReturnType<typeof setTimeout> | undefined;
	async function searchRecords(text: string, mine: number) {
		const query = buildRecordSearch(text);
		try {
			const rows = query && tenants.activeTenantId ? await select<SearchRow>(query.sql, query.params) : [];
			if (mine !== seq) return;
			records.value = groupSearchRows(rows);
			failed.value = false;
		} catch (err) {
			if (mine !== seq) return;
			console.error("Record search failed:", err);
			records.value = [];
			failed.value = true;
		}
		loading.value = false;
		await nextTick();
		highlightFirst();
		if (enterPending) highlighted()?.click();
		enterPending = false;
	}

	watch(term, (text) => {
		const mine = ++seq;
		enterPending = false;
		clearTimeout(timer);
		loading.value = text.trim() !== "";
		if (!loading.value) {
			records.value = [];
			return;
		}
		timer = setTimeout(() => void searchRecords(text, mine), 120);
	});
	watch(open, (isOpen) => {
		if (isOpen) term.value = "";
	});

	const go = (to: string) => {
		open.value = false;
		void router.push(to);
	};

	const pages = pageEntries();
	const entryItem = (e: NavEntry) => ({ label: e.label, suffix: e.context, icon: e.icon, onSelect: () => go(e.to) });

	const actions = computed(() => [
		{
			label: colorMode.value === "dark" ? "Switch to light theme" : "Switch to dark theme",
			icon: colorMode.value === "dark" ? "i-lucide-sun" : "i-lucide-moon",
			to: "theme",
			keywords: "appearance mode"
		},
		{ label: "Open help", icon: "i-lucide-book-open", to: "help", keywords: "guides docs how" }
	]);
	const runAction = (key: string) => {
		open.value = false;
		if (key === "help") void helpWindow.openHelpWindow();
		else colorMode.preference = colorMode.value === "dark" ? "light" : "dark";
	};

	const STATE_LABEL = { draft: "Draft", cancelled: "Cancelled", archived: "Archived", paused: "Paused" };
	const recordItem = (r: SearchGroup["rows"][number], icon: string) => ({
		label: r.title,
		suffix: [r.detail, r.date_to ? formatDateRange(r.date, r.date_to) : r.date ? formatDate(r.date) : null].filter(Boolean).join(" · "),
		icon,
		state: r.state ? STATE_LABEL[r.state] : "",
		amount: r.amount_cents === null ? "" : formatMoney(r.amount_cents),
		onSelect: () => go(r.to)
	});

	const groups = computed(() => {
		const blank = term.value.trim() === "";
		const all = [
			{ id: "pages", label: "Go to", items: matchEntries(term.value, pages, 6).map(entryItem) },
			{ id: "new", label: "Create", items: (blank ? NEW_ACTIONS : matchEntries(term.value, NEW_ACTIONS, 12)).map(entryItem) },
			...records.value.map((g) => ({
				id: g.kind,
				label: g.label,
				slot: "record",
				items: g.rows.map((r) => recordItem(r, g.icon))
			})),
			{
				id: "actions",
				label: "Actions",
				items: (blank ? actions.value : matchEntries(term.value, actions.value, 2))
					.map((a) => ({ label: a.label, icon: a.icon, onSelect: () => runAction(a.to) }))
			}
		];
		return all.filter((g) => g.items.length > 0).map((g) => ({ ...g, ignoreFilter: true }));
	});

	function onEnter(e: KeyboardEvent) {
		const first = groups.value[0]?.id;
		if (!loading.value || e.isComposing || first === "pages" || first === "new") return;
		e.preventDefault();
		e.stopPropagation();
		enterPending = true;
	}
</script>
