# Tenancy & per-business encryption

> Moved out of the root `CLAUDE.md` (multi-tenancy + encryption sections). Section names it mentions —
> "Golden rules", "Connection pool caveat", "Known landmines" — are in the root file.

## Multi-tenancy model

Each business is a **separate SQLite file**. The Rust side runs
migrations per DB via sqlx directly (we deliberately do NOT use
`tauri-plugin-sql`'s `add_migrations` because it can't register URLs
added at runtime).

### Portable business folders (since migration 0037 / v0.129)

Each business is a **portable folder the user chooses the location of** —
a "document" they own, can move to an external drive, and Open / Close /
Forget like a file. Only two app-level files stay in `%APPDATA%`:

```
%APPDATA%\com.sakoram.billing\
  ├─ tenants.json     ← registry: { active_tenant_id, tenants: [{ id, name, path, logo_file, encrypted }] }
  └─ backup.json      ← per-machine Google Drive backup state (see src-tauri/src/drive/CLAUDE.md; NEVER travels with a folder)
```

A **business folder** (anywhere the user picks) holds everything for that
business, with **fixed filenames** (the folder is the container — the id
is no longer encoded in filenames):

```
<Safe Business Name>/
  ├─ business.json                       ← self-describing marker { id, name, schema_version, created_at, encrypted }
  ├─ business.db                         ← the SQLite file (fixed name)
  ├─ attachments/<document_type>/<document_id>/…
  ├─ logos/logo.<ext>                    ← square identity logo (sidebar, tenant switcher, hero); the CROPPED derivative
  ├─ logos/logo-original.<ext>           ← untouched upload, source for Re-crop (local-only, not in backups)
  ├─ stationery/item-<id>.<ext>          ← one file per page-design image item (svg | pdf | png | jpg); the id is the item's (ITEM_ID_PATTERN, checked in TS + Rust), the DB stores only the ext in pdf_design. Replacing / cropping makes a NEW id + file; Save / Discard delete the unused ones. Travels in both backups
  │                                         (pre-0057 `pdf-header.*` and `stationery/background|header|footer.*` may still sit here, unread)
  └─ business.db.enc + business.vault.json   ← only when encrypted (decrypt-on-unlock working file is business.db)
```

- **`tenants.json` gained an absolute `path` per tenant** — the registry
  is a recent-list index; the folder (via its `business.json` marker) is
  the source of truth. `tenant.id` is still the stable identity (registry,
  vault session keys, business_name in the DB) but is **no longer** a
  filename stem — filenames inside a folder are fixed.
- **Folder name is cosmetic**, derived from the business name via
  `app/lib/safe-folder-name.ts` (illegal-char strip, Windows reserved-name
  guard, length cap; Rust de-dupes with ` (2)`…). Renaming a business
  updates `name` in the marker + registry only — the folder is **not**
  moved/renamed (matches the old "rename changes name only" invariant).
- **Logo (`logos/logo.<ext>`) is mirrored into `tenants.json` as
  `logo_file`** because the welcome/sidebar UI reads it directly without
  going through the DB. (The separate wide PDF-header logo is gone since
  migration 0057; page-design images live in `stationery/`.) The frontend
  writers (`settings/company.vue`, `onboarding.vue`, the page designer)
  resolve their target from `tenants.activeFolder` (the active tenant's
  `path`), not from `appDataDir()`.
- **Clean cutover, no migration.** The old
  `%APPDATA%/{businesses,logos,pdf-headers,attachments}` layout is
  **retired** (pre-1.0, disposable data). Businesses created on an old
  build won't appear — their registry entries lack a `path`. `migrate_legacy_db`
  was dropped.

### Tenant lifecycle

- **App startup** — `app/middleware/tenant.global.ts` redirects every
  navigation to `/welcome` unless an active tenant is set.
- **New** — enter a name → **pick a parent folder** (folder dialog) →
  `tenants.create(name, parentDir)` invokes `create_tenant({ name, parentDir,
  folderName: safeFolderName(name) })`; Rust creates `<parentDir>/<folderName>`,
  migrates + seeds `business.db`, writes the marker, registers it. Then
  the welcome page activates + hard-reloads into onboarding. The demo
  business skips the dialog and defaults its parent to `appDataDir()`
  (one-click; the throwaway lands in `%APPDATA%`).
- **Open** — folder dialog → `tenants.open(path)` → `open_tenant({ path })`
  validates the marker + `business.db`, runs pending migrations, upserts
  the registry entry keyed on the marker `id` → activate + hard-reload.
- **Close** — `tenants.close()` → `resetDbCache()`, seals an encrypted
  active tenant, `clear_active_tenant()`, nulls active state → `/welcome`.
- **Delete vs Forget** — `tenants.remove(id)` (`delete_tenant`) removes the
  whole folder from disk; `tenants.forget(id)` (`forget_tenant`) drops the
  registry entry only, leaving the files untouched (re-Openable later).
- **Missing folder** — welcome + Businesses check each registry `path` with
  `exists()` on load; a missing folder shows a "Not found" badge + a Forget
  action (full Locate/relocate is a P2 follow-up).
- **Switching** — `tenants.activate(id)` then **`window.location.assign("/")`** to hard-reload. This wipes every Pinia store's in-memory state cleanly. Don't try to manually `$reset()` everything — it's bug-prone.

### Bundle identifier

`com.sakoram.billing` is the Tauri bundle identifier. **Do not change
it** — it still determines `app_data_dir` (home of `tenants.json` +
`backup.json`). Renaming would orphan the registry and the backup state.

