<template>
	<div class="select-none">
		<!-- select-none on the page root: static labels and copy aren't
			selectable; form fields stay selectable via the input rule
			in main.css. -->
		<!-- Three cards, split like Appearance: each subtitle says when a change
			takes effect. The logo, bank accounts and signatures write at once;
			everything typed into a field waits for the save bar. -->
		<header class="mb-6 max-w-4xl mx-auto">
			<h1 class="text-2xl font-semibold">
				Business details
			</h1>
			<p class="text-sm text-(--ui-text-muted)">
				Who you are, how clients pay you, and what new documents start with.
			</p>
		</header>

		<UForm
			:schema="schema"
			:state="form"
			class="max-w-4xl mx-auto"
			@submit="onSubmit"
		>
			<div class="space-y-6">
				<SettingsCard title="Your business" subtitle="Used on quotes, invoices and your other PDFs.">
					<SettingsRow id="company" title="Name and tax number" hint="Your registered name, as it should appear on invoices.">
						<div class="grid gap-4 @2xl:grid-cols-2">
							<UFormField label="Business name" name="business_name" required>
								<UInput v-model="form.business_name" placeholder="Acme (Pvt) Ltd" />
							</UFormField>
							<UFormField label="Tax / VAT registration ID" name="tax_id">
								<UInput v-model="form.tax_id" />
							</UFormField>
						</div>
					</SettingsRow>

					<SettingsRow id="logo" title="Logo" hint="A square picture: PNG, JPG, WebP or SVG. Saved as soon as you choose it.">
						<div class="flex items-center gap-5">
							<!-- Upload / drop zone. The tile goes fixed white once a logo
								is set: this mark renders on a white plate in the sidebar,
								welcome screen and Businesses list, so the preview has to
								show the same substrate. The empty state keeps the muted
								theme background — a white square holding a grey icon reads
								as a broken image in dark mode. -->
							<div
								class="group relative size-24 shrink-0 rounded-xl border-2 border-dashed flex items-center justify-center overflow-hidden transition cursor-pointer" :class="[
									dragOver
										? 'border-(--ui-primary) bg-(--ui-primary)/5 scale-[1.02]'
										: store.logoSrc
											? 'border-(--ui-border-accented) bg-white hover:border-(--ui-primary)/60'
											: 'border-(--ui-border-accented) bg-(--ui-bg-muted) hover:border-(--ui-primary)/60'
								]"
								role="button"
								tabindex="0"
								:aria-label="store.logoSrc ? 'Replace logo' : 'Upload logo'"
								@click="pickLogo"
								@keydown.enter.prevent="pickLogo"
								@keydown.space.prevent="pickLogo"
								@dragover.prevent="dragOver = true"
								@dragenter.prevent="dragOver = true"
								@dragleave.prevent="dragOver = false"
								@drop.prevent="onDrop"
							>
								<input
									ref="fileInput"
									type="file"
									accept="image/png,image/jpeg,image/webp,image/svg+xml"
									class="hidden"
									@change="onFileChange"
								>
								<img
									v-if="store.logoSrc"
									:src="store.logoSrc"
									alt="Logo"
									class="max-w-full max-h-full object-contain p-2"
								>
								<UIcon v-else name="i-lucide-image-up" class="size-7 text-(--ui-text-muted)" />
							</div>
							<div>
								<div class="flex flex-wrap items-center gap-2">
									<UButton icon="i-lucide-upload" size="sm" variant="soft" @click="pickLogo">
										{{ store.settings?.logo_path ? "Replace" : "Upload logo" }}
									</UButton>
									<!-- SVG has no crop: it passes through as vector, so there's
										no raster source to re-crop. -->
									<UButton
										v-if="store.settings?.logo_path && !isSvgLogo"
										icon="i-lucide-crop"
										size="sm"
										variant="ghost"
										color="neutral"
										@click="openLogoRecrop"
									>
										Crop again
									</UButton>
									<UButton
										v-if="store.settings?.logo_path"
										icon="i-lucide-trash-2"
										size="sm"
										variant="ghost"
										color="neutral"
										@click="removeLogo"
									>
										Remove
									</UButton>
								</div>
								<p class="mt-2 text-xs text-(--ui-text-muted)">
									Or drop a picture on the square.
								</p>
							</div>
						</div>
					</SettingsRow>

					<SettingsRow id="contact" title="Contact" hint="How clients reach you.">
						<div class="grid gap-4 @2xl:grid-cols-2">
							<UFormField label="Email" name="email">
								<UInput
									v-model="form.email"
									type="email"
									leading-icon="i-lucide-mail"
									placeholder="hello@acme.lk"
								/>
							</UFormField>
							<UFormField label="Phone" name="phone">
								<UInput
									v-model="form.phone"
									leading-icon="i-lucide-phone"
									placeholder="+94 ..."
								/>
							</UFormField>
							<UFormField label="Website" name="website" class="@2xl:col-span-2">
								<UInput
									v-model="form.website"
									leading-icon="i-lucide-globe"
									placeholder="https://"
								/>
							</UFormField>
						</div>
					</SettingsRow>

					<SettingsRow id="address" title="Address" hint="Empty lines are left out of your PDFs.">
						<div class="grid gap-4 @2xl:grid-cols-6">
							<UFormField label="Address line 1" name="address_line1" class="@2xl:col-span-6">
								<UInput v-model="form.address_line1" />
							</UFormField>
							<UFormField label="Address line 2" name="address_line2" class="@2xl:col-span-6">
								<UInput v-model="form.address_line2" />
							</UFormField>
							<UFormField label="City" name="city" class="@2xl:col-span-2">
								<UInput v-model="form.city" />
							</UFormField>
							<UFormField label="Postal code" name="postal_code" class="@2xl:col-span-2">
								<UInput v-model="form.postal_code" />
							</UFormField>
							<UFormField label="Country" name="country" class="@2xl:col-span-2">
								<UInput v-model="form.country" />
							</UFormField>
						</div>
					</SettingsRow>
				</SettingsCard>

				<!-- Managed lists. They sit inside the form for layout only: each
					row's action is its own immediate write. -->
				<SettingsCard title="Payment and sign-off" subtitle="Changes here are saved right away.">
					<!-- One bank is the default, applied to new quotes / invoices with a
						per-document override on the detail page. -->
					<SettingsRow id="bank-accounts" title="Bank accounts" hint="Printed on invoices so clients know where to pay. New quotes and invoices use the default.">
						<ul v-if="banksStore.activeBanks.length" :class="LIST">
							<li v-for="bank in banksStore.activeBanks" :key="bank.id" :class="LIST_ROW">
								<div class="flex-1 min-w-0">
									<div class="flex items-center gap-2 flex-wrap text-sm">
										<!-- Colour tag — the same dot marks this account on the
											vouchers list, bank pickers, and reconcile. -->
										<BankColorDot :color="bank.color" />
										<span class="font-medium truncate">{{ bank.label }}</span>
										<UBadge v-if="bank.is_default === 1" color="primary" variant="subtle" size="sm">
											Default
										</UBadge>
									</div>
									<div class="text-xs text-(--ui-text-muted) truncate mt-0.5">
										<span>{{ bank.bank_name || "—" }}</span>
										<span v-if="bank.bank_account_number" class="tabular-nums"> · {{ bank.bank_account_number }}</span>
										<span v-if="bank.bank_branch"> · {{ bank.bank_branch }}</span>
									</div>
								</div>
								<UDropdownMenu :items="bankMenuItems(bank)">
									<UButton
										size="sm"
										variant="ghost"
										color="neutral"
										icon="i-lucide-ellipsis-vertical"
										:aria-label="`Actions for ${bank.label}`"
									/>
								</UDropdownMenu>
							</li>
						</ul>
						<p v-else class="mb-3 text-sm text-(--ui-text-muted)">
							No bank accounts yet.
						</p>
						<UButton size="sm" variant="soft" icon="i-lucide-plus" @click="openNewBank">
							Add bank account
						</UButton>
					</SettingsRow>

					<!-- Reusable rich-text sign-offs shared across letters and the
						"Prepared by" block on quotes / invoices. -->
					<SettingsRow id="signatures" title="Signatures" hint="Sign-offs for letters, and for Prepared by on quotes and invoices. New letters start with the default.">
						<ul v-if="sigStore.signatures.length" :class="LIST">
							<li v-for="s in sigStore.signatures" :key="s.id" :class="LIST_ROW">
								<div class="min-w-0 flex-1">
									<div class="flex items-center gap-2 flex-wrap text-sm">
										<span class="font-medium truncate">{{ s.name }}</span>
										<UBadge v-if="s.is_default === 1" color="primary" variant="subtle" size="sm">
											Default
										</UBadge>
									</div>
									<div class="text-xs text-(--ui-text-muted) truncate mt-0.5">
										{{ signaturePreview(s.body_json) || "Empty" }}
									</div>
								</div>
								<UDropdownMenu :items="signatureMenuItems(s)">
									<UButton
										size="sm"
										variant="ghost"
										color="neutral"
										icon="i-lucide-ellipsis-vertical"
										:aria-label="`Actions for ${s.name}`"
									/>
								</UDropdownMenu>
							</li>
						</ul>
						<p v-else class="mb-3 text-sm text-(--ui-text-muted)">
							No signatures yet.
						</p>
						<UButton size="sm" variant="soft" icon="i-lucide-plus" @click="openSignature(null)">
							Add signature
						</UButton>
					</SettingsRow>
				</SettingsCard>

				<SettingsCard title="Money and defaults" subtitle="Documents you have already made keep their own rate and dates.">
					<SettingsRow id="currency" title="Currency" hint="Used for every amount in the app and on PDFs. Changing it doesn't convert amounts you have already entered.">
						<UFormField name="currency_code">
							<CurrencyPicker
								v-model:code="form.currency_code"
								v-model:symbol-override="form.currency_symbol_override"
							/>
						</UFormField>
					</SettingsRow>

					<SettingsRow id="defaults" title="New documents" hint="What a new quote or invoice starts with. You can change it on each one.">
						<div class="grid gap-4 @2xl:grid-cols-3">
							<UFormField label="VAT rate (%)" name="default_vat_rate">
								<UInputNumber
									v-model="vatRatePct"
									:step="0.5"
									:min="0"
									:max="100"
									class="w-full"
								/>
							</UFormField>
							<UFormField label="Quote valid for (days)" name="default_quote_validity_days">
								<UInputNumber
									v-model="form.default_quote_validity_days"
									:min="0"
									:max="365"
									class="w-full"
								/>
							</UFormField>
							<UFormField label="Payment due in (days)" name="default_payment_terms_days">
								<UInputNumber
									v-model="form.default_payment_terms_days"
									:min="0"
									:max="365"
									class="w-full"
								/>
							</UFormField>
						</div>
					</SettingsRow>

					<SettingsRow id="fiscal-year" title="Fiscal year" hint="Sets the Fiscal year choice in date filters and reports, and the year on payslips.">
						<UFormField label="Starts in" name="fiscal_year_start_month" class="@2xl:max-w-1/3">
							<USelect
								v-model="form.fiscal_year_start_month"
								:items="months"
								value-key="value"
								class="w-full"
							/>
						</UFormField>
					</SettingsRow>
				</SettingsCard>
			</div>

			<!-- Sticky save bar — lives inside the form so it shares the
				scrollable <main> ancestor; position:sticky pins it to the
				bottom of the viewport without taking it out of normal flow
				(avoids the second scrollbar that position:fixed introduced
				here). -->
			<div
				class="sticky bottom-0 -mx-2 mt-6 transition-all duration-200"
				:class="dirty
					? 'opacity-100 translate-y-0 pointer-events-auto'
					: 'opacity-0 translate-y-3 pointer-events-none'"
			>
				<div class="rounded-xl backdrop-blur-md bg-(--ui-bg)/90 border border-(--ui-border) shadow-lg px-4 py-3 flex items-center justify-between gap-4">
					<div class="flex items-center gap-2 text-sm">
						<span class="relative flex size-2">
							<span class="absolute inline-flex h-full w-full rounded-full bg-(--ui-warning) opacity-75 animate-ping" />
							<span class="relative inline-flex size-2 rounded-full bg-(--ui-warning)" />
						</span>
						<span class="text-(--ui-text)">Unsaved changes</span>
					</div>
					<div class="flex items-center gap-2">
						<UButton
							variant="ghost"
							color="neutral"
							:disabled="store.saving || !dirty"
							@click="onDiscard"
						>
							Discard
						</UButton>
						<UButton
							:loading="store.saving"
							:disabled="!dirty"
							icon="i-lucide-save"
							type="submit"
						>
							Save changes
						</UButton>
					</div>
				</div>
			</div>
		</UForm>

		<!-- Bank account create / edit modal. -->
		<BusinessBankFormModal v-model:open="bankModalOpen" :bank="editingBank" />

		<!-- Signature create / edit modal (shared with letters + quotes/invoices). -->
		<LetterSignatureFormModal v-model:open="signatureModalOpen" :signature="editingSignature" />

		<!-- Delete confirmation. Bank rows on issued quotes / invoices have
			their data frozen in bank_details_snapshot, so deletion can't
			corrupt history — drafts with the deleted bank linked fall back
			to the default at next save (ON DELETE SET NULL on the FK). -->
		<UModal
			:open="bankToDelete !== null"
			title="Delete this bank account?"
			@update:open="(v) => { if (!v) bankToDelete = null }"
		>
			<template #body>
				<div class="space-y-3 text-sm">
					<p>
						This removes <span class="font-medium">{{ bankToDelete?.label }}</span> from your bank accounts list.
					</p>
					<p class="text-(--ui-text-muted)">
						Quotes and invoices that have already been issued keep their
						bank details on the PDF — those are frozen at issue time and
						are not affected by deletion.
					</p>
					<p v-if="bankToDelete?.is_default === 1" class="text-(--ui-warning)">
						This is the default bank. Another bank will be promoted to
						default after deletion.
					</p>
				</div>
			</template>
			<template #footer>
				<div class="flex justify-end gap-2 w-full">
					<UButton color="neutral" variant="ghost" @click="() => { bankToDelete = null }">
						Cancel
					</UButton>
					<UButton
						color="error"
						:loading="deletingBank"
						icon="i-lucide-trash-2"
						@click="confirmDeleteBank"
					>
						Delete bank account
					</UButton>
				</div>
			</template>
		</UModal>

		<!-- aspect=1: every surface that shows this mark is a square slot, so a
			square crop fills it instead of letterboxing. -->
		<ImageCropModal
			v-model:open="cropOpen"
			:image-blob="cropBlob"
			:initial-rect="cropInitial"
			:source-note="cropSourceNote"
			:aspect="1"
			title="Crop business logo"
			hint="Drag to reposition; pull a corner to resize. Locked to a square, because this mark appears in square slots in the sidebar, welcome screen and business list. Your original upload is kept."
			@cropped="onLogoCropped"
			@cancel="onLogoCropCancel"
		/>
	</div>
