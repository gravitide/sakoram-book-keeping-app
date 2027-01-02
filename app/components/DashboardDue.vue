<template>
	<!-- The dashboard's first question: what is late, and what is next? -->
	<div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
		<UCard v-for="card in cards" :key="card.key" :ui="{ body: 'py-2 sm:py-2' }">
			<template #header>
				<div class="flex items-center justify-between gap-3 min-h-6">
					<h2 class="font-medium flex items-center gap-2">
						{{ card.title }}
						<UBadge v-if="card.key === 'overdue' && card.items.length > 0" color="error" variant="subtle" size="sm" class="tabular-nums">
							{{ card.items.length }}
						</UBadge>
					</h2>
					<NuxtLink
						v-if="card.key === 'upcoming'"
						to="/calendar"
						class="text-xs text-(--ui-primary) hover:underline inline-flex items-center gap-1 shrink-0"
					>
						View calendar
						<UIcon name="i-lucide-arrow-right" class="size-3.5" />
					</NuxtLink>
				</div>
			</template>

			<div v-if="error" class="py-4 text-sm text-(--ui-error)" role="alert">
				Could not load due dates: {{ error }}
			</div>

			<div v-else-if="!events" class="py-2 space-y-4 animate-pulse" aria-busy="true">
				<div v-for="n in 4" :key="n" class="flex items-center gap-3">
					<div class="size-4 rounded bg-(--ui-bg-muted)" />
					<div class="h-3 flex-1 rounded bg-(--ui-bg-muted)" />
					<div class="h-3 w-20 rounded bg-(--ui-bg-muted)" />
				</div>
			</div>

			<div v-else-if="card.items.length === 0" class="py-4 text-sm text-(--ui-text-muted) flex items-center gap-2">
				<UIcon name="i-lucide-circle-check" class="size-4 shrink-0 text-(--ui-success)" />
				{{ card.empty }}
			</div>

			<template v-else>
				<ul class="divide-y divide-(--ui-border)">
					<li v-for="e in card.items.slice(0, MAX_ROWS)" :key="e.id">
						<NuxtLink
							:to="e.href"
							class="flex items-center gap-3 py-2 -mx-2 px-2 rounded transition hover:bg-(--ui-bg-elevated)"
						>
							<UIcon :name="EVENT_KIND_META[e.kind].icon" class="size-4 shrink-0 text-(--ui-text-muted)" />
							<div class="min-w-0 flex-1">
								<div class="text-sm font-medium truncate">
									{{ e.party }}
								</div>
								<div class="text-xs text-(--ui-text-muted) truncate tabular-nums">
									<span v-if="card.key === 'overdue'" class="text-(--ui-error)">{{ lateLabel(e.date, today) }}</span>
									<template v-else>
										{{ dayLabel(e.date, today) }}
									</template>
									· {{ e.title }}
								</div>
							</div>
							<div class="text-right shrink-0">
								<div class="text-sm font-medium tabular-nums">
									{{ formatLKR(e.balanceCents) }}
								</div>
								<div class="text-xs text-(--ui-text-muted)">
									{{ ACTION[e.kind] }}
								</div>
							</div>
						</NuxtLink>
					</li>
				</ul>

				<div v-if="card.items.length > MAX_ROWS" class="border-t border-(--ui-border) py-2 text-xs flex flex-wrap gap-x-4 gap-y-1">
					<span class="text-(--ui-text-muted)">{{ card.items.length - MAX_ROWS }} more</span>
					<NuxtLink v-if="card.key === 'upcoming'" to="/calendar" class="text-(--ui-primary) hover:underline">
						See them in the calendar
					</NuxtLink>
					<template v-else>
						<NuxtLink
							v-for="link in overdueLinks"
							:key="link.to"
							:to="link.to"
							class="text-(--ui-primary) hover:underline"
							@click="link.prefilter"
						>
							{{ link.label }}
						</NuxtLink>
					</template>
				</div>
			</template>
		</UCard>
	</div>
</template>

<script setup lang="ts">
// Overdue and coming up, side by side. Reads the calendar's own queries
// (`fetchCalendarEvents`), not the stores: it paints with the tiles, before
// the big store loads finish, and adds no further copy of the balance maths.

	import type { CalendarEvent, CalendarEventKind } from "~/lib/calendar-events";
	import { fetchCalendarEvents } from "~/composables/useCalendarEvents";
	import { EVENT_KIND_META, todayISO } from "~/lib/calendar-events";
	import { addDaysISO, dayLabel, lateLabel, splitDueEvents } from "~/lib/due-list";
	import { formatLKR } from "~/lib/money";
	import { useBillsStore } from "~/stores/bills";
	import { useInvoicesStore } from "~/stores/invoices";
	import { usePayslipsStore } from "~/stores/payslips";

	const MAX_ROWS = 6;
	const DAYS_AHEAD = 14;

	const ACTION: Record<CalendarEventKind, string> = {
		invoice: "to collect",
		bill: "to pay",
		payslip: "to pay",
		quote: "quote expires"
	};

	const today = ref(todayISO());
	const events = ref<CalendarEvent[] | null>(null);
	const error = ref<string | null>(null);

	async function refresh() {
		today.value = todayISO();
		try {
			events.value = await fetchCalendarEvents("0001-01-01", addDaysISO(today.value, DAYS_AHEAD));
			error.value = null;
		} catch (err) {
			error.value = err instanceof Error ? err.message : String(err);
		}
	}
	// Runs on the first visit too. The page is kept alive, so this is what
	// shows a payment recorded since.
	onActivated(refresh);

	const due = computed(() => splitDueEvents(events.value ?? [], today.value));
	const cards = computed(() => [
		{ key: "overdue", title: "Overdue", items: due.value.overdue, empty: "Nothing is overdue." },
		{ key: "upcoming", title: `Next ${DAYS_AHEAD} days`, items: due.value.upcoming, empty: `Nothing due in the next ${DAYS_AHEAD} days.` }
	]);

	const invoices = useInvoicesStore();
	const bills = useBillsStore();
	const payslips = usePayslipsStore();

	// Same idea as the tiles: land on exactly the rows counted here.
	const overdueLinks = computed(() => {
		const count = (kind: CalendarEventKind) => due.value.overdue.filter((e) => e.kind === kind).length;
		return [
			{
				to: "/invoices",
				n: count("invoice"),
				noun: "invoice",
				prefilter: () => {
					invoices.search = "";
					invoices.clientFilter = "all";
					invoices.clearDateFilters();
					invoices.statusFilters = ["overdue"];
				}
			},
			{
				to: "/bills",
				n: count("bill"),
				noun: "bill",
				prefilter: () => {
					bills.search = "";
					bills.vendorFilter = "all";
					bills.categoryFilter = "all";
					bills.clearDateFilters();
					bills.statusFilters = ["overdue"];
				}
			},
			{
				to: "/payslips",
				n: count("payslip"),
				noun: "payslip",
				prefilter: () => {
					payslips.search = "";
					payslips.employeeFilter = "all";
					payslips.clearDateFilters();
					payslips.statusFilters = ["unpaid", "partial"];
				}
			}
		]
			.filter((l) => l.n > 0)
			// Payslips have no "overdue" status to filter on, so that link opens
			// every unpaid one and promises no number.
			.map((l) => ({
				...l,
				label: l.noun === "payslip" ? "Unpaid payslips" : `${l.n} overdue ${l.noun}${l.n === 1 ? "" : "s"}`
			}));
	});
</script>
