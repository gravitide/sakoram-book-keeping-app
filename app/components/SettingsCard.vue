<template>
	<!-- The rows stack when the CARD gets narrow (container query, see
		SettingsRow), so a high zoom counts as well as a small window. -->
	<UCard class="scroll-mt-6" :ui="{ body: 'p-0! @container divide-y divide-(--ui-border)' }">
		<template #header>
			<h2 class="font-medium">
				{{ title }}
			</h2>
			<p v-if="subtitle" class="text-xs text-(--ui-text-muted) mt-1">
				{{ subtitle }}
			</p>
		</template>
		<slot />
	</UCard>
</template>

<script setup lang="ts">
// A card of SettingsRow rows. The subtitle says when a change takes effect.
	defineProps<{ title: string, subtitle?: string }>();
</script>