---

## Per-business encryption (optional, opt-in)

Off by default; unencrypted businesses are unaffected.

- **Crypto core** — `src-tauri/src/vault.rs`: envelope encryption (random DEK
  encrypts the DB via XChaCha20-Poly1305 STREAM; DEK wrapped by an Argon2id
  password key AND a one-time recovery key). Tenant id bound as AAD; keys
  `Zeroizing`. Also `encrypt_bytes`/`decrypt_bytes` for encrypted export bundles.
- **Orchestration** — `src-tauri/src/vault_fs.rs`: on-disk vault
  (`{id}.db.enc` blob + `{id}.vault.json`), in-memory session DEK state
  (`VaultSessions`), and commands `enable_tenant_encryption` / `unlock_tenant`
  / `lock_tenant` / `disable_tenant_encryption` / `change_tenant_password` /
  `tenant_lock_state`.
- **Model: decrypt-on-unlock** — `tauri-plugin-sql` can't be keyed (no
  SQLCipher). Unlock decrypts the blob to the working `{id}.db`; lock /
  window-close / tenant-switch reseals + wipes the plaintext. Working file is
  plaintext while unlocked (accepted trade-off).
- **Registry/UI:** `tenants.json` per-tenant gains `encrypted: bool` (serde
  default false). `/unlock` page, guard in `tenant.global.ts`, Security
  settings page (`/settings/security#encryption`), titlebar quick-lock.
- **Backups** (`data_io.rs`): export optionally passphrase-seals the payload
  (`payload.enc`) + bundles attachments, the logo and `stationery/*` (page-design images); import rewrites
  paths and rolls back a failed "new" import.

**Landmines:**
- **`resetDbCache()` (closes the sql pool) before any op that re-encrypts or
  renames `.db`** (`lock_tenant`, enable) — Windows can't delete/rename an open
  file. `activate()` + the lock-on-close plugin already do this.
- **Never `ensure_tenant_db` for an encrypted-and-locked tenant** — it runs
  migrations on a missing file and creates an EMPTY plaintext DB (the empty-DB
  hazard). The tenants store gates `refresh()`/`activate()` on
  `tenant_lock_state` (returns `unlocked` only when the session holds the key
  AND `{id}.db` exists).
- **Enable keeps the working `.db`** (sealed on the next lock) — don't remove
  the plaintext on enable.
- **Titlebar lock / lock-on-close gate to the `main` window only** — the help
  window must never drive the vault lifecycle.
- **The `encrypted` flag lives in THREE places that must agree**: the registry
  (`tenants.json`), the folder marker (`business.json`), and the ground truth —
  whether `business.db.enc` exists. `set_tenant_encrypted` writes registry +
  marker; `open_tenant` and `list_tenants` infer from the blob and self-heal a
  stale `false`. Until v0.159.2 the marker was only ever written `false`, so
  Forget → Open (or moving the folder to another machine) registered an
  encrypted business as plain and walked straight into the empty-DB hazard.
  `ensure_tenant_db` now also refuses outright when it finds a blob with no
  working db (`guard_locked_vault`) — the backstop for a wrong flag.
- **`secure_remove` renames BEFORE it zero-fills.** On Windows a file the sqlx
  pool still holds open can be written but not renamed/deleted (SQLite opens
  without `FILE_SHARE_DELETE`). The old order (zero, then delete) left a
  same-length file of NULs behind when the delete failed, and `unlock_at`
  treated that leftover as "newest truth" over the good blob. Now a failed
  rename aborts with the plaintext untouched, and `unlock_at` only trusts a
  leftover that starts with the SQLite magic header (`looks_like_sqlite`).
  Test fixtures for a "leftover db" must therefore be SQLite-shaped
  (`sqlite_like()` in the vault_fs tests), and a Windows test that simulates
  the held-open file must pass `share_mode(READ | WRITE)` — Rust's default
  `File::open` grants delete-sharing and won't reproduce it.
- **Three columns store ABSOLUTE paths** — `document_attachments.file_path`,
  `company_settings.pdf_header_logo_path` and `logo_path` — in a folder that is
  supposed to be portable. `relocate_stored_paths` (tenants.rs) re-points them
  at the current folder on every `ensure_tenant_db`, only where the file
  actually exists at the derived location. It runs there, not in
  `open_tenant`, because an encrypted business has no db at Open time. If you
  add another path column, add it to that function — nothing else will.
  Page-design images deliberately have NO path (`stationery/item-<id>.<ext>`,
  only the extension in `pdf_design`), so they need none.
- **Any file op on a business folder goes through a Rust command, never the fs
  plugin.** The plugin's scopes are `$APPDATA` / `$APPLOCALDATA` / `$HOME`;
  business folders live on any drive. `remove()` on a `D:\` path fails, and the
  failure was being swallowed, orphaning attachment files. See
  `remove_document_attachment` / `clear_document_attachments`.
- **`create_business_folder` sanitises the name itself** (`safe_folder_name`,
  a rule-for-rule mirror of `app/lib/safe-folder-name.ts`). Import-as-new
  passes the raw name from a backup manifest: unsanitised, `A/B` nested a
  directory, `CON` failed with a raw OS error, and `..\..\x` escaped the
  parent the user chose. Keep the two implementations in sync.
- **Tray Quit closes the main window; it does not `app.exit()`.** That routes
  it through the JS lock-on-close plugin, which closes the pool first. The
  app exits when the `main` window is destroyed (`on_window_event` in
  `lib.rs`), even if the help window is open.
