# Design rationale

> Moved out of the root `CLAUDE.md` (key architectural decisions). Section names it mentions —
> "Golden rules", "Connection pool caveat", "Known landmines" — are in the root file.

## Key architectural decisions and why

### Why DB-per-business (not `business_id` columns)

Single-user app. Switching is a deliberate context change. DB-per-file:
- Zero changes to existing query code (no `WHERE business_id = ?` everywhere).
- Document number sequences naturally isolated.
- Backups are file-level (export = copy the SQLite + assets to a zip).
- Migrations apply per-DB cleanly.

### Why hard-reload on tenant switch

`window.location.assign("/")` wipes every Pinia store's in-memory state.
Manually `$reset`-ing each store is bug-prone (forget one, and stale
data leaks across tenants). The reload takes ~200ms in a webview —
imperceptible.

### Why we run our own migrations (not plugin-sql's)

`tauri-plugin-sql`'s `add_migrations(url, ...)` registers migrations at
build time keyed by URL. New tenants created at runtime get URLs the
plugin doesn't know about. We use sqlx directly in
`tenants::run_migrations()`, matching plugin-sql's `_sqlx_migrations`
table format so legacy DBs still work.

### Why the `--font-sans` CSS variable trick

NuxtUI / Tailwind v4 preflight sets `body { font-family: var(--font-sans) }`.
Setting `font-family` on `<html>` doesn't reach `<body>` (specificity).
Overriding `--font-sans` at `:root` cascades through the variable into
every element — including teleported overlays (popovers, modals,
calendar). See `app/layouts/default.vue`.

### Why root-`font-size` for UI zoom (not CSS `zoom` or `transform: scale`)

User-facing zoom levels (`ZOOM_LEVELS`, 80 to 150 %) are applied via
`document.documentElement.style.fontSize = '<level%>'`. Tailwind v4 +
NuxtUI 4 are almost entirely rem-based, so the whole interface scales
proportionally — fonts, paddings, icons, gaps, modals, teleported
overlays — in one shot. Avoids CSS `zoom` (subpixel artifacts, Firefox
quirks) and `transform: scale` (scrollbar / layout breakage).

The custom titlebar pins its sizing to **px arbitrary values**
(`h-[36px]`, `w-[44px]`, `text-[12px]`, `size-[16px]`) so it sits out
of the rem cascade and stays at its reference size regardless of zoom.
PDFs are unaffected — Typst is fixed-layout.

The plugin lives at `app/plugins/apply-zoom.client.ts` (not in a layout)
so it covers welcome and survives layout transitions.

### Why a custom titlebar

`tauri.conf.json` sets `decorations: false` on the main window
(Windows-shaped). The native chrome is replaced by
`app/components/TitleBar.vue`, which:

- Has `data-tauri-drag-region` on the bar so the OS handles dragging
  and double-click-to-maximize.
- Hosts the sidebar collapse toggle and **global back button** (left,
  back arrow uses Vue Router's `window.history.state.position`
  counter to disable cleanly at the landing entry), Sakoram mark +
  window title (centre), and minimize / restore-maximize / close
  buttons (right, **Windows only**).
- Uses `useWindowState` (subscribes to `onResized`) for the reactive
  `isMaximized` flag so the maximize icon flips to "restore" while
  maximized.
- Pixel-pinned sizing so zoom doesn't scale it (see above).

**Per-platform adaptation:** `useUserPlatform` (wraps
`@tauri-apps/plugin-os`) reports the host; the titlebar branches on
`isMac`:

- **Windows** (default): 36px tall, custom min/max/close cluster on
  the right.
- **macOS**: 28px tall (system small-toolbar convention), 78px left
  reservation strip for the OS-drawn traffic lights, no right-side
  cluster — the OS owns close/min/max. Tighter 36px button cells on
  the left so the sidebar toggle + back button fit the shorter bar.

