<template>
	<div class="select-none">
		<header class="mb-6 max-w-4xl mx-auto">
			<h1 class="text-2xl font-semibold">
				Letters
			</h1>
			<p class="text-sm text-(--ui-text-muted)">
				How you sort your letters, and the page they print on.
				<NuxtLink to="/settings/company#signatures" class="text-(--ui-primary) hover:underline">
					Business details
				</NuxtLink>
				has your signatures.
			</p>
		</header>

		<div class="max-w-4xl mx-auto">
			<SettingsCard title="Categories and page" subtitle="Changes here are saved right away.">
				<SettingsRow
					id="categories"
					title="Categories"
					hint="Tags for finding letters, such as Service letter. An archived one is no longer offered, but letters that have it keep it."
				>
					<ul v-if="catStore.categories.length" class="mb-3 rounded-md border border-(--ui-border) divide-y divide-(--ui-border)">
						<li
							v-for="c in catStore.categories"
							:key="c.id"
							class="flex min-h-11 items-center gap-2 py-1 pl-4 pr-2"
						>
							<template v-if="editingId === c.id">
								<UInput
									v-model="editName"
									class="flex-1 -ml-2.5"
									autofocus
									:aria-label="`New name for ${c.name}`"
									@keydown.enter.prevent="saveRename(c.id)"
									@keydown.esc.stop="editingId = null"
								/>
								<UButton size="sm" icon="i-lucide-check" :disabled="busy || !editName.trim()" @click="saveRename(c.id)">
									Save
								</UButton>
								<UButton size="sm" color="neutral" variant="ghost" @click="editingId = null">
									Cancel
								</UButton>
							</template>
							<template v-else>
								<span class="min-w-0 flex-1 truncate text-sm" :class="c.is_archived === 1 ? 'text-(--ui-text-muted)' : 'font-medium'">{{ c.name }}</span>
								<UBadge v-if="c.is_archived === 1" size="sm" color="neutral" variant="subtle">
									Archived
								</UBadge>
								<!-- onCloseAutoFocus: closing the menu hands focus back to the ⋮
									button, which would take it from the rename field. -->
								<UDropdownMenu :items="categoryMenuItems(c)" :content="{ onCloseAutoFocus: keepRenameFocus }">
									<UButton
										size="sm"
										variant="ghost"
										color="neutral"
										icon="i-lucide-ellipsis-vertical"
										:aria-label="`Actions for ${c.name}`"
									/>
								</UDropdownMenu>
							</template>
						</li>
					</ul>
					<p v-else class="mb-3 text-sm text-(--ui-text-muted)">
						No categories yet.
					</p>
					<div class="flex items-center gap-2">
						<UInput
							v-model="newName"
							placeholder="New category name…"
							aria-label="New category name"
							class="flex-1"
							@keydown.enter.prevent="addCategory"
						/>
						<UButton icon="i-lucide-plus" variant="soft" :disabled="!newName.trim() || busy" @click="addCategory">
							Add
						</UButton>
					</div>
				</SettingsRow>

				<!-- A pointer: letters print on the business's page design, like every
					other document; a pre-printed letter leaves the design off. -->
				<SettingsRow
					id="page-design"
					title="Page design"
					hint="Letters use the same design as your other PDFs. On pre-printed paper they print only the letter, inside the design's safe area."
				>
					<UButton size="sm" icon="i-lucide-pencil-ruler" variant="soft" @click="designer.open()">
						Open page designer
					</UButton>
				</SettingsRow>
			</SettingsCard>
		</div>
	</div>
</template>

<script setup lang="ts">
// Per-business Letters settings: managed category list (immediate persistence)
// and a pointer to the page design on /settings/pdf.
	import type { LetterCategoryRow } from "~/stores/letter_categories";
	import { usePageDesignerWindow } from "~/composables/usePageDesignerWindow";
	import { useLetterCategoriesStore } from "~/stores/letter_categories";

	definePageMeta({ title: "Letters" });

	const catStore = useLetterCategoriesStore();
	const designer = usePageDesignerWindow();
	const toast = useToast();

	await catStore.load();

	const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

	const busy = ref(false);
	const newName = ref("");
	const editingId = ref<number | null>(null);
	const editName = ref("");

	const addCategory = async () => {
		const name = newName.value.trim();
		if (!name || busy.value) return;
		busy.value = true;
		try {
			await catStore.create(name);
			newName.value = "";
		} catch (err) {
			toast.add({ title: "Could not add category", description: msg(err), color: "error", icon: "i-lucide-circle-alert" });
		} finally {
			busy.value = false;
		}
	};

	const startRename = (c: LetterCategoryRow) => {
		editingId.value = c.id;
		editName.value = c.name;
	};
	const keepRenameFocus = (e: Event) => {
		if (editingId.value !== null) e.preventDefault();
	};

	const saveRename = async (id: number) => {
		const name = editName.value.trim();
		if (!name || busy.value) return;
		busy.value = true;
		try {
			await catStore.rename(id, name);
			editingId.value = null;
		} catch (err) {
			toast.add({ title: "Could not rename", description: msg(err), color: "error", icon: "i-lucide-circle-alert" });
		} finally {
			busy.value = false;
		}
	};

	const toggleArchive = async (c: LetterCategoryRow) => {
		busy.value = true;
		try {
			await catStore.setArchived(c.id, c.is_archived === 0);
		} catch (err) {
			toast.add({ title: "Could not update", description: msg(err), color: "error", icon: "i-lucide-circle-alert" });
		} finally {
			busy.value = false;
		}
	};

	const removeCategory = async (c: LetterCategoryRow) => {
		busy.value = true;
		try {
			await catStore.remove(c.id);
			toast.add({ title: `Deleted “${c.name}”`, color: "success", icon: "i-lucide-trash-2" });
		} catch (err) {
			toast.add({ title: "Could not delete", description: msg(err), color: "error", icon: "i-lucide-circle-alert" });
		} finally {
			busy.value = false;
		}
	};

	// Per-row menu, in the shape of the bank account and signature menus.
	const categoryMenuItems = (c: LetterCategoryRow) => [
		[
			{ label: "Rename", icon: "i-lucide-pencil", onSelect: () => startRename(c) },
			{
				label: c.is_archived === 1 ? "Restore" : "Archive",
				icon: c.is_archived === 1 ? "i-lucide-archive-restore" : "i-lucide-archive",
				disabled: busy.value,
				onSelect: () => toggleArchive(c)
			}
		],
		[
			{
				label: "Delete",
				icon: "i-lucide-trash-2",
				disabled: busy.value,
				class: "text-(--ui-error) hover:bg-(--ui-error)/10 [&>span>span:first-child]:text-(--ui-error)",
				onSelect: () => removeCategory(c)
			}
		]
	];
</script>
