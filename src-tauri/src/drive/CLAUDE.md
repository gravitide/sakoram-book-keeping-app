# Google Drive backup — notes

> Moved out of the root `CLAUDE.md` (Google Drive backup section; also covers the frontend side: DriveBackupCard, drive_backup store, useDriveBackupAction). Section names it mentions —
> "Golden rules", "Connection pool caveat", "Known landmines" — are in the root file.

## Google Drive backup (optional, opt-in)

Disaster recovery, not sync. The user connects **their own** Google Drive
("Sign in with Google" — we host nothing, it costs us nothing) and presses
**Back up now**; on another machine, welcome → **Restore from Google Drive**.
Spec/plan: `docs/superpowers/{specs,plans}/2026-09-19-google-drive-backup*`.

- **One-way push, explicit restore. No sync, no merge, no scheduler.** A
  reminder banner (`BackupReminderBanner.vue`, default layout) nudges when the
  last backup is older than `reminder_days` (1/7/14/30/off). Restoring on a
  second machine is a deliberate point-in-time copy — newest restore wins.
- **Module map** — `src-tauri/src/drive/`: `plan.rs` (pure: upload diff,
  snapshot naming, retention, attachment GC, `backup_key`), `state.rs`
  (`backup.json`), `snapshot.rs` (`VACUUM INTO`, sealing, zip, safe extract),
  `remote.rs` (`RemoteStore` trait + test-only `MemoryStore`), `backup.rs` /
  `restore.rs` (orchestration, written against the TRAIT so they are tested
  end-to-end with no network), `oauth.rs` (PKCE + loopback listener +
  keychain), `gdrive.rs` (Drive v3 REST — the only real `RemoteStore`),
  `mod.rs` (`DriveState` + the `drive_*` commands).
- **Drive layout mirrors the business folder** so a restore can be done by
  hand: `Sakoram Backups/<Business name>/{snapshots/<stem>.zip + .manifest.json,
  attachments/<type>/<id>/<uuid>.<ext>}`. The snapshot zip holds `business.db`
  (or `business.db.enc` + `business.vault.json`), `business.json`, `logos/*`,
  `stationery/*`, `pdf-header*` and `backup-manifest.json` — **not** attachments, which upload
  once each and are reused by later backups (diffed on size + Drive's native
  `md5Checksum`).
- **Lookup is by `appProperties`, never by name or folder walk**: `skKind`
  (`root` / `business` / `dir` / `file`), `skKey`, `skPath`. One paginated
  query lists a whole business. Drive caps each property at **124 UTF-8 bytes
  key+value** — `plan::fits_app_property` guards uploads, and device names are
  ASCII-sanitised to 20 chars for the same reason.
- **Upload order: attachments → sidecar manifest → zip LAST.** The zip is the
  commit marker; an interrupted run leaves no zip, is not a backup, and the
  retry re-uploads nothing. Retention keeps the 10 newest complete snapshots;
  everything removed goes to Drive **trash** (30-day recovery), never a
  permanent delete. Attachment GC is switched OFF entirely if any retained
  manifest is unreadable — never delete on incomplete knowledge.
- **Restore**: `fetch_snapshot` → `check_schema` (a backup from a NEWER app is
  refused before anything is written; older migrates forward) →
  `create_business_folder` → `materialise` (zip-slip-safe extract, then every
  attachment MD5-verified with one retry; failures are reported by path, never
  silent, never fatal) → `open_tenant`, which upserts the registry by marker id
  and leaves any existing folder untouched. `relocate_stored_paths` heals the
  absolute attachment/logo paths on the next `ensure_tenant_db`.
- **The card lives on its own page, `/settings/backup`** (Settings group, since
  v0.163.0 — it used to be the last card on Businesses, where nobody found it).
- **The card acts on the OPEN business only** (`DriveBackupCard.vue`): it needs
  the live db and, if encrypted, the session key — other businesses aren't
  listed. Below it sits that business's backups AS THEY EXIST ON DRIVE
  (`drive_list_backups`, which derives the key from the tenant's marker — the
  frontend never sees a `backup_key`), so backups made on another machine show
  up too, and "Backed up N days ago" prefers Drive's newest over this
  machine's `last_backups`. The list error is INLINE, not a toast: it loads on
  every visit and being offline is an ordinary state here.
- **Deleting a backup** (`drive_delete_backup` → `backup::delete_snapshot`)
  trashes the zip FIRST (commit marker), then the sidecar, then re-runs `prune`
  so attachments only that snapshot referenced go too. **The newest backup is
  refused** in Rust as well as hidden in the UI — it is the one a restore uses.
- **Account label**: `GDrive::account()` reads `about.user` —
  `displayName` / `emailAddress` / `photoLink`, ALL optional. Google withholds
  `emailAddress` from a `drive.file`-only app for many accounts; the first
  parser required it, the lookup failed, and `.ok()` hid why (the card just
  said "your Google account"). Failures are `eprintln!`'d now, and the card
  calls `drive_refresh_account` when connected with nothing to show. The photo
  is fetched ONCE by Rust (no bearer token — the link is public) and cached as
  a `data:` URL, so the webview makes no network request and it renders
  offline. The email itself comes from the userinfo endpoint via the
  **`userinfo.email` scope** (added on request; NOT `profile` — name + photo
  already come from Drive), with Drive's copy as the fallback for a grant that
  predates it. `userinfo_email` swallows every failure ON PURPOSE: a 401 there
  means "no email scope", and letting it reach `note_error` would drop a good
  token as if it were revoked.
