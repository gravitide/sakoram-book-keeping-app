<template>
	<!-- "Read this first" band at the top of every document page: what it is,
		who it is with and when on the left, the money on the right. Purely
		presentational — the page feeds in every value, and the money tiles
		come from settlementTiles() in app/lib/settlement-tiles.ts. -->
	<header class="rounded-lg border border-(--ui-border) bg-(--ui-bg) shadow-md shadow-black/10 px-5 py-4 flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
		<div class="min-w-0">
			<div class="flex items-center gap-3 flex-wrap">
				<h1 class="text-2xl font-semibold tabular-nums select-text">
					{{ number }}
				</h1>
				<StatusBadge :status="status" size="md" />
				<span v-if="lockNote" class="inline-flex items-center gap-1.5 text-xs text-(--ui-text-muted)">
					<UIcon name="i-lucide-lock" class="size-3.5 shrink-0" />
					{{ lockNote }}
				</span>
			</div>
			<div v-if="party" class="text-sm mt-2">
				{{ party }}
			</div>
			<div v-if="subtitle" class="text-sm text-(--ui-text-muted) mt-0.5">
				{{ subtitle }}
			</div>
			<div class="text-sm text-(--ui-text-muted) mt-0.5 flex flex-wrap items-center gap-x-1.5">
				<template v-for="(fact, i) in facts" :key="fact.text">
					<span v-if="i > 0" aria-hidden="true">·</span>
					<span :class="fact.alert ? 'text-(--ui-error) font-medium' : ''">{{ fact.text }}</span>
				</template>
			</div>
			<slot />
		</div>

		<dl class="flex gap-3 flex-wrap shrink-0">
			<div
				v-for="tile in tiles"
				:key="tile.label"
				class="rounded-md px-4 py-2.5 min-w-[7.5rem]"
				:class="tile.tone === 'warning' ? 'bg-(--tint-warning)' : 'bg-(--ui-bg-muted)'"
			>
				<dt class="text-xs text-(--ui-text-muted) select-none">
					{{ tile.label }}
				</dt>
				<dd class="text-xl font-semibold tabular-nums mt-0.5" :class="TONE[tile.tone]">
					{{ formatMoney(tile.cents) }}
				</dd>
			</div>
		</dl>
	</header>
</template>

<script setup lang="ts">
	import type { MoneyTile, TileTone } from "~/lib/settlement-tiles";
	import { formatMoney } from "~/lib/money";

	defineProps<{
		number: string
		status: string
		party?: string | null
		subtitle?: string | null
		/** Short facts on one line — dates mostly. `alert` turns one red. */
		facts: { text: string, alert?: boolean }[]
		tiles: MoneyTile[]
		/** Why the page can't be edited. Leave out while it can. */
		lockNote?: string | null
	}>();

	const TONE: Record<TileTone, string> = {
		default: "",
		success: "text-(--ui-success)",
		warning: "text-(--ui-warning)",
		error: "text-(--ui-error)"
	};
</script>
