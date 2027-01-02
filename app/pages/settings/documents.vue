<template>
	<div class="select-none">
		<!-- select-none on the page root: static labels aren't selectable;
			form fields stay selectable via the input rule in main.css. -->
		<header class="mb-6 max-w-4xl mx-auto">
			<h1 class="text-2xl font-semibold">
				Quotes &amp; invoices
			</h1>
			<p class="text-sm text-(--ui-text-muted)">
				<NuxtLink to="/settings/company#defaults" class="text-(--ui-primary) hover:underline">
					Business details
				</NuxtLink>
				has the VAT rate and day limits.
			</p>
		</header>

		<UForm
			:state="form"
			class="max-w-4xl mx-auto"
			@submit="onSubmit"
		>
			<SettingsCard title="New quotes and invoices" subtitle="What each one starts with. You can change it on the document.">
				<SettingsRow id="prepared-by" title="Prepared by" hint="The sign-off at the bottom of the PDF: a name, a job title, or a saved signature.">
					<!-- The same pair as on the quote / invoice page: the value is copied
						there as is, so it has to be edited as rich text here too. -->
					<div class="space-y-2">
						<div class="flex justify-end">
							<SignaturePicker v-model="preparedBy" />
						</div>
						<RichTextEditor v-model="preparedBy" :min-height="110" />
					</div>
				</SettingsRow>

				<SettingsRow id="invoice-note" title="Invoice note" hint="Printed near the foot of the PDF, such as how to pay.">
					<UFormField name="invoice_footer_notes">
						<UTextarea v-model="form.invoice_footer_notes" :rows="4" autoresize class="w-full" aria-label="Invoice note" />
					</UFormField>
				</SettingsRow>

				<SettingsRow id="quote-note" title="Quote note" hint="Printed near the foot of the PDF, such as what the price includes.">
					<UFormField name="quote_footer_notes">
						<UTextarea v-model="form.quote_footer_notes" :rows="4" autoresize class="w-full" aria-label="Quote note" />
					</UFormField>
				</SettingsRow>
			</SettingsCard>

			<SettingsSaveBar submit :dirty="dirty" :saving="store.saving" @discard="onDiscard" />
		</UForm>
	</div>
</template>

<script setup lang="ts">
	import type { SettingsUpdate } from "~/stores/settings";
	import { isRichTextBlank } from "~/lib/rich-text";
	import { useSettingsStore } from "~/stores/settings";

	definePageMeta({ title: "Quotes & invoices" });

	const store = useSettingsStore();
	const toast = useToast();

	// Document-level content + defaults for quotes / invoices. Footer notes
	// moved here from the PDF page (they're document content, not render
	// config); default_prepared_by is new (migration 0038).
	type DocForm = Pick<SettingsUpdate, "invoice_footer_notes" | "quote_footer_notes" | "default_prepared_by">;

	const form = reactive<DocForm>({
		invoice_footer_notes: "",
		quote_footer_notes: "",
		default_prepared_by: ""
	});

	// TipTap JSON, or a plain name saved before this field was rich text.
	const preparedBy = computed({
		get: () => form.default_prepared_by ?? "",
		set: (v: string) => {
			form.default_prepared_by = v;
		}
	});

	const hydrate = () => {
		const s = store.settings;
		if (!s) return;
		form.invoice_footer_notes = s.invoice_footer_notes ?? "";
		form.quote_footer_notes = s.quote_footer_notes ?? "";
		form.default_prepared_by = s.default_prepared_by ?? "";
	};

	await store.ensureLoaded();
	hydrate();

	// Dirty tracking via JSON snapshot — same shape as the other settings pages.
	const formSnapshot = computed(() => JSON.stringify(form));
	const baseline = ref<string>(formSnapshot.value);
	const dirty = computed(() => formSnapshot.value !== baseline.value);
	const refreshBaseline = () => {
		baseline.value = formSnapshot.value;
	};

	const onSubmit = async () => {
		try {
			await store.save({
				invoice_footer_notes: form.invoice_footer_notes,
				quote_footer_notes: form.quote_footer_notes,
				default_prepared_by: isRichTextBlank(form.default_prepared_by) ? null : form.default_prepared_by
			});
			refreshBaseline();
			toast.add({ title: "Saved", color: "success", icon: "i-lucide-check" });
		} catch (err) {
			toast.add({
				title: "Save failed",
				description: err instanceof Error ? err.message : String(err),
				color: "error",
				icon: "i-lucide-circle-alert"
			});
		}
	};

	const onDiscard = () => {
		hydrate();
		refreshBaseline();
		toast.add({ title: "Changes discarded", color: "info", icon: "i-lucide-rotate-ccw" });
	};
</script>
