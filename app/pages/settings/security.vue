<template>
	<div class="select-none">
		<!-- select-none on the page root: static labels aren't selectable;
			form fields + the recovery key stay selectable via main.css /
			explicit select-text. -->
		<header class="mb-6 max-w-4xl mx-auto">
			<h1 class="text-2xl font-semibold flex items-center gap-2">
				Security
				<HelpButton slug="security" />
			</h1>
			<p class="text-sm text-(--ui-text-muted)">
				Two separate passwords: one locks {{ tenants.activeTenant?.name }} on this computer, the other protects the PDFs it makes.
			</p>
		</header>

		<div class="max-w-4xl mx-auto">
			<div class="space-y-6">
				<SettingsCard id="encryption" title="Database encryption" subtitle="Protects your data if this computer's files are copied or stolen.">
					<SettingsRow title="Status">
						<div class="flex items-center gap-3">
							<div
								class="size-10 rounded-md flex items-center justify-center shrink-0"
								:class="isEncrypted ? 'bg-(--tint-success)' : 'bg-(--ui-bg-muted)'"
							>
								<UIcon
									:name="isEncrypted ? 'i-lucide-shield-check' : 'i-lucide-shield-off'"
									class="size-5"
									:class="isEncrypted ? 'text-(--ui-success)' : 'text-(--ui-text-muted)'"
								/>
							</div>
							<div class="min-w-0">
								<div class="text-sm font-medium">
									{{ isEncrypted ? "Protected" : "Not protected" }}
								</div>
								<div class="text-xs text-(--ui-text-muted)">
									{{ isEncrypted
										? "This business is encrypted and needs its password to open."
										: "Anyone who can get at this computer's files can read this business." }}
								</div>
							</div>
						</div>
					</SettingsRow>

					<SettingsRow v-if="!isEncrypted" title="Turn on encryption" hint="You'll need this password each time you open the business.">
						<div class="space-y-4">
							<div class="text-sm text-(--ui-warning) bg-(--tint-warning) border border-(--ui-warning)/30 rounded-md p-3 flex gap-2">
								<UIcon name="i-lucide-triangle-alert" class="size-4 shrink-0 mt-0.5" />
								<div>
									You'll see a <span class="font-semibold">recovery key</span> once, right after enabling.
									Save it somewhere safe. If you forget the password <span class="font-semibold">and</span>
									lose the recovery key, nobody can get this business's data back.
								</div>
							</div>
							<div class="grid gap-4 @2xl:grid-cols-2">
								<UFormField label="Password" required>
									<PasswordInput v-model="enablePw" placeholder="Choose a strong password" :disabled="busy" />
								</UFormField>
								<UFormField label="Confirm password" required :error="enableMismatch ? 'Passwords don\'t match' : undefined">
									<PasswordInput
										v-model="enablePw2"
										placeholder="Type it again"
										:disabled="busy"
										@enter="onEnable"
									/>
								</UFormField>
							</div>
							<UButton icon="i-lucide-lock" :loading="busy" :disabled="busy || !enablePw || enableMismatch" @click="onEnable">
								Enable encryption
							</UButton>
						</div>
					</SettingsRow>

					<!-- Encrypted, and unlocked (the page can't be reached otherwise). -->
					<template v-else>
						<SettingsRow title="Lock now" hint="Goes back to the unlock screen without closing the app.">
							<UButton color="neutral" variant="outline" icon="i-lucide-lock" :disabled="busy" @click="onLockNow">
								Lock
							</UButton>
						</SettingsRow>

						<SettingsRow title="Change password">
							<div class="grid gap-4 @2xl:grid-cols-2">
								<UFormField label="Current password" required class="@2xl:col-span-2">
									<PasswordInput v-model="cpOld" :disabled="busy" />
								</UFormField>
								<UFormField label="New password" required>
									<PasswordInput v-model="cpNew" :disabled="busy" />
								</UFormField>
								<UFormField label="Confirm new password" required :error="cpMismatch ? 'Passwords don\'t match' : undefined">
									<PasswordInput v-model="cpNew2" :disabled="busy" @enter="onChangePassword" />
								</UFormField>
							</div>
							<UButton
								class="mt-4"
								variant="soft"
								icon="i-lucide-key-round"
								:loading="busy"
								:disabled="busy || !cpOld || !cpNew || cpMismatch"
								@click="onChangePassword"
							>
								Change password
							</UButton>
						</SettingsRow>

						<SettingsRow title="Remove protection" hint="Stores this business unencrypted again, readable by anyone who can get at this computer's files.">
							<UFormField label="Current password" required>
								<PasswordInput v-model="disablePw" :disabled="busy" @enter="onDisable" />
							</UFormField>
							<UButton
								class="mt-4"
								color="error"
								variant="soft"
								icon="i-lucide-shield-off"
								:loading="busy"
								:disabled="busy || !disablePw"
								@click="onDisable"
							>
								Remove encryption
							</UButton>
						</SettingsRow>
					</template>
				</SettingsCard>

				<SettingsCard
					id="pdf-protection"
					title="PDF protection"
					subtitle="Protected PDFs still open and print without a password, but they can't be edited, copied from or annotated."
				>
					<SettingsRow title="Owner password" hint="Leave it empty to turn protection off. Keep it safe: it's needed later to lift the limits.">
						<PasswordInput v-model="pdfForm.password" placeholder="No protection" aria-label="Owner password" />
					</SettingsRow>

					<SettingsRow title="Documents to protect">
						<div class="flex flex-wrap gap-x-6 gap-y-3">
							<UCheckbox v-model="pdfForm.quote" label="Quotes" />
							<UCheckbox v-model="pdfForm.invoice" label="Invoices" />
							<UCheckbox v-model="pdfForm.bill" label="Bills" />
							<UCheckbox v-model="pdfForm.voucher" label="Vouchers" />
							<UCheckbox v-model="pdfForm.payslip" label="Payslips" />
						</div>
						<div
							v-if="pdfGapWarning"
							class="mt-4 flex items-start gap-2 p-3 rounded-md border border-(--ui-warning)/30 bg-(--tint-warning) text-sm text-(--ui-warning)"
						>
							<UIcon name="i-lucide-triangle-alert" class="size-4 mt-0.5 shrink-0" />
							<span>Nothing is protected until you enter an owner password above.</span>
						</div>
					</SettingsRow>
				</SettingsCard>
			</div>

			<!-- PDF protection only: each database action above has its own button. -->
			<SettingsSaveBar
				label="Unsaved PDF protection changes"
				:dirty="pdfDirty"
				:saving="settings.saving"
				@save="savePdfProtection"
				@discard="discardPdf"
			/>
		</div>

		<!-- Recovery key — shown ONCE right after enabling. Non-dismissible;
			Done is gated on the user confirming they saved it. -->
		<UModal v-model:open="showRecovery" title="Save your recovery key" :dismissible="false" :close="false">
			<template #body>
				<div class="space-y-4">
					<p class="text-sm text-(--ui-text-muted)">
						This is the <span class="font-medium text-(--ui-text)">only</span> time we'll show this.
						If you forget your password, this key is the only way back into
						<span class="font-medium">{{ tenants.activeTenant?.name }}</span>.
					</p>
					<div class="bg-(--ui-bg-muted) border border-(--ui-border) rounded-md p-3 font-mono text-sm break-all select-text">
						{{ recoveryKey }}
					</div>
					<div class="flex justify-end">
						<UButton size="sm" variant="outline" :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'" @click="copyKey">
							{{ copied ? "Copied" : "Copy" }}
						</UButton>
					</div>
					<UCheckbox v-model="savedAck" label="I've saved my recovery key somewhere safe" />
				</div>
			</template>
			<template #footer>
				<div class="flex justify-end w-full">
					<UButton :disabled="!savedAck" icon="i-lucide-check" @click="onRecoveryDone">
						Done
					</UButton>
				</div>
			</template>
		</UModal>
	</div>
</template>

<script setup lang="ts">
// Security settings for the active business. Two independent areas:
//   - #encryption: at-rest database encryption (enable / change-password /
//     lock / disable), with a one-time recovery-key display. Reachable only
//     when the business is unlocked (the access guard enforces that).
//   - #pdf-protection: owner-password protection for generated PDFs (moved
//     here from /settings/pdf so all of a business's security lives together).
// The two passwords are unrelated.

	import { invoke } from "@tauri-apps/api/core";
	import { resetDbCache } from "~/lib/db";
	import { useSettingsStore } from "~/stores/settings";
	import { useTenantsStore } from "~/stores/tenants";

	definePageMeta({ title: "Security" });

	const tenants = useTenantsStore();
	const settings = useSettingsStore();
	const toast = useToast();

	await tenants.ensureLoaded();
	await settings.ensureLoaded();

	// When navigated to with a #section hash (e.g. the PDF page's "Go to PDF
	// protection" link → /settings/security#pdf-protection), scroll that
	// section into view. Deferred past the layout's route-change scroll-to-top
	// (double rAF) so our anchor scroll wins. The main content scrolls in its
	// own container, so plain hash navigation doesn't reach it.
	const route = useRoute();
	onMounted(() => {
		const hash = route.hash;
		if (!hash) return;
		requestAnimationFrame(() => requestAnimationFrame(() => {
			document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: "smooth", block: "start" });
		}));
	});

	const isEncrypted = computed(() => !!tenants.activeTenant?.encrypted);
	const busy = ref(false);
	const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

	// ---- Enable (database encryption) ----
	const enablePw = ref("");
	const enablePw2 = ref("");
	const enableMismatch = computed(() => !!enablePw2.value && enablePw.value !== enablePw2.value);
	const showRecovery = ref(false);
	const recoveryKey = ref("");
	const savedAck = ref(false);
	const copied = ref(false);

	const onEnable = async () => {
		const id = tenants.activeTenantId;
		if (!id || busy.value || !enablePw.value || enableMismatch.value) return;
		busy.value = true;
		try {
			// Close the JS pool first: this checkpoints the WAL into the main db
			// file and releases the OS handle so Rust gets a complete, flushed db
			// to encrypt. enable_tenant_encryption writes the blob + vault.json and
			// KEEPS the working db in place, so the business stays usable immediately
			// — no re-unlock step. The working db is sealed on the next lock.
			await resetDbCache();
			const key = await invoke<string>("enable_tenant_encryption", { id, password: enablePw.value });
			await tenants.refresh();
			recoveryKey.value = key;
			savedAck.value = false;
			copied.value = false;
			showRecovery.value = true;
			enablePw.value = "";
			enablePw2.value = "";
			toast.add({ title: "Encryption enabled", color: "success", icon: "i-lucide-shield-check" });
		} catch (err) {
			toast.add({ title: "Could not enable encryption", description: msg(err), color: "error", icon: "i-lucide-circle-alert" });
		} finally {
			busy.value = false;
		}
	};

	const copyKey = async () => {
		try {
			await navigator.clipboard.writeText(recoveryKey.value);
			copied.value = true;
			setTimeout(() => {
				copied.value = false;
			}, 2000);
		} catch {
			toast.add({ title: "Couldn't copy — select the key and copy it manually", color: "warning", icon: "i-lucide-circle-alert" });
		}
	};

	// Hard-reload after the user acknowledges the recovery key. Consistent with
	// the lock/tenant-switch pattern: wipes all in-memory store state and lets
	// the middleware re-hydrate from the now-encrypted tenant cleanly.
	const onRecoveryDone = () => {
		window.location.assign("/settings/security");
	};

	// ---- Change password ----
	const cpOld = ref("");
	const cpNew = ref("");
	const cpNew2 = ref("");
	const cpMismatch = computed(() => !!cpNew2.value && cpNew.value !== cpNew2.value);

	const onChangePassword = async () => {
		const id = tenants.activeTenantId;
		if (!id || busy.value || !cpOld.value || !cpNew.value || cpMismatch.value) return;
		busy.value = true;
		try {
			await invoke("change_tenant_password", { id, oldPassword: cpOld.value, newPassword: cpNew.value });
			cpOld.value = "";
			cpNew.value = "";
			cpNew2.value = "";
			toast.add({ title: "Password changed", color: "success", icon: "i-lucide-check" });
		} catch (err) {
			const raw = msg(err);
			toast.add({
				title: "Could not change password",
				description: /invalid password|auth/i.test(raw) ? "The current password is incorrect." : raw,
				color: "error",
				icon: "i-lucide-circle-alert"
			});
		} finally {
			busy.value = false;
		}
	};

	// ---- Disable ----
	const disablePw = ref("");
	const onDisable = async () => {
		const id = tenants.activeTenantId;
		if (!id || busy.value || !disablePw.value) return;
		busy.value = true;
		try {
			// disable removes the blob + vault.json and clears the session; it does
			// NOT rename the working db, so the open pool is fine.
			await invoke("disable_tenant_encryption", { id, password: disablePw.value });
			await tenants.refresh();
			disablePw.value = "";
			toast.add({ title: "Encryption removed", color: "info", icon: "i-lucide-shield-off" });
		} catch (err) {
			const raw = msg(err);
			disablePw.value = "";
			toast.add({
				title: "Could not remove encryption",
				description: /invalid password|auth/i.test(raw) ? "The password is incorrect." : raw,
				color: "error",
				icon: "i-lucide-circle-alert"
			});
		} finally {
			busy.value = false;
		}
	};

	// ---- Lock now ----
	const onLockNow = async () => {
		const id = tenants.activeTenantId;
		if (!id || busy.value) return;
		busy.value = true;
		try {
			// Close the pool so the lock's re-encrypt + rename + delete succeed,
			// then hard-reload: the middleware routes the now-locked business to
			// /unlock.
			await resetDbCache();
			await invoke("lock_tenant", { id });
			window.location.assign("/");
		} catch (err) {
			busy.value = false;
			toast.add({ title: "Could not lock", description: msg(err), color: "error", icon: "i-lucide-circle-alert" });
		}
	};

	// ---- PDF protection (owner password on generated PDFs) ----
	// Moved here from /settings/pdf. Fields live on company_settings; the five
	// per-type flags are 0/1 INTEGERs modelled as booleans on the form.
	const pdfForm = reactive({
		password: "",
		quote: false,
		invoice: false,
		bill: false,
		voucher: false,
		payslip: false
	});

	const hydratePdf = () => {
		const s = settings.settings;
		if (!s) return;
		pdfForm.password = s.pdf_protect_password ?? "";
		pdfForm.quote = !!s.pdf_protect_quote;
		pdfForm.invoice = !!s.pdf_protect_invoice;
		pdfForm.bill = !!s.pdf_protect_bill;
		pdfForm.voucher = !!s.pdf_protect_voucher;
		pdfForm.payslip = !!s.pdf_protect_payslip;
	};
	hydratePdf();

	const pdfSnapshot = computed(() => JSON.stringify(pdfForm));
	const pdfBaseline = ref(pdfSnapshot.value);
	const pdfDirty = computed(() => pdfSnapshot.value !== pdfBaseline.value);

	const pdfGapWarning = computed(() =>
		!pdfForm.password.trim()
		&& (pdfForm.quote || pdfForm.invoice || pdfForm.bill || pdfForm.voucher || pdfForm.payslip)
	);

	const discardPdf = () => {
		hydratePdf();
		pdfBaseline.value = pdfSnapshot.value;
		toast.add({ title: "Changes discarded", color: "info", icon: "i-lucide-rotate-ccw" });
	};

	const savePdfProtection = async () => {
		try {
			await settings.save({
				pdf_protect_password: pdfForm.password.trim() || null,
				pdf_protect_quote: pdfForm.quote ? 1 : 0,
				pdf_protect_invoice: pdfForm.invoice ? 1 : 0,
				pdf_protect_bill: pdfForm.bill ? 1 : 0,
				pdf_protect_voucher: pdfForm.voucher ? 1 : 0,
				pdf_protect_payslip: pdfForm.payslip ? 1 : 0
			});
			pdfBaseline.value = pdfSnapshot.value;
			toast.add({ title: "PDF protection saved", color: "success", icon: "i-lucide-check" });
		} catch (err) {
			toast.add({ title: "Save failed", description: msg(err), color: "error", icon: "i-lucide-circle-alert" });
		}
	};
</script>
