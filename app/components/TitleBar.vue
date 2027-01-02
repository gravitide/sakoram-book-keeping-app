<template>
	<!-- Custom titlebar replacing the OS chrome.
	On Windows (tauri.conf.json `decorations: false`): we draw the whole
	thing — sidebar toggle and back button on the left, title in the
	middle, min/max/close buttons on the right. 36px tall to match the
	Windows convention.
	On macOS (tauri.macos.conf.json overrides decorations:true +
	titleBarStyle:Overlay): the OS draws the traffic-light buttons
	on the left and our chrome paints behind them — we reserve ~78px
	of left padding so the sidebar toggle / back button don't overlap.
	No min/max/close cluster on the right (OS owns that). 28pt tall to
	match the macOS small-toolbar convention.
	Drag region covers the bar except over our buttons; double-click
	toggles maximize via the drag-region attribute (OS-handled).
	Pixel-pinned sizing (h-[28px]/[36px], w-[44px], text-[12px]) keeps
	the titlebar at reference dimensions regardless of the user's UI
	zoom level (which scales root font-size; everything rem-based
	inside the body would otherwise grow with it). -->
	<div
		class="shrink-0 flex items-stretch select-none bg-(--ui-bg-muted) text-(--ui-text-muted) text-[12px]"
		:class="isMac ? 'h-[28px]' : 'h-[36px]'"
		data-tauri-drag-region
	>
		<!-- Mac traffic-light reservation. The OS-drawn red/yellow/green
			buttons live in this strip; the drag region still applies so
			the user can grab anywhere outside the actual button hits. -->
		<div
			v-if="isMac"
			class="w-[78px] shrink-0"
			data-tauri-drag-region
		/>

		<div class="flex items-stretch shrink-0">
			<button
				v-if="showSidebarToggle"
				type="button"
				class="flex items-center justify-center hover:bg-(--ui-bg-accented) transition"
				:class="isMac ? 'w-[36px]' : 'w-[44px]'"
				:title="sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'"
				:aria-label="sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'"
				@click="toggleSidebar"
			>
				<UIcon :name="sidebarCollapsed ? 'i-lucide-panel-left-open' : 'i-lucide-panel-left-close'" class="size-[16px]" />
			</button>
			<!-- Global back button: returns to the previous route via Vue
				Router's history stack. Disabled when there's nowhere to
				go back (fresh app start, or after returning to the very
				first entry) so it doesn't look broken or silently no-op. -->
			<button
				v-if="showSidebarToggle"
				type="button"
				class="flex items-center justify-center transition disabled:opacity-40 disabled:cursor-not-allowed"
				:class="[
					isMac ? 'w-[36px]' : 'w-[44px]',
					canGoBack ? 'hover:bg-(--ui-bg-accented) cursor-pointer' : ''
				]"
				title="Go back"
				aria-label="Go back"
				:disabled="!canGoBack"
				@click="goBack"
			>
				<UIcon name="i-lucide-move-left" class="size-[20px]" />
			</button>
			<!-- Search lives in the sidebar; this stands in while it is hidden. -->
			<button
				v-if="showSidebarToggle && sidebarCollapsed"
				type="button"
				class="flex items-center justify-center hover:bg-(--ui-bg-accented) transition"
				:class="isMac ? 'w-[36px]' : 'w-[44px]'"
				:title="isMac ? 'Search (⌘K)' : 'Search (Ctrl+K)'"
				aria-label="Search"
				@click="searchOpen = true"
			>
				<UIcon name="i-lucide-search" class="size-[16px]" />
			</button>
		</div>

		<div class="flex-1 flex items-center gap-[8px] px-[12px] min-w-0" data-tauri-drag-region>
			<img :src="sakoramIcon" alt="" class="size-[16px] shrink-0" data-tauri-drag-region>
			<span class="truncate" data-tauri-drag-region>{{ title }}</span>
		</div>

		<!-- Quick-lock button — only shown when the active business is
			encrypted AND currently unlocked. One click seals it and bounces
			to the unlock screen, so the user doesn't have to dig into
			Settings → Security to step away. Hidden in the docs window
			(`show-lock-button="false"`) — that window must never drive the
			vault lifecycle (it would lock the DB out from under the main
			window). -->
		<button
			v-if="showLockButton && canLock"
			type="button"
			class="flex items-center justify-center hover:bg-(--ui-bg-accented) transition shrink-0"
			:class="isMac ? 'w-[36px]' : 'w-[44px]'"
			title="Lock this business"
			aria-label="Lock this business"
			:disabled="locking"
			@click="onLock"
		>
			<UIcon name="i-lucide-lock" class="size-[16px]" />
		</button>

		<!-- Quick "Back up now" — one click pushes the open business to
			Google Drive, the same call as the reminder banner and the
			Businesses card (useDriveBackupAction). Only rendered when a
			backup is actually possible (Drive connected, business open and
			unlocked); a warning dot marks a backup that is due by the
			reminder interval. Hidden in the docs window via
			`show-backup-button="false"`. -->
		<button
			v-if="showBackupButton && backup.available.value"
			type="button"
			class="relative flex items-center justify-center hover:bg-(--ui-bg-accented) transition shrink-0 disabled:opacity-60"
			:class="isMac ? 'w-[36px]' : 'w-[44px]'"
			:title="backup.drive.busy ? 'Backing up…' : (backup.due.value ? 'Backup due — back up to Google Drive now' : 'Back up to Google Drive now')"
			:aria-label="backup.drive.busy ? 'Backing up' : 'Back up to Google Drive now'"
			:disabled="backup.drive.busy"
			data-testid="titlebar-backup"
			@click="backup.backupNow"
		>
			<UIcon :name="backup.drive.busy ? 'i-lucide-loader-circle' : 'i-lucide-cloud-upload'" class="size-[16px]" :class="backup.drive.busy ? 'animate-spin' : ''" />
			<span
				v-if="backup.due.value && !backup.drive.busy"
				class="absolute top-[8px] right-[10px] size-[7px] rounded-full bg-(--ui-warning) ring-2 ring-(--ui-bg)"
				aria-hidden="true"
			/>
		</button>

		<!-- Quick light/dark theme toggle. Flips the persisted colour-mode
			preference (Settings → Appearance keeps the full light/dark/system
			control). Always visible, sits just left of the help button. -->
		<button
			type="button"
			class="flex items-center justify-center hover:bg-(--ui-bg-accented) transition shrink-0"
			:class="isMac ? 'w-[36px]' : 'w-[44px]'"
			:title="isDark ? 'Switch to light theme' : 'Switch to dark theme'"
			:aria-label="isDark ? 'Switch to light theme' : 'Switch to dark theme'"
			@click="toggleTheme"
		>
			<UIcon :name="isDark ? 'i-lucide-sun' : 'i-lucide-moon'" class="size-[16px]" />
		</button>

		<!-- Global help button — always-visible escape hatch to the
			docs WebviewWindow. Sits left of the OS-control cluster on
			Windows; on macOS it becomes the rightmost titlebar button
			(no OS cluster on that side). Hidden inside the docs window
			itself via `show-help-button="false"` on the help-window
			layout — clicking Help from inside Help is redundant. -->
		<button
			v-if="showHelpButton"
			type="button"
			class="flex items-center justify-center hover:bg-(--ui-bg-accented) transition shrink-0"
			:class="isMac ? 'w-[36px]' : 'w-[44px]'"
			title="Open Help &amp; Guides"
			aria-label="Open Help and Guides"
			@click="openHelp"
		>
			<UIcon name="i-lucide-circle-help" class="size-[16px]" />
		</button>

		<!-- Right cluster: Windows-only. macOS uses the OS traffic-light
			buttons on the left for these actions, so we omit ours here. -->
		<div v-if="!isMac" class="flex items-stretch">
			<button
				type="button"
				class="w-[44px] flex items-center justify-center hover:bg-(--ui-bg-accented) transition"
				title="Minimize"
				aria-label="Minimize"
				@click="minimize"
			>
				<UIcon name="i-lucide-minus" class="size-[16px]" />
			</button>
			<button
				type="button"
				class="w-[44px] flex items-center justify-center hover:bg-(--ui-bg-accented) transition"
				:title="isMaximized ? 'Restore' : 'Maximize'"
				:aria-label="isMaximized ? 'Restore' : 'Maximize'"
				@click="toggleMaximize"
			>
				<UIcon :name="isMaximized ? 'i-lucide-copy' : 'i-lucide-square'" class="size-[14px]" />
			</button>
			<button
				type="button"
				class="w-[44px] flex items-center justify-center hover:bg-red-600 hover:text-white transition"
				title="Close"
				aria-label="Close"
				@click="close"
			>
				<UIcon name="i-lucide-x" class="size-[16px]" />
			</button>
		</div>
	</div>
