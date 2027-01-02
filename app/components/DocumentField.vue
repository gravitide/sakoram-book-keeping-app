<template>
	<!-- One label + value on a document that can't be edited. Issued documents
		are records, so they show text, not a form with everything greyed out.
		Lay several out in a <dl>. -->
	<div class="min-w-0">
		<dt class="text-xs text-(--ui-text-muted) select-none">
			{{ label }}
		</dt>
		<dd class="text-sm mt-0.5 break-words select-text">
			<slot>{{ value || "—" }}</slot>
		</dd>
	</div>
</template>

<script setup lang="ts">
	defineProps<{
		label: string
		value?: string | null
	}>();
</script>
