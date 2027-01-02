<template>
	<section class="scroll-mt-6 grid gap-x-8 gap-y-4 p-6 @2xl:grid-cols-[13rem_1fr]">
		<div>
			<h3 class="text-sm font-medium">
				{{ title }}
			</h3>
			<p v-if="hint" class="text-xs text-(--ui-text-muted) mt-1">
				{{ hint }}
			</p>
		</div>
		<div class="min-w-0">
			<slot />
		</div>
	</section>
</template>

<script setup lang="ts">
// One setting: its name and a short explanation on the left, the control on
// the right. Give it the `id` its entry in lib/nav.ts links to.
	defineProps<{ title: string, hint?: string }>();
</script>
