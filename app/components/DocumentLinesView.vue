<template>
	<!-- The lines of a document that can't be edited — the read-only half of
		DocumentLineEditor, which shows this whenever it is disabled. -->
	<p v-if="lines.length === 0" class="text-sm text-(--ui-text-muted)">
		No items.
	</p>

	<!-- A bundle prices the document as a whole, so its rows are words only. -->
	<ul v-else-if="mode === 'bundle'" class="divide-y divide-(--ui-border) select-text">
		<li v-for="(line, i) in lines" :key="i" class="py-3 first:pt-0 last:pb-0 text-sm">
			<div class="font-medium">
				{{ line.item_label || "—" }}
			</div>
			<div v-if="line.description" class="text-(--ui-text-muted) whitespace-pre-line mt-0.5">
				{{ line.description }}
			</div>
		</li>
	</ul>

	<table v-else class="w-full text-sm select-text">
		<thead class="text-left text-xs text-(--ui-text-muted) border-b border-(--ui-border)">
			<tr>
				<th class="pb-2 pr-3 font-medium">
					Item
				</th>
				<th class="pb-2 px-3 font-medium text-right">
					Qty
				</th>
				<th class="pb-2 px-3 font-medium text-right">
					Unit price
				</th>
				<th class="pb-2 px-3 font-medium text-right">
					VAT
				</th>
				<th class="pb-2 pl-3 font-medium text-right">
					Total
				</th>
			</tr>
		</thead>
		<tbody>
			<tr v-for="(line, i) in lines" :key="i" class="border-b border-(--ui-border) last:border-0 align-top">
				<td class="py-3 pr-3">
					<div class="font-medium">
						{{ line.item_label || "—" }}
					</div>
					<div v-if="line.description" class="text-(--ui-text-muted) whitespace-pre-line mt-0.5">
						{{ line.description }}
					</div>
				</td>
				<td class="py-3 px-3 text-right tabular-nums whitespace-nowrap">
					{{ formatQty(line.quantity_milli) }}<span v-if="line.unit" class="text-(--ui-text-muted)"> {{ line.unit }}</span>
				</td>
				<td class="py-3 px-3 text-right tabular-nums whitespace-nowrap">
					{{ formatMoney(line.unit_price_cents, { withSymbol: false }) }}
				</td>
				<td class="py-3 px-3 text-right tabular-nums whitespace-nowrap text-(--ui-text-muted)">
					{{ line.tax_rate_basis_points === 0 ? "—" : formatRate(line.tax_rate_basis_points) }}
				</td>
				<td class="py-3 pl-3 text-right tabular-nums whitespace-nowrap font-medium">
					{{ formatMoney(totalOf(line), { withSymbol: false }) }}
				</td>
			</tr>
		</tbody>
	</table>
</template>

<script setup lang="ts">
	import type { LineDraft } from "./DocumentLineEditor.vue";
	import { computeLineTotals, formatMoney, formatQty, formatRate } from "~/lib/money";

	defineProps<{
		lines: LineDraft[]
		mode: "bundle" | "itemized"
	}>();

	const totalOf = (l: LineDraft) =>
		computeLineTotals(l.quantity_milli, l.unit_price_cents, l.tax_rate_basis_points).line_total_cents;
</script>
