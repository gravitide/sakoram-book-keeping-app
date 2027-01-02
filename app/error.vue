<template>
	<!-- Replaces the whole app (layout included) when a page can't be shown:
		a link to something deleted, or a fault nothing else caught. It draws
		its own title bar because the window has no native one — without it
		there would be no way to move or close the window. -->
	<UApp>
		<div class="h-screen flex flex-col bg-(--ui-bg-muted)">
			<TitleBar :show-lock-button="false" :show-backup-button="false" />
			<main class="flex-1 min-h-0 overflow-auto flex items-center justify-center p-6">
				<div class="w-full max-w-md">
					<h1 class="text-2xl font-semibold">
						{{ missing ? "That isn't here any more" : "Something went wrong" }}
					</h1>
					<p class="text-sm text-(--ui-text-muted) mt-2">
						{{ missing
							? "It may have been deleted, or the link is old. Nothing else was affected."
							: "The page couldn't be shown. Anything you had already saved is safe." }}
					</p>
					<p v-if="detail" class="text-sm mt-4 rounded-md border border-(--ui-border) bg-(--ui-bg) px-3 py-2 break-words select-text">
						{{ detail }}
					</p>
					<div class="flex gap-2 mt-6">
						<UButton icon="i-lucide-layout-dashboard" @click="goHome">
							Go to dashboard
						</UButton>
						<UButton v-if="!missing" color="neutral" variant="outline" icon="i-lucide-refresh-cw" @click="reload">
							Try again
						</UButton>
					</div>
				</div>
			</main>
		</div>
	</UApp>
</template>

<script setup lang="ts">
	import type { NuxtError } from "#app";

	const props = defineProps<{ error: NuxtError }>();

	const missing = computed(() => props.error.statusCode === 404);
	const detail = computed(() => props.error.statusMessage || props.error.message);

	const goHome = () => clearError({ redirect: "/" });
	const reload = () => window.location.reload();
</script>
