<template>
	<!-- One tab stop. The labels are part of the pointer area, not buttons:
		clicking one is the same as clicking the track above it. -->
	<div
		role="slider"
		tabindex="0"
		class="group relative h-14 cursor-pointer touch-none select-none outline-none!"
		:aria-label="label"
		:aria-valuemin="steps[0]"
		:aria-valuemax="steps.at(-1)"
		:aria-valuenow="steps[shown]"
		:aria-valuetext="`${steps[shown]}${unit}`"
		@pointerdown="onDown"
		@pointermove="onMove"
		@pointerup="onUp"
		@pointercancel="draft = null"
		@keydown="onKey"
	>
		<!-- Inset by half the knob, so the knob stays inside at both ends. Every
			stop, dot, label and the knob is placed in percent of THIS box. -->
		<div ref="trackEl" class="absolute inset-x-6 top-0 h-7">
			<div class="absolute -inset-x-6 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-(--ui-bg-accented)" />
			<div
				class="absolute -left-6 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-(--ui-primary) transition-[width] duration-100 motion-reduce:transition-none"
				:style="{ width: `calc(${stopPercent(shown, steps.length)}% + 1.5rem)` }"
			/>
			<template v-for="(step, i) in steps" :key="step">
				<span
					class="absolute top-1/2 size-1 -translate-1/2 rounded-full"
					:class="i <= shown ? 'bg-(--ui-bg)' : 'bg-(--ui-text-dimmed)'"
					:style="{ left: `${stopPercent(i, steps.length)}%` }"
				/>
				<span
					data-slider-label
					class="absolute top-9 -translate-x-1/2 text-xs leading-4 tabular-nums"
					:class="i === shown ? 'text-(--ui-primary) font-semibold' : 'text-(--ui-text-muted)'"
					:style="{ left: `${stopPercent(i, steps.length)}%` }"
					aria-hidden="true"
				>{{ step }}</span>
			</template>
			<span
				data-slider-knob
				class="absolute top-0 flex h-7 w-12 -translate-x-1/2 items-center justify-center rounded-full bg-(--ui-primary) text-xs font-semibold tabular-nums text-(--ui-bg) shadow-md shadow-black/20 ring-3 ring-(--ui-bg) transition-[left] duration-100 motion-reduce:transition-none group-focus-visible:outline-2 group-focus-visible:outline-offset-3 group-focus-visible:outline-(--ui-primary)"
				:style="{ left: `${stopPercent(shown, steps.length)}%` }"
			>{{ steps[shown] }}{{ unit }}</span>
		</div>
	</div>
</template>

<script setup lang="ts">
// A slider over a fixed list of values. The knob carries its own value.
//
// The new value is sent when the pointer is released, not while dragging:
// the zoom setting resizes the page, slider included, and the track would
// move away from under the pointer.

	import { nearestStop, stepForKey, stopPercent } from "~/lib/stepped-slider";

	const props = withDefaults(defineProps<{
		modelValue: number
		steps: readonly number[]
		/** What is being set, for screen readers. */
		label: string
		/** Written after the value on the knob, e.g. "%". */
		unit?: string
	}>(), { unit: "" });
	const emit = defineEmits<{ "update:modelValue": [value: number] }>();

	const trackEl = ref<HTMLElement | null>(null);
	/** The stop under the pointer during a drag. */
	const draft = ref<number | null>(null);
	const shown = computed(() => draft.value ?? Math.max(0, props.steps.indexOf(props.modelValue)));

	const commit = (index: number): void => {
		const value = props.steps[index];
		if (value !== undefined && value !== props.modelValue) emit("update:modelValue", value);
	};
	const follow = (e: PointerEvent): void => {
		const box = trackEl.value?.getBoundingClientRect();
		if (box) draft.value = nearestStop(e.clientX - box.left, box.width, props.steps.length);
	};
	const onDown = (e: PointerEvent): void => {
		if (e.button !== 0) return;
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		follow(e);
	};
	const onMove = (e: PointerEvent): void => {
		if (draft.value !== null) follow(e);
	};
	const onUp = (): void => {
		if (draft.value === null) return;
		commit(draft.value);
		draft.value = null;
	};
	const onKey = (e: KeyboardEvent): void => {
		if (e.ctrlKey || e.metaKey || e.altKey) return;
		const next = stepForKey(e.key, shown.value, props.steps.length);
		if (next === null) return;
		e.preventDefault();
		commit(next);
	};
</script>