The macOS look-and-feel is wired via `src-tauri/tauri.macos.conf.json`
— a platform overlay that flips `decorations: true` + sets
`titleBarStyle: "Overlay"`, which makes the system titlebar
transparent while keeping the traffic lights visible. Tauri
deep-merges that file onto `tauri.conf.json` for macOS builds.

Capabilities the titlebar needs: `core:window:allow-start-dragging`,
`allow-minimize`, `allow-toggle-maximize`, `allow-is-maximized`,
`allow-close` — all listed in `capabilities/main.json`.

### Why disable the webview's default context menu

A right-click anywhere outside an `<input>` / `<textarea>` /
`[contenteditable]` would show the browser's "Reload / Inspect"
context menu — instantly outs the app as a webview. The
`disable-context-menu.client.ts` plugin captures `contextmenu` at the
document level and `preventDefault`s on chrome. Inputs are skipped so
the user keeps cut / copy / paste / spellcheck. **Shift + right-click**
bypasses the suppression so 'Inspect element' is still reachable
during development without flipping a build flag.

Custom per-element context menus (e.g. row right-click) just register
their own `contextmenu` handler — it runs first via bubbling, opens
the custom menu, calls `preventDefault`. The document-level handler is
a harmless no-op afterwards.

### Why `dragDropEnabled: false` on the window

Tauri 2 windows default to `dragDropEnabled: true`, which makes the
native layer intercept OS file drops — the webview never sees an HTML5
`drop` event, so the logo upload drop zones (PDF header, company
identity logo) silently don't work. We don't use Tauri's native
drag-drop API anywhere, so the window sets `dragDropEnabled: false`
and the webview handles drops natively.

The trade-off: a webview navigates to any file dropped on the page,
so a stray miss would replace the whole UI. The
`disable-file-drop-nav.client.ts` plugin `preventDefault`s document
`dragover` / `drop` so a miss does nothing. Real drop zones register
their own `drop` handler — it runs first in the bubble chain and reads
the file; the document-level guard is a no-op afterwards.

### Why row context menus use `UContextMenu` with as-child trigger

Reka UI's `<ContextMenuTrigger as-child>` (which `UContextMenu` uses
when its default slot is populated) means the trigger element passes
through — no wrapper `<div>` between `<tbody>` and `<tr>`. Valid HTML,
no layout breakage. Wrapping each row that way gives right-click → the
same `itemsFor(row)` callback the overflow ⋯ button consumes — so any
new action lands in both menus automatically. The pattern is on the
quotes, invoices, payslips, employees, clients, and bill-categories
list pages — see `app/pages/payslips/index.vue` for a reference.

### Why no text selection on chrome

Sidebar labels, button text, the titlebar title — none of those should
be drag-selectable. `app/assets/css/main.css` applies `user-select: none`
to `button`, `a`, `[role="button"]`, `[role="tab"]`, `[role="menuitem"]`,
and anything inside an element marked `.app-chrome` (e.g. the floating
sidebar).

Beyond chrome, most **list, dashboard, and settings pages opt their
whole root out of selection** with a `select-none` class — they're
surfaces for navigating and configuring, not for copying text out of.
To keep form editing usable, `main.css` has a companion rule that
forces `input` / `textarea` / `[contenteditable]` back to
`user-select: text`, so drag-select and double-click-a-word still work
inside a `select-none` page. A leading template comment must stay
*inside* the root `<div>` — see the single-root-node landmine.

### Why the PDF preview uses a blob URL (not asset://)

We render once to `app_local_data_dir/pdf-previews/{slug}.pdf`. **The
iframe doesn't bind directly to the asset URL** — Tauri's
`convertFileSrc()` returns an `asset://` URL that's *cross-origin* to
the renderer (different origin in dev and in prod), and the modal's
**Print** button needs `iframe.contentWindow.print()` to work, which
same-origin policy blocks across origins.

