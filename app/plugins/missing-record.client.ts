import { isNuxtError } from "#app";

// Opening a record that no longer exists (an old link, a stale search hit).
//
// Detail pages throw a 404 from setup. Nuxt only logs that once the app is
// running, which left the PREVIOUS page on screen under the new address — with
// its own working Delete button. So: go to the list the record would be in and
// say so, the same as useRehydrateOnActivate does for one deleted while its
// page was in the background.
//
// Not `fatal: true` + error.vue: swapping the whole app out while the page is
// still loading breaks Vue's unmount and leaves the window blank.
export default defineNuxtPlugin((nuxtApp) => {
	const router = useRouter();
	const toast = useToast();

	nuxtApp.hook("vue:error", (error) => {
		if (!isNuxtError(error) || error.statusCode !== 404) return;
		const list = router.currentRoute.value.path.replace(/\/[^/]+$/, "") || "/";
		toast.add({
			title: error.statusMessage,
			description: "It may have been deleted.",
			color: "info",
			icon: "i-lucide-info"
		});
		void router.replace(list);
	});
});