</template>

<script setup lang="ts">
	import type { CropRect } from "~/lib/crop-rect";
	import type { BusinessBankRow } from "~/stores/business_banks";
	import type { LetterSignatureRow } from "~/stores/letter_signatures";
	import type { SettingsUpdate } from "~/stores/settings";
	import { z } from "zod";
	import CurrencyPicker from "~/components/CurrencyPicker.vue";
	import ImageCropModal from "~/components/ImageCropModal.vue";
	import { readBusinessAsset, saveBusinessAsset } from "~/lib/business-assets";
	import { signaturePreview } from "~/lib/signature-preview";
	import { useBusinessBanksStore } from "~/stores/business_banks";
	import { useLetterSignaturesStore } from "~/stores/letter_signatures";
	import { useSettingsStore } from "~/stores/settings";
	import { useTenantsStore } from "~/stores/tenants";

	definePageMeta({ title: "Business details" });

	const store = useSettingsStore();
	const banksStore = useBusinessBanksStore();
	const sigStore = useLetterSignaturesStore();
	const tenants = useTenantsStore();
	const toast = useToast();

	// This page owns only the identity / address / operational-default columns.
	// Everything else on company_settings belongs to a sibling settings page
	// (Appearance: ui_font/pdf_font/theme_color; PDF: templates + header logo +
	// footer notes + pdf_theme_color; Payroll: cycle + statutory + PAYE; etc.).
	// Pick exactly what we manage rather than Omit — so new columns added to
	// SettingsUpdate don't silently become required fields on this form.
	type CompanyFormKey
		= | "business_name" | "address_line1" | "address_line2" | "city" | "postal_code"
			| "country" | "tax_id" | "email" | "phone" | "website" | "logo_path"
			| "default_vat_rate" | "default_payment_terms_days" | "default_quote_validity_days"
			| "fiscal_year_start_month" | "currency_code" | "currency_symbol_override";
	type CompanyForm = Pick<SettingsUpdate, CompanyFormKey>;

	const form = reactive<CompanyForm>({
		business_name: "",
		address_line1: "",
		address_line2: "",
		city: "",
		postal_code: "",
		country: "Sri Lanka",
		tax_id: "",
		email: "",
		phone: "",
		website: "",
		logo_path: null,
		default_vat_rate: 1800,
		default_payment_terms_days: 30,
		default_quote_validity_days: 30,
		fiscal_year_start_month: 1,
		currency_code: "LKR",
		currency_symbol_override: null
	});

	// Tax rate is stored in basis points (1800 = 18.00%) but the user types
	// percent. Bind a separate ref and project on save.
	const vatRatePct = ref<number>(18);

	const months = [
		{ label: "January", value: 1 },
		{ label: "February", value: 2 },
		{ label: "March", value: 3 },
		{ label: "April", value: 4 },
		{ label: "May", value: 5 },
		{ label: "June", value: 6 },
		{ label: "July", value: 7 },
		{ label: "August", value: 8 },
		{ label: "September", value: 9 },
		{ label: "October", value: 10 },
		{ label: "November", value: 11 },
		{ label: "December", value: 12 }
	];

	const LIST = "mb-3 rounded-md border border-(--ui-border) divide-y divide-(--ui-border)";
	const LIST_ROW = "flex items-center gap-3 py-2.5 pl-4 pr-2";

	const hydrate = () => {
		const s = store.settings;
		if (!s) return;
		form.business_name = s.business_name;
		form.address_line1 = s.address_line1 ?? "";
		form.address_line2 = s.address_line2 ?? "";
		form.city = s.city ?? "";
		form.postal_code = s.postal_code ?? "";
		form.country = s.country ?? "Sri Lanka";
		form.tax_id = s.tax_id ?? "";
		form.email = s.email ?? "";
		form.phone = s.phone ?? "";
		form.website = s.website ?? "";
		form.logo_path = s.logo_path;
		form.default_vat_rate = s.default_vat_rate;
		form.default_payment_terms_days = s.default_payment_terms_days;
		form.default_quote_validity_days = s.default_quote_validity_days;
		form.fiscal_year_start_month = s.fiscal_year_start_month;
		form.currency_code = s.currency_code ?? "LKR";
		form.currency_symbol_override = s.currency_symbol_override ?? null;
		vatRatePct.value = s.default_vat_rate / 100;
	};

	await Promise.all([store.ensureLoaded(), banksStore.ensureLoaded(), sigStore.load()]);
	hydrate();

	// --- Signatures management ------------------------------------------
	// Shared reusable sign-offs (letter_signatures table) — the same list
	// injected into letters and the quote/invoice "Prepared by" field.
	// Row actions write directly via the store; the modal writes on its
	// own, so we refetch when it closes.
	const sigBusy = ref(false);
	const signatureModalOpen = ref(false);
	const editingSignature = ref<LetterSignatureRow | null>(null);
	const sigErr = (e: unknown) => (e instanceof Error ? e.message : String(e));

	const openSignature = (s: LetterSignatureRow | null) => {
		editingSignature.value = s;
		signatureModalOpen.value = true;
	};
	watch(signatureModalOpen, (open) => {
		if (!open) void sigStore.load();
	});
	const setSignatureDefault = async (s: LetterSignatureRow) => {
		sigBusy.value = true;
		try {
			await sigStore.setDefault(s.id);
		} catch (err) {
			toast.add({ title: "Could not update", description: sigErr(err), color: "error", icon: "i-lucide-circle-alert" });
		} finally {
			sigBusy.value = false;
		}
	};
	const removeSignature = async (s: LetterSignatureRow) => {
		sigBusy.value = true;
		try {
			await sigStore.remove(s.id);
			toast.add({ title: `Deleted "${s.name}"`, color: "success", icon: "i-lucide-trash-2" });
		} catch (err) {
			toast.add({ title: "Could not delete", description: sigErr(err), color: "error", icon: "i-lucide-circle-alert" });
		} finally {
			sigBusy.value = false;
		}
	};

	// Per-row dropdown, mirroring the bank-account menu: Set-default only
	// when the row isn't already default, then Delete in its own group so
	// the menu draws a divider above it.
	const signatureMenuItems = (s: LetterSignatureRow) => {
		const primary: { label: string, icon: string, disabled?: boolean, onSelect: () => void | Promise<void> }[] = [];
		if (s.is_default !== 1) {
			primary.push({
				label: "Set as default",
				icon: "i-lucide-star",
				disabled: sigBusy.value,
				onSelect: () => setSignatureDefault(s)
			});
		}
		primary.push({
			label: "Edit",
			icon: "i-lucide-pencil",
			onSelect: () => openSignature(s)
		});
		return [primary, [
			{
				label: "Delete",
				icon: "i-lucide-trash-2",
				disabled: sigBusy.value,
				class: "text-(--ui-error) hover:bg-(--ui-error)/10 [&>span>span:first-child]:text-(--ui-error)",
				onSelect: () => removeSignature(s)
			}
		]];
	};

	// --- Bank accounts management ---------------------------------------
	// The list lives inside the same form for layout rhythm but its row
	// actions write directly (no form-submit flow needed). Edit / create
	// open the modal, set-default is a single atomic UPDATE, delete is
	// guarded by a confirmation modal that mentions the snapshot
	// preservation so the user understands historical PDFs stay intact.

	const bankModalOpen = ref(false);
	const editingBank = ref<BusinessBankRow | null>(null);
	const bankToDelete = ref<BusinessBankRow | null>(null);
	const deletingBank = ref(false);

	const openNewBank = () => {
		editingBank.value = null;
		bankModalOpen.value = true;
	};
	const openEditBank = (bank: BusinessBankRow) => {
		editingBank.value = bank;
		bankModalOpen.value = true;
	};

	const setBankDefault = async (bank: BusinessBankRow) => {
		try {
			await banksStore.setDefault(bank.id);
			toast.add({
				title: `${bank.label} is now the default`,
				color: "success",
				icon: "i-lucide-check"
			});
		} catch (err) {
			toast.add({
				title: "Could not set default",
				description: err instanceof Error ? err.message : String(err),
				color: "error",
				icon: "i-lucide-circle-alert"
			});
		}
	};

	const askDeleteBank = (bank: BusinessBankRow) => {
		bankToDelete.value = bank;
	};

	const confirmDeleteBank = async () => {
		const bank = bankToDelete.value;
		if (!bank) return;
		deletingBank.value = true;
		try {
			await banksStore.remove(bank.id);
			// If we just deleted the default and other banks remain, promote
			// the first one so quotes / invoices don't lose their auto-pick.
			if (bank.is_default === 1 && banksStore.activeBanks.length > 0) {
				const promote = banksStore.activeBanks[0];
				if (promote) await banksStore.setDefault(promote.id);
			}
			toast.add({
				title: `${bank.label} deleted`,
				color: "info",
				icon: "i-lucide-trash-2"
			});
			bankToDelete.value = null;
		} catch (err) {
			toast.add({
				title: "Could not delete",
				description: err instanceof Error ? err.message : String(err),
				color: "error",
				icon: "i-lucide-circle-alert"
			});
		} finally {
			deletingBank.value = false;
		}
	};

	// Per-row dropdown items. The Set-default item only appears when the
	// row isn't already the default. Delete is in its own group so the
	// menu draws a divider above it, matching the convention on document
	// list pages.
	const bankMenuItems = (bank: BusinessBankRow) => {
		const primary: { label: string, icon: string, onSelect: () => void | Promise<void> }[] = [];
		if (bank.is_default !== 1) {
			primary.push({
				label: "Set as default",
				icon: "i-lucide-star",
				onSelect: () => setBankDefault(bank)
			});
		}
		primary.push({
			label: "Edit",
			icon: "i-lucide-pencil",
			onSelect: () => openEditBank(bank)
		});
		return [primary, [
			{
				label: "Delete",
				icon: "i-lucide-trash-2",
				class: "text-(--ui-error) hover:bg-(--ui-error)/10 [&>span>span:first-child]:text-(--ui-error)",
				onSelect: () => askDeleteBank(bank)
			}
		]];
	};

	// Dirty tracking via JSON snapshot. Re-baselined after save / discard.
	const formSnapshot = computed(() =>
		JSON.stringify({ ...form, _vat: vatRatePct.value })
	);
	const baseline = ref<string>(formSnapshot.value);
	const dirty = computed(() => formSnapshot.value !== baseline.value);
	const refreshBaseline = () => {
		baseline.value = formSnapshot.value;
	};

	const schema = z.object({
		business_name: z.string().trim().min(1, "Business name is required"),
		// Nullable to match the form model (CompanyForm.email is `string | null`
		// via SettingsUpdate) so <UForm :state="form"> typechecks. Runtime value
		// is always a string ("" when blank) — null never actually reaches here.
		email: z.union([z.literal(""), z.string().email("Invalid email")]).nullable(),
		default_payment_terms_days: z.number().int().min(0).max(365),
		default_quote_validity_days: z.number().int().min(0).max(365),
		fiscal_year_start_month: z.number().int().min(1).max(12)
	});

	type Schema = z.output<typeof schema>;

	const onSubmit = async (_event: { data: Schema }) => {
		const patch: Partial<SettingsUpdate> = {
			...form,
			// Project percent → basis points. 18.5% → 1850. Always integer.
			default_vat_rate: Math.round(vatRatePct.value * 100)
		};
		try {
			await store.save(patch);
			refreshBaseline();
			toast.add({ title: "Settings saved", color: "success", icon: "i-lucide-check" });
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
		toast.add({
			title: "Changes discarded",
			color: "info",
			icon: "i-lucide-rotate-ccw"
		});
	};

	// ----- Logo handling -------------------------------------------------------

	const fileInput = useTemplateRef<HTMLInputElement>("fileInput");
	const dragOver = ref(false);
	const pickLogo = () => fileInput.value?.click();

	// Use an HTML <input type="file"> rather than the Tauri dialog plugin: it
	// gives us the raw File bytes directly, so we never need fs-read capability
	// on the user's arbitrary source path. The write into the portable business
	// folder (<folder>/logos/logo.<ext>) is done by the Rust `save_business_asset`
	// command (std::fs, unscoped) — the business folder can live on ANY drive
	// (e.g. D:\), which the fs plugin's capability scope can't cover.
	// Raster uploads keep the untouched original (logos/logo-original.<ext>)
	// and open the crop modal locked to 1:1; the crop writes the
	// logos/logo.<ext> derivative every surface renders. SVG bypasses cropping
	// — rasterising a vector mark would throw away the sharpness that's the
	// whole reason to upload one.
	const cropOpen = ref(false);
	const cropBlob = ref<Blob | null>(null);
	const cropInitial = ref<CropRect | null>(null);
	const cropSourceNote = ref<string | undefined>(undefined);
	// Extension of the source being cropped; the derivative is always PNG.
	const cropExt = ref("png");
	// True while the open modal belongs to a just-uploaded file, as opposed to
	// a Re-crop of the existing logo.
	const freshUpload = ref(false);

	const isSvgLogo = computed(() =>
		(store.settings?.logo_path ?? "").toLowerCase().endsWith(".svg"));

	const parseCropRect = (json: string | null): CropRect | null => {
		if (!json) return null;
		try {
			const r = JSON.parse(json) as CropRect;
			return Number.isFinite(r.x) && Number.isFinite(r.y) && r.w > 0 && r.h > 0 ? r : null;
		} catch {
			return null;
		}
	};

	// Write the derivative every surface renders.
	//
	// `ext` MUST be the extension of the file actually written: cropping emits
	// a PNG, so a JPEG upload lands as logo.png. tenants.json mirrors this
	// filename and the welcome screen + Businesses list read it DIRECTLY,
	// without going through the DB — handing them the pre-crop extension would
	// point both at a file that no longer exists.
	const saveLogoDerivative = async (bytes: number[], ext: string, cropJson: string | null) => {
		const tenantId = tenants.activeTenantId;
		if (!tenantId) return;
		const target = await saveBusinessAsset(tenantId, "logo", ext, bytes);
		await store.save({ logo_path: target, logo_crop: cropJson });
		await tenants.setLogoFile(tenantId, `logo.${ext}`);
		form.logo_path = target;
		refreshBaseline();
	};

	const uploadLogo = async (file: File) => {
		const tenantId = tenants.activeTenantId;
		if (!tenantId) {
			toast.add({ title: "No active business", color: "error", icon: "i-lucide-circle-alert" });
			return;
		}

		try {
			const bytes = Array.from(new Uint8Array(await file.arrayBuffer()));
			const ext = (file.name.split(".").pop() ?? "png").toLowerCase();

			if (ext === "svg") {
				await saveLogoDerivative(bytes, ext, null);
				toast.add({ title: "Logo updated", color: "success", icon: "i-lucide-check" });
				return;
			}

			// Raster: keep the untouched original, then offer the crop.
			await saveBusinessAsset(tenantId, "logo-original", ext, bytes);
			cropExt.value = ext;
			cropBlob.value = new Blob([new Uint8Array(bytes)], { type: file.type || "image/png" });
			cropInitial.value = null;
			cropSourceNote.value = undefined;
			freshUpload.value = true;
			cropOpen.value = true;
		} catch (err) {
			toast.add({
				title: "Logo upload failed",
				description: err instanceof Error ? err.message : String(err),
				color: "error",
				icon: "i-lucide-circle-alert"
			});
		}
	};

	const onLogoCropped = async (rect: CropRect, blob: Blob) => {
		try {
			const bytes = Array.from(new Uint8Array(await blob.arrayBuffer()));
			await saveLogoDerivative(bytes, "png", JSON.stringify(rect));
			toast.add({ title: "Logo updated", color: "success", icon: "i-lucide-check" });
		} catch (err) {
			toast.add({
				title: "Crop failed",
				description: err instanceof Error ? err.message : String(err),
				color: "error",
				icon: "i-lucide-circle-alert"
			});
		}
	};

	const onLogoCropCancel = async () => {
		// Only a FRESH upload needs the fallback save — the file mustn't be
		// lost just because the user skipped cropping. Cancelling a re-crop
		// leaves the existing derivative alone.
		if (!cropBlob.value || !freshUpload.value) return;
		try {
			const bytes = Array.from(new Uint8Array(await cropBlob.value.arrayBuffer()));
			await saveLogoDerivative(bytes, cropExt.value, null);
			toast.add({ title: "Logo saved (uncropped)", color: "info", icon: "i-lucide-check" });
		} catch (err) {
			toast.add({
				title: "Logo upload failed",
				description: err instanceof Error ? err.message : String(err),
				color: "error",
				icon: "i-lucide-circle-alert"
			});
		}
	};

	const openLogoRecrop = async () => {
		const tenantId = tenants.activeTenantId;
		if (!tenantId) return;
		freshUpload.value = false;
		try {
			let ext = "png";
			let bytes: number[] = [];
			try {
				[ext, bytes] = await readBusinessAsset(tenantId, "logo-original");
				cropSourceNote.value = undefined;
			} catch {
				// Original missing (uploaded before the cropper, or restored from
				// a backup — originals are local-only): crop the derivative.
				[ext, bytes] = await readBusinessAsset(tenantId, "logo");
				cropSourceNote.value = "Original file not found — cropping the current logo instead.";
			}
			cropExt.value = ext;
			cropBlob.value = new Blob([new Uint8Array(bytes)], { type: `image/${ext === "jpg" ? "jpeg" : ext}` });
			cropInitial.value = cropSourceNote.value ? null : parseCropRect(store.settings?.logo_crop ?? null);
			cropOpen.value = true;
		} catch (err) {
			toast.add({
				title: "Couldn't open crop",
				description: err instanceof Error ? err.message : String(err),
				color: "error",
				icon: "i-lucide-circle-alert"
			});
		}
	};

	const onFileChange = async (event: Event) => {
		const input = event.target as HTMLInputElement;
		const file = input.files?.[0];
		input.value = ""; // allow re-picking the same file
		if (file) await uploadLogo(file);
	};

	const onDrop = async (event: DragEvent) => {
		dragOver.value = false;
		const file = event.dataTransfer?.files?.[0];
		if (!file) return;
		if (!file.type.startsWith("image/")) {
			toast.add({
				title: "Only image files are accepted",
				color: "error",
				icon: "i-lucide-circle-alert"
			});
			return;
		}
		await uploadLogo(file);
	};

	const removeLogo = async () => {
		await store.save({ logo_path: null, logo_crop: null });
		form.logo_path = null;
		refreshBaseline();
		if (tenants.activeTenantId) {
			await tenants.setLogoFile(tenants.activeTenantId, null);
		}
		toast.add({ title: "Logo removed", color: "info", icon: "i-lucide-image-off" });
	};
</script>