- **Two scopes ⇒ Google lists Drive as a checkbox that starts UNTICKED** (the
  email scope is a sign-in scope and is granted automatically), so a user who
  just presses Continue grants the email and NOTHING else. This bit the owner
  on the first reconnect. It is the standing cost of showing the email —
  dropping `EMAIL_SCOPE` restores a one-click Allow. While it stays,
  `DriveConnectButton` says "tick the Google Drive box" during the wait and its
  error toast carries a Try again action. `drive_connect_finish` checks the GRANTED
  `scope` in the token response (`oauth::grants_drive`, exact-match, not
  substring), revokes and refuses when `drive.file` is missing — otherwise the
  app would say "connected" and then 403 on every backup.
- **Titlebar quick-backup button** (v0.162.0): a cloud-upload icon left of the
  theme toggle, rendered only while a backup is possible (configured +
  connected + business open + unlocked — `useDriveBackupAction().available`),
  with a warning dot when the backup is due by the reminder interval and a
  spinner while `drive.busy`. Same `backupNow` + toasts as the banner and the
  card. Off in the help window (`show-backup-button="false"`).
- **Per-machine state** is `%APPDATA%/com.sakoram.billing/backup.json`
  (`reminder_days`, `account_email` / `account_name` / `account_photo`,
  `last_backups`). No tenant-DB column, no
  migration, no `SCHEMA_VERSION` bump.

**Landmines:**
- **Never on the window-close path.** `lock-on-close.client.ts` races the vault
  seal against a 5 s timeout; a network call there hangs quit. Backups snapshot
  a LIVE db via `VACUUM INTO` on their own connection instead.
- **The refresh token is keychain-only** (`keyring`, service
  `com.sakoram.billing.gdrive`). Not `tenants.json`, not `backup.json`, and
  never a business folder — those are portable and would carry the login along.
- **`backup_key = md5(tenant_id + "\n" + marker.created_at)` identifies a
  business on Drive, NOT the tenant id.** Ids are slugs of the business name;
  two businesses called the same thing share one.
- **Cloud backups carry the raw SQLite file, NOT the `data_io` JSON export.**
  `import_tenant_data` refuses a bundle whose `schema_version` differs from the
  running build — fatal for a recovery months later. `open_tenant` migrates.
- **Google credentials are `option_env!`** (`SAKORAM_GOOGLE_CLIENT_ID` /
  `_SECRET`). `build.rs` resolves each key as: a real non-empty env var (CI
  secrets on both release workflows) → the gitignored repo-root **`.env`**
  (local dev; `.env.example` lists the keys) → nothing. It forwards ONLY those
  two keys via `cargo:rustc-env` and carries `rerun-if-env-changed` +
  `rerun-if-changed=.env`, so editing `.env` rebuilds on the next run and a bare
  `cargo test` sees the same values as `bun run tauri:dev` (relying on bun
  auto-loading `.env` would not). Absent/empty ⇒ `drive_status.configured =
  false` ⇒ the card, banner and welcome button all hide. Check what a build
  resolved with `cargo test --lib client_creds_are_all_or_nothing -- --nocapture`
  — don't grep the test binary, the linker dead-strips unused consts there. The
  Google OAuth consent screen must be **published to Production** —
  Testing-mode refresh tokens die after 7 days.
- **No `std::sync::MutexGuard` across an `.await`** in `gdrive.rs` / `mod.rs`
  (the command futures must be `Send`): id-cache access goes through
  `cached`/`remember`, and `drive_connect_finish` `take()`s the `PendingAuth`
  before awaiting.
- **The sign-in wait must always be escapable.** Consent happens in the system
  browser where we can't see it — the tab gets closed, or Google shows an error
  page that never redirects — and `drive_connect_finish` would then sit out the
  5-minute timeout with Connect stuck loading (shipped once). `oauth::begin`
  returns an `AuthCanceller` that injects a cancel down the SAME oneshot the
  redirect uses (no `select!` — tokio `macros` is off); `drive_connect_cancel`
  fires it, and a second `drive_connect_begin` fires the previous one first. In
  the store `connect()` attempts are numbered so a superseded attempt rejecting
  late can't switch off the live attempt's spinner. UI lives in ONE place,
  `DriveConnectButton.vue` (card + restore modal) — never a bare `:loading`.
- **Encrypted businesses**: the snapshot is sealed with the session DEK
  (`prepare_db` → `vault::encrypt_file` → `secure_remove` of the plaintext
  temp), so "Back up now" is disabled while locked. **Attachments are plaintext
  on Drive**, exactly as they are on disk — the vault only ever covered the db.
- **Error strings are an API.** `RemoteError`'s `Display` begins with a stable
  code (`DRIVE_OFFLINE` / `DRIVE_RECONNECT` / `DRIVE_QUOTA` / `DRIVE_NOT_FOUND` /
  `DRIVE_ERROR`, plus `DRIVE_CANCELLED` from `backup.rs`) that
  `app/lib/drive-errors.ts` maps to copy. `DRIVE_RECONNECT` also makes the
  command layer drop the dead keychain token. Keep both sides in sync.