Workaround: the modal reads the temp file's bytes via
`@tauri-apps/plugin-fs` `readFile`, wraps them in a `Blob` with
`type: "application/pdf"`, and creates a `URL.createObjectURL()` blob
URL. Blob URLs inherit the renderer's origin → `contentWindow.print()`
reaches into the iframe and pops the OS print dialog. The blob is
revoked on close / unmount / re-render to release memory.

The modal also drops PDFium's built-in toolbar via the
`#toolbar=0&navpanes=0` fragment, and the UModal's own title bar is
hidden via `ui.header: 'sr-only'` — the result is a chromeless
preview that fills the modal. Footer keeps **Cancel · Print · Save
as…** explicit. Save-as copies the temp via the Rust `copy_file`
command — zero re-render on save.

Detail/list pages thread `:temp-path="pdf.state.tempPath"` into
`<PdfPreviewModal>` (alongside the legacy `assetUrl` prop, kept for
back-compat / debugging but no longer consumed by the iframe).
`fs:allow-read-file` already permits `$APPLOCALDATA/**` so no
capability change is needed.

### Why `DateField.vue` exists

`UInputDate` + `UCalendar` v-model on `CalendarDate` from
`@internationalized/date`. The whole codebase stores dates as ISO
strings (DB, store types, PDF payloads). `DateField` wraps both
components, converts ISO ↔ `CalendarDate` in one place, and exposes
optional `min-value` / `max-value` (also ISO strings) for the
constrained date pickers on payslip period / pay date and salary-payment
voucher dates.

### Why `tenants.json` instead of a tenants DB

The registry is small (~10 entries max in practice). JSON avoids:
- a separate migration system for the registry itself
- a chicken-and-egg "which DB do we open to read the tenants?" problem

### Why bundle the Typst binary instead of generating PDFs in JS

Deterministic typography across machines, far higher quality than
`window.print()`, font-path control, native PDF output. ~48 MB sidecar
is acceptable for a desktop app.

### Why bundle fonts (and which ones)

The app must work offline and look the same on every machine. Naming
a font in CSS that isn't installed locally silently falls back to
system-ui — defeats the point of having a chosen font. Same hazard
for Typst's font-path lookup.

