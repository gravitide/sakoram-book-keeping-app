<template>
	<!-- position:sticky pins it to the bottom of the scrolling <main> without
		taking it out of the flow (position:fixed brought a second scrollbar). -->
	<div
		class="sticky bottom-0 -mx-2 mt-6 transition-all duration-200"
		:class="dirty
			? 'opacity-100 translate-y-0 pointer-events-auto'
			: 'opacity-0 translate-y-3 pointer-events-none'"
	>
		<div class="rounded-xl backdrop-blur-md bg-(--ui-bg)/90 border border-(--ui-border) shadow-lg px-4 py-3 flex items-center justify-between gap-4">
			<div class="flex items-center gap-2 text-sm">
				<span class="relative flex size-2">
					<span class="absolute inline-flex h-full w-full rounded-full bg-(--ui-warning) opacity-75 animate-ping motion-reduce:animate-none" />
					<span class="relative inline-flex size-2 rounded-full bg-(--ui-warning)" />
				</span>
				<span class="text-(--ui-text)">{{ label }}</span>
			</div>
			<div class="flex items-center gap-2">
				<UButton variant="ghost" color="neutral" :disabled="saving || !dirty" @click="emit('discard')">
					Discard
				</UButton>
				<UButton
					:type="submit ? 'submit' : 'button'"
					:loading="saving"
					:disabled="!dirty"
					icon="i-lucide-save"
					@click="submit || emit('save')"
				>
					Save changes
				</UButton>
			</div>
		</div>
	</div>
</template>

<script setup lang="ts">
// The bar a settings page shows while typed changes wait to be saved. Inside
// a <UForm> pass `submit`, so the form's own validation runs; elsewhere
// listen to `save`.
	withDefaults(defineProps<{
		dirty: boolean
		saving: boolean
		submit?: boolean
		label?: string
	}>(), { label: "Unsaved changes" });
	const emit = defineEmits<{ save: [], discard: [] }>();
</script>