</template>

<script setup lang="ts">
	import { invoke } from "@tauri-apps/api/core";
	import { getCurrentWindow } from "@tauri-apps/api/window";
	import sakoramIcon from "~/assets/sakoram-icon.svg?url";
	import { useDriveBackupAction } from "~/composables/useDriveBackupAction";
	import { useHelpWindow } from "~/composables/useHelpWindow";
	import { resetDbCache } from "~/lib/db";
	import { useTenantsStore } from "~/stores/tenants";

	withDefaults(defineProps<{
		showSidebarToggle?: boolean
		// Whether to render the help icon. Default on so every window
		// surface gets it; the docs window itself flips this off
		// (clicking Help from inside Help is redundant — focus stays
		// here).
		showHelpButton?: boolean
		// Whether to render the quick-lock icon. Default on; the docs
		// window flips this off so it can never drive the vault lifecycle.
		showLockButton?: boolean
		// Whether to render the quick-backup icon. Default on; off in the
		// docs window (no business context there).
		showBackupButton?: boolean
	}>(), {
		showSidebarToggle: false,
		showHelpButton: true,
		showLockButton: true,
		showBackupButton: true
	});

	// Quick backup — availability, due-dot and the click handler all come
	// from the shared composable. The drive status is loaded by the
	// reminder banner / Businesses card on the same page; ensureLoaded is
	// a no-op once either has run.
	const backup = useDriveBackupAction();
	onMounted(() => backup.drive.ensureLoaded());

	// Spawns (or focuses) the docs WebviewWindow. Same composable the
	// sidebar's Help item uses, so the behaviour is identical from
	// both entry points.
	const helpWindow = useHelpWindow();
	const openHelp = () => {
		void helpWindow.openHelpWindow();
	};

	// Titlebar quick theme toggle. `colorMode.value` is the resolved mode, so
	// toggling flips to the opposite of whatever is currently showing (even if
	// the preference was "system"). Settings → Appearance keeps the full
	// light/dark/system control; this is just the fast switch.
	const colorMode = useColorMode();
	const isDark = computed(() => colorMode.value === "dark");
	const toggleTheme = () => {
		colorMode.preference = isDark.value ? "light" : "dark";
	};

	const { isMaximized } = useWindowState();
	const { sidebarCollapsed, toggleSidebar } = useUiState();
	const searchOpen = useCommandSearch();
	const tenants = useTenantsStore();
	// Platform-conditional bits — see template comment for what changes
	// on macOS (traffic-light reservation, no right-side controls).
	const { isMac } = useUserPlatform();
	const toast = useToast();

	// Quick-lock: only offered when the active business is encrypted AND
	// currently open. Mirrors the Security page's "Lock now" — close the pool
	// so the re-encrypt + rename succeed, lock via Rust, then hard-reload so
	// the middleware sends the now-locked business to /unlock.
	const canLock = computed(() => !!tenants.activeTenant?.encrypted && !!tenants.dbUrl);
	const locking = ref(false);
	const onLock = async () => {
		if (locking.value) return;
		const id = tenants.activeTenantId;
		if (!id) return;
		locking.value = true;
		try {
			await resetDbCache();
			await invoke("lock_tenant", { id });
			window.location.assign("/");
		} catch (err) {
			locking.value = false;
			toast.add({
				title: "Could not lock",
				description: err instanceof Error ? err.message : String(err),
				color: "error",
				icon: "i-lucide-circle-alert"
			});
		}
	};

	// "Can we go back?" derived from Vue Router's history-state position
	// counter (set on every nav via createWebHistory). Position 0 is the
	// landing entry — anything higher means there's somewhere to return
	// to. Recomputed after each navigation so the disabled state stays
	// in sync as the user moves around. `router.afterEach` returns a
	// teardown fn we keep around so the hook doesn't leak across
	// titlebar remounts (layout transitions).
	const router = useRouter();
	const canGoBack = ref(false);
	const refresh = () => {
		if (typeof window === "undefined") return;
		const pos = (window.history.state as { position?: number } | null)?.position;
		canGoBack.value = typeof pos === "number" && pos > 0;
	};
	let unhook: (() => void) | null = null;
	onMounted(() => {
		refresh();
		unhook = router.afterEach(() => nextTick(refresh));
	});
	onBeforeUnmount(() => {
		unhook?.();
	});

	const goBack = () => {
		if (!canGoBack.value) return;
		router.back();
	};

	const title = computed(() => {
		const name = tenants.activeTenant?.name;
		return name ? `${name} · Sakoram - The desktop bookkeeper!` : "Sakoram - The desktop bookkeeper!";
	});

	const minimize = () => {
		void getCurrentWindow().minimize();
	};
	const toggleMaximize = () => {
		void getCurrentWindow().toggleMaximize();
	};
	const close = () => {
		void getCurrentWindow().close();
	};
</script>