Ten families ship in two places. Each family is **multiple static-weight
TTFs** (Regular + Bold, plus Medium for the sans-serif body fonts) rather
than a single variable file: Typst 0.14 only renders the default weight
from a variable TTF unless it has STAT-named instances at every weight
(which most Google Fonts variable files don't), so a "bold" request on
a variable-only bundled font would silently fall back. Statics fix that
— Typst indexes each `<Family>-<Style>.ttf` as a separate face of the
shared family name and selects the right one for each weight request.

| Family | Weights bundled | License |
|---|---|---|
| Akt | Regular / Medium / Bold | OFL. **Default** for both UI and PDF (since migration 0024). Geometric sans from Google Fonts. |
| Inter | Regular / Medium / Bold | OFL. Previous default, kept as the universal fallback in font cascades. |
| Inter Tight | Regular / Medium / Bold | OFL. Tighter sibling — useful for invoice headers. |
| Stack Sans Text | Regular / Bold | OFL. Extra bundled choice. |
| Miriam Libre | Regular / Bold | OFL. |
| Amarna | Regular / Bold | OFL. Decorative-leaning sans. |
| Geomini | Regular / Medium / Bold | OFL. Geometric sans (fontbob, added to Google Fonts 2026-05). **Its variable default is ExtraLight (wght 200), not 400** — the JOBS entry pins each weight explicitly, so don't "simplify" it to rely on axis defaults. |

**Licensing.** Every bundled family is **SIL OFL 1.1**, which requires the
copyright notice and licence to accompany the fonts in *all* copies —
redistribution triggers it, not sale, so shipping them in a free app does
not exempt us. Two artefacts satisfy that and must stay in sync with the
font set:

- `src-tauri/fonts/OFL.txt` — all ten copyright blocks + the full licence
  body. Bundled automatically by the `fonts/*` resources glob.
- `app/lib/font-licences.ts` — the same attribution, structured, rendered
  under **About → Fonts & licences**. Values are transcribed from each
  TTF's own name table (IDs 0 / 9 / 11), which is authoritative for the
  exact cut we ship.

`font-licences.test.ts` fails if `FONT_LICENCES` and `BUNDLED_FONTS` drift
in either direction — bundling a font without attribution is a compliance
failure *and* a silent one, so it has to break the build.

The statics are generated from upstream variable files via
`scripts/instance-fonts.py` (run with `uv run scripts/instance-fonts.py`
— the script's PEP 723 header resolves fontTools into an ephemeral env,
no global install required). Add a new family by dropping the variable
TTF into `src-tauri/fonts/`, appending a `JOBS` entry, and re-running. The
script pins **every** axis to its default (not just `wght`), so multi-axis
variable fonts (e.g. Martian Mono's `wdth`) instance to true statics — a
partially-pinned font keeps an `fvar` and Typst then renders bold at the
regular weight. Verify a new font's bold with
`typst fonts --font-path src-tauri/fonts --variants` (both 400 + 700 indexed,
no `fvar`). Some Google Fonts ship static per-weight files already (Iosevka
Charon Mono), others variable (Martian Mono, Google Sans Code) — check
`gh api repos/google/fonts/contents/ofl/<family>`. Bundled **monospaced**
families (Iosevka Charon Mono, Martian Mono, Google Sans Code) are offered for
figure-aligned numbers; the UI/PDF font pickers split bundled fonts into a
"Monospaced" sub-section and render each chip in its own face.

`app/assets/fonts/*.ttf` — referenced from `app/assets/css/main.css`
via `@font-face` (one declaration per weight, `format("truetype")`),
hashed and emitted by Vite into `_nuxt/`. `src-tauri/fonts/*.ttf` —
picked up by Typst via `--font-path` (set in `pdf.rs`), bundled into
the installer via `tauri.conf.json`'s `bundle.resources` glob
(`fonts/*` — adding a font to the directory auto-bundles it).

UI font and PDF font are independent (`company_settings.ui_font` and
`company_settings.pdf_font`). The Typst template reads
`data.font_family` from the per-render JSON payload, then falls back
through the bundled families for any missing glyph.

### Why icons are bundled (not fetched at runtime)

NuxtUI / `@nuxt/icon` defaults to fetching SVGs from the Iconify API.
We're a desktop app expected to work offline — that fails. Fix:
`@iconify-json/lucide` as a dev dep + `icon.clientBundle.scan: true`
in `nuxt.config.ts`. Vite scans templates and inlines only the icons
actually used (~70 icons). Zero runtime network dependency.

### Why help topics are Vue components, not Markdown

The in-app help library (`app/help/`) renders contextual bookkeeping
explainers — what a credit note is, when to use it, how it maps to
Sakoram's UI. Three serious options were on the table:

| Approach | Pros | Cons |
|---|---|---|
| `@nuxt/content` Markdown | conventional, easy editing | adds a heavy module + MDC parser; another build step |
| Plain Markdown + `markdown-it` | lighter dep, simple | still need a parser at runtime; HTML extension points awkward |
| **Vue components (chosen)** | native, no parser, full styling control, embed `<NuxtLink>` to app pages, reuse Tailwind tokens | less convenient for non-coder editors |

The clinching trade-off was **deep linking into the app**. A help
topic about credit notes naturally wants to say "go to
`/credit-notes` and click New credit note" with that path being a
live `<NuxtLink>`. Same for "see the VAT report" or "open your
business defaults at `/settings/company`." With Markdown those have
to round-trip through a custom MDC component or `[link](path)`
post-processing; with a `.vue` topic they're plain JSX-ish template
syntax with full IDE support.

Topics live under `app/help/topics/` with one `.vue` per topic.
`app/help/index.ts` is the registry — adding a topic is "drop the
component, append one row to `HELP_TOPICS`." Each component uses
two shared primitives:

  - **`HelpSection`** — titled section with optional icon
  - **`HelpCallout`** — coloured callout boxes for tips / warnings /
    info / SL-tax notes (`variant="tip|info|warning|tax"`)

Topics are surfaced through two parallel UI surfaces, both backed by
the same `HelpTopicView` renderer:

  - **`HelpButton`** + **`HelpModal`** — drops a `?` icon on any
    page header that opens an in-context modal for quick reference.
    The modal's footer has an **"Open in docs window"** button that
    escalates to the dedicated WebviewWindow.
  - **The docs window** — `/help` and `/help/[slug]` routes always
    use the `help-window` layout (no main-app chrome, custom
    `HelpSidebar` for topic navigation, sticky `HelpTopicNav` TOC).
    These routes are not navigated to from inside the main app —
    they live exclusively inside the spawned WebviewWindow.

**The docs window architecture:**

  - `useHelpWindow` composable owns the spawn. Uses a single
    stable label `help-main` so only one help window can be open
    at a time — clicking "Help" again focuses the existing window
    rather than piling up duplicates. When the spawner asks to
    navigate to a specific slug, it emits a `help:navigate` Tauri
    event; the `help-window` layout has a listener that calls
    `router.push` on the existing window.
  - **Capability config** (`src-tauri/capabilities/main.json`): the
    main window has `core:webview:allow-create-webview-window` so it
    can spawn. The windows array includes `help-main` (and the
    wildcard `help-*` is kept too, harmlessly, in case we ever
    re-enable multi-window).
  - **Sidebar Help** is a button in the sidebar footer that calls
    `openHelpWindow()` directly — there's no in-app navigation to
    `/help`. Ctrl+K has an "Open help" action too.
  - Dev fallback: outside the Tauri runtime (`bun run dev` without
    the shell), `openHelpWindow` falls back to `router.push("/help")`
    so dev iteration still works without spawning real windows.

Trade-off acknowledged: external links inside topic prose (e.g.
"go to /invoices" inside the credit-notes topic) navigate the docs
window away from `/help/*` to whatever URL they point at — the
docs window then renders that page with the help-window layout,
which looks empty (no sidebar, no app chrome). Inter-window
communication for "main window navigates, docs window stays" is a
future improvement; v1 users either avoid those links or close
the window and re-open from Help.

### Global UI tokens via `app/app.config.ts`

NuxtUI 4 takes a `ui.<component>.slots` config that applies classes
to every instance of a component app-wide. We use it for the
typographic and visual rhythm that would otherwise be sprinkled
across every page:

- `ui.button` — **sentence case** at each size's own text size (md
  14px, sm / xs 12px). Buttons, badges, chips, table headers and
  section labels were all-caps until v0.174; mixed case reads faster,
  and capitals at 8–11px were the hardest text in the app. Don't bring
  `uppercase` back, except on the sidebar's section headings (SALES,
  PURCHASES, …), which the user asked for in v0.178: a word or two
  each, 10px because capitals read larger, and they set the cards apart.
  Also keep text at 12px or above (chart axis labels are 11px; the page
  designer's rulers are smaller). The solid-variant
  `compoundVariants` raise NuxtUI's hover fill from 75% to 90% so the
  label stays above 4.5:1.
- `ui.card.slots.root: "shadow-md shadow-black/10"` — every UCard
  picks up the same softened drop shadow as the floating sidebar.
  Tailwind-merge overrides UCard's default `shadow-sm`.
- `ui.formField.slots: { root: "w-full", hint: "select-none",
  description: "select-none", help: "select-none" }` — form fields
  always span their container; helper text doesn't drag-select like
  data would.
- `ui.input.slots.root` / `ui.textarea.slots.root` → `w-full`.
- `ui.modal.slots.title` / `ui.modal.slots.description` → `select-none`
  so the modal header / supporting text stops drag-selecting (matches
  the rest of the chrome). Form inputs inside the body still pick up
  `user-select:text` via the global rule in main.css.
- `ui.colors: { primary: "cyan", neutral: "zinc" }` — the source of
  the app's accent. Settings → Appearance overrides it at runtime via
  `applyPrimaryColor()` in `app/lib/color-ramp.ts`, which every accent
  call site routes through (the `default.vue` settings watcher and the
  Appearance live preview). Two paths:
  - **A named preset** sets `appConfig.ui.colors.primary`, which is what
    NuxtUI is built for — it emits a `:root` block mapping
    `--ui-color-primary-{50..950}` onto the Tailwind palette. NuxtUI
    derives `--ui-primary` from shade 500 / 400; `main.css` overrides
    that (see "Colour tokens and contrast" below).
  - **A custom hex** can't use that path: NuxtUI needs all eleven steps,
    not one colour. `buildPrimaryRamp()` synthesises them in OKLCH —
    taking only the input's hue and chroma and forcing Tailwind's
    lightness curve, so a near-white or near-black pick still lands at a
    readable 500 lightness — and writes them as **inline styles on
    `<html>`, with `!important`**. Inline already outranks any selector,
    but a plain declaration still loses to an `!important` in NuxtUI's
    own `:root` block; NuxtUI doesn't use one today, but a future release
    could, which would silently kill every custom colour. Inline +
    important is the top of the author cascade, so it can't.
    `--ui-primary` re-derives automatically, so light and dark both work
    with no extra branch. Switching back to a preset must clear those
    inline properties or they keep winning (`removeProperty` clears them
    regardless of priority).
  - The residual risk is NuxtUI **renaming** these variables: our writes
    would become no-ops nobody reads and the accent would quietly stay on
    the last preset. `!important` can't help, so `assertRampApplied()`
    reads `--ui-primary` back after applying and `console.warn`s when it
    isn't one of the values just written — dev-only (`import.meta.dev`),
    and deliberately does NOT auto-revert, because if it fires we don't
    know what the right colour is.

  `bg-primary` / `text-primary` compile to `--color-primary`, which
  `main.css` points at `--ui-primary` (same for the status colours), so
  NuxtUI components and our own `text-(--ui-…)` classes always match.

`<UApp :toaster="{ position: 'top-center' }">` in `app/app.vue`
pushes every toast to top-centre — keeps them out of the way of the
sticky save bar pinned bottom-right on every detail / settings page.

When a future component-wide rule is needed (e.g. "all USelect get a
border radius nudge"), drop it here rather than chasing per-call
classes. The exception is **`StatusBadge`** — that's a thin wrapper
around UBadge with its own min-w, kept as a
component because the colour-by-status logic doesn't belong in
config.

### Address-book detail pages share one hero pattern

Employees, clients, and vendors all use the same detail-page hero
shape (`app/pages/{employees,clients,vendors}/[id].vue`):

```
[avatar]  Name + status badge                         [View … · Archive · Delete]
          chip · chip · chip · chip                   (or ⋯ dropdown below lg)
```

- **Avatar**: 80px circle, `bg-(--ui-primary)/15`, initials in
  primary colour (`text-2xl font-semibold`). Falls back to
  `i-lucide-user` (employee), `i-lucide-user-round` (client), or
  `i-lucide-store` (vendor) when no initials are available.
- **Right cluster**: `hidden lg:flex` inline buttons at lg+, swaps
  to a `lg:hidden` `⋯` `UDropdownMenu` trigger below. Both paths
  share the same handlers via a `actionMenuItems` computed declared
  at the end of the script so its handler references are in scope.
  Items grouped so the menu draws a separator between View+Archive
  and Delete; Delete row carries
  `class: "text-(--ui-error) hover:bg-(--ui-error)/10 [&>span>span:first-child]:text-(--ui-error)"`
  to tint the icon + text in error tone.
- **Cross-doc shortcuts** — View payslips / View quotes+invoices /
  View bills — set the destination store's `…Filter` field, clear
  the other filters on that store, then `router.push`. Matches the
  same-named row actions on each list page.
- **Hard delete**: each store gained a `remove(id)` method that does
  `DELETE FROM <table> WHERE id = ?`. The FK on related rows is
  RESTRICT / NO ACTION (payslips → employees, quotes+invoices →
  clients, bills → vendors), so SQLite blocks the delete once
  history exists. The page handler catches the constraint error
  with `/foreign key|constraint|RESTRICT/i.test(raw)` and surfaces
  a friendly warning toast nudging the user toward Archive instead
  of dumping the raw SQL error.

Document detail pages (quote / invoice / bill / voucher / payslip)
don't share the avatar but follow the same right-cluster collapse
pattern: inline header buttons from lg+ that swap to a `⋯` dropdown
below. Quote and invoice headers carry an `actionMenuItems` computed
that flattens primary actions + transition actions + a destructive
Delete into the dropdown.

### A document that can't be edited is text, not a disabled form

Issued invoices, quotes, credit notes and payslips, paid bills, and
vouchers outside edit mode used to show their form with every control
greyed out: pale text in empty boxes, plus "Add row" and delete buttons
that did nothing. They now show the values as text.

- Each card has two branches: `<dl v-if="!editable">` of `DocumentField`s,
  then the form in `v-else`. Nothing in the form needs `:disabled`.
- `DocumentLineEditor` and `PayslipLineEditor` switch on their `disabled`
  prop, and `RichTextEditor` drops its frame when not `editable`.
- Empty sections are left out (`isRichTextBlank`), and a Payments card
  with no payments shows only while one can be recorded.
- `DocumentHeader`'s `lock-note` says what is locked. Payslips and credit
  notes keep their notes editable, so theirs says "Only notes can be
  changed".

**Adding a field to one of these pages means adding it to both branches.**

### Why the light theme uses a paper palette (not pure white)

Pure-white surfaces feel clinical for an app you stare at for hours
of bookkeeping. The light-mode override under `html:not(.dark)` in
`main.css` swaps `--ui-bg` and its lifted variants for a warm cream
(`#fbf7ee` page bg, `#f4efe2` cards, `#fffefa` popovers,
`#ede6d5` hover). Borders shift to a matching warm tone so they
don't fight the cream. Dark mode keeps NuxtUI's stock zinc surfaces.

### Colour tokens and contrast

The target is WCAG 2.2 AA: 4.5:1 for text in both themes, for every accent
a business can pick, custom ones included.
`app/lib/theme-contrast.test.ts` reads `main.css` and fails below that.

- **Light theme uses the dark end of each palette** (shade 800; 700 for
  info, between the two for error). NuxtUI's default 500 measured 1.6
  (yellow) to 3.8 (red) on cream, and even 700 fails once the text sits on
  a tint of itself.
- **`--tint-success | warning | info | error`** are the pale fills behind
  status text. Use `bg-(--tint-warning)`, not `bg-(--ui-warning)/15`: a
  tint of the dark shade looks muddy on cream, so these start from the
  bright one.
- **Text on a filled chip is `text-(--ui-bg)`**, never `text-white`: dark
  mode's fills are light.
- **Petrol is the default accent** (stored as `cyan`, Tailwind's scale at
  its dark end). It was red, which also means overdue, expense and delete.
  Migration 0058 moved businesses on red across once and left PDF colours
  alone.

The picker on `/settings/appearance` uses `useColorMode()` from
`@nuxtjs/color-mode` (transitive of `@nuxt/ui`), with three values:
`system` (default — follows the OS), `light`, `dark`. Preference is
per-machine (localStorage), not per-tenant — doesn't ride the export
bundle.

That page is split by where a setting is kept, because it decides how the
setting behaves: theme and zoom belong to the computer and apply at once,
theme color and UI font belong to the business and wait for Save. Zoom is
set with `SteppedSlider`, which applies on release: zoom resizes the page,
so applying during a drag would move the track from under the pointer.

Business details follows the same rule: a card's subtitle (or a row's hint)
says when a change is saved, because the logo, bank accounts and signatures
write at once while typed fields wait for the save bar.
