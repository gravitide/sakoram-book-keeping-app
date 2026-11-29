# PDF rendering — landmines

> Moved out of the root `CLAUDE.md` (PDF / Typst / page design entries of Known landmines). Section names it mentions —
> "Golden rules", "Connection pool caveat", "Known landmines" — are in the root file.

The pipeline overview (payload → `export_*_pdf` → Typst sidecar) is under
"How data flows" in `docs/agents/architecture.md`.

## Page setup: the page design and Document style

- **The page has ONE source: the business's page design.**
  - **Where it lives.** `company_settings.pdf_design` is JSON, parsed by `parsePageDesign` in `app/lib/page-design.ts`. NULL means the business never chose a design, and `effectiveDesign` renders the Classic starter template instead.
  - **What it holds:**
    - the paper;
    - the **safe area**: four margins in mm;
    - the canvas **items**: `image`, `text`, `page_number` and `line`.

    Positions and sizes are mm from the page's top-left. Font sizes and line thickness are pt.
  - **How it reaches Typst.** `buildPageSettings` (page-settings.ts) turns the design into `page = { paper, margins, items }`. Every PDF builder emits it, and every template applies `#set page(..page-setup(data))` from common.typ: the margins are the safe area, and `background: design-items(data)` draws the items.
  - **What that means for templates.** The page is always portrait. There is no template footer, and no page-number logic outside the design's own `page_number` item.
  - **Don't** hand-write `paper:` or margins in a template or a builder. Do add `page-setup` to the SELECTIVE import list of voucher / report / statement / letter.

- **Typst never sees the design JSON. `payloadFor` (page-settings.ts) flattens each item.**
  - It fills text fields (`resolveDesignLines` in page-design-text.ts).
  - It turns Accent into `pdfThemeHex`.
  - It drops anything that prints nothing:
    - empty image slots (`src: null`);
    - guide images;
    - the company-logo spot of a business with no logo;
    - a text box whose fields are all empty;
    - every item under `omitItems` (a letter on pre-printed paper keeps the safe area and prints none of the design).
  - **Two designer-only flags:**
    - `showEmptyFields`: a line whose fields are all empty comes back faded, labelled with the field names;
    - `showGuides`: guide images are drawn.

    ONLY `designerPayload` in designer.vue (its live page view) passes them. Preview as PDF, the template thumbnails and every document must never set them. `verify:pdf`'s `designer-faded-fields` and `designer-guide-scan` are the only cases that do.

- **Image items travel by id and format, never by path.**
  - **Storage.** An item's `src: { kind: "file", ext }` names the file `stationery/item-<id>.<ext>` in the business folder.
  - **Staging.** `stage_page_items` (pdf.rs) copies it, or the company logo for `src: "company_logo"`, into the work dir and adds `file`. A missing file drops that item, not the render.
  - **Ids** are checked against `ITEM_ID_PATTERN` in TS and Rust before any path is built.
  - **File operations** go through `app/lib/business-assets.ts`. `itemAssetKind(id)` gives the kind `stationery-item-<id>`, which mirrors `asset_slot` in tenants.rs.
  - **A replaced or cropped image gets a NEW id and file**, so a saved design's files are never overwritten before Save. `filesToRemove` (design-draft.ts) deletes what Save or Discard leaves unused.
  - **No path is stored**, so a moved folder needs no `relocate_stored_paths` entry; don't add one.
  - **Backups.** Export and Drive both carry `stationery/*`. Files from before migration 0057 (`stationery/background|header|footer.*`, `pdf-header.*`) are left on disk and never read.

- **`design-items` (common.typ) draws items in the page's background layer, out of the flow, so they never move content.**
  - **Pages rule:** `design-item-on-page` mirrors `itemOnPage`.
  - **Images** use `fit: "contain"` inside their box.
  - **Text** is a block of the item's width, in the item's font with the bundled fonts as fallbacks.
  - **Italic is a −12° skew per line** (`design-slant`). No bundled font ships an italic face, and Typst would otherwise draw "italic" upright without a word.
  - **Faded lines** are `transparentize(65%)`.
  - **The page number** prints "Page N of M", "N / M" or "N", and honours `hide_single`.
  - **Lines** are `line(angle:)`.
  - **Markers.** Each drawn item carries `<sakoram-design-item>` metadata, and the page number also `<sakoram-page-number>`. `verify:pdf` queries them to check pages rules and page numbers.

- **Document style (`pdf_layout`) is only the generated title block** (`doc-header`, plus `layout-config` spacing in payslip.typ). The letterhead is the design's items, never the layout.
  - Builders whose template reads `data.layout` (quote / invoice / bill / payslip and the samples) spread `...buildLayoutAndPage(settings, override, layout)`.
  - Don't compute `layout` in a builder.

- **A paper change scales the design** (`scaleDesign`):
  - x scales with the width ratio and y with the height ratio;
  - sizes scale by the smaller ratio, so nothing stretches;
  - **a page-covering image stays page-covering** (it becomes x = y = 0 at the new sheet's w × h).

  The stored design keeps its own `paper`. `effectiveDesign` scales it to `pdf_paper_size` at render, and `withMargins` edits the safe area on another sheet without rescaling items. The designer's paper switch applies `scaleDesign` to the draft, then shows "Check your design for <paper>".

- **The live preview is a real render, rate-limited.**
  - **How it renders.** `useLivePagePreview(payload, { page, ppiFn, deps })` re-renders through `render_document_page_png(data, ppi, page)`. In pdf.rs that runs `stage_render` (the SAME staging `render_pdf` uses) and then `typst compile --format png --pages N`, each render in its own `pdf-work/page-preview/<uuid>` dir.
  - **Debounce and latest-wins** live in the pure `app/lib/latest-debounced.ts`. `renderNextNow()` skips the debounce once: the designer uses it when a pointer drag ends.
  - **`deps`** carries what changes the render without changing the payload (uploads).
  - **On a kept-alive page** the composable pauses on deactivate and re-renders on activate.
  - **Template thumbnails** (`useTemplatePreviews`) render page 1 of a sample invoice at 30 ppi, one template after another, cached per template.

- **The Preview as PDF sample is exactly two pages, everywhere.**
  - `sampleStationeryPreviewPayload` (sample-pdf.ts) sizes its line count from the safe area's height, so the invoice lands at about 1.5 pages.
  - `verify:pdf` renders it on every template × Document style × Paper size as `checkOnly` cases (page count, no baseline).
  - If a template change makes that fail, recalibrate `SAMPLE_FIXED_MM` / `SAMPLE_LINE_MM`; don't drop the check.

## The page designer (editing rules)

The window plumbing is in `docs/agents/architecture.md` ("The page designer window"). The spec is `docs/superpowers/specs/2026-11-27-page-designer-design.md`, and the plans are `docs/superpowers/plans/2026-11-2*-page-designer-stage-*.md`.

- **Pure logic lives in `app/lib`, with tests. The page and canvas only wire it up.**
  - `designer-geometry.ts`: snapping, move, resize, clamp, margins, rulers, the printer band, zoom levels, `overlapsSafeArea` / `overlapWarning`, `slotAt`, `itemBox(item, measuredH?)`.
  - `design-draft.ts`: add / duplicate / delete / reorder items; `setBackground`; `fillSlot`; pages / guide / lock setters; `filesToRemove`.
  - `design-history.ts`: undo, with `record(h, next, { merge })` and `historyAfterSave`.
  - `designer-keys.ts`: when the window's shortcuts may fire.
  - `design-image.ts`: the upload plan.
  - `design-template-preview.ts`: the thumbnail settings.
- **The render follows the COMMITTED design, never a drag in progress** (`draftSettings` uses `draft.design`, not `live`).
  - While you drag, `PageDesignerCanvas` draws the item itself (its "ghost"): the image's own file (object URLs from `readBusinessAsset`, cached per id; a PDF image moves as an outline only), the text in HTML in its font, or the line.
  - Never draw a crop of the render: it carries whatever else sits in the box.
  - The fresh render starts on pointer-up (`commit` with `now`).
- **Canvas stacking** (the page element is `isolate`):

  | What | z-index |
  |---|---|
  | Unselected items | z-10 |
  | Safe-area guides | z-30 |
  | A selected item | z-[35], so it can always be dragged |
  | A selected page-covering item (a background) | stays z-10, or it would hide every item in front of it and every guide |

  Empty slots and locked items are `pointer-events-none` and untabbable.
- **Undo groups by key.** Typing in a text box and stepping a size or thickness `record` with a merge key per item (`text:<id>`, …), so a burst is one undo step. The textarea's own Ctrl+Z is the browser's: `designerShortcutsAllowed` keeps the window's shortcuts out of inputs.
- **One page number per design.** `addPageNumber`, `duplicateItem` and Ctrl+D all refuse a second one.
- **One background per design.** `isBackground` is a printed (not guide) image covering the page.
  - `setBackground` replaces any background already there, including a template's empty background spot, in its stack position, and locks it.
  - A pre-printed scan is a guide, not a background, and stays.
  - A drop on the Pre-printed paper template's guide slot offers "A scan of your pre-printed paper" (filled with `fillSlot`, which keeps the slot's box, pages and guide flag). `slotAt` lets the topmost item under the point decide, and looks past locked items.
- **Locked items** (`locked?: boolean` on any item; printing ignores it) can't be selected, moved or edited on the page. The side panel's Locked list unlocks them, and an undo that re-locks the selection deselects it.
- **Overlap warnings** (`overlapWarning`) flag a printed item that really overlaps the safe area. Touching an edge doesn't count, and neither guides nor page-covering items warn. The canvas badge uses the measured text height; the panel note uses the estimate.
- **Text box outlines** use the real wrapped height. A hidden layer measures each text / page-number item at 10 px per mm (`measured`). Snapping and clamping still use the estimate.
- **Template previews and the Document style thumbnails** are drawn with the business's own logo, accent and paper (`templatePreviewSettings`; `PdfLayoutThumb` in the accent colour).

## PDF builders

- **PDF builders in `app/lib` use RELATIVE runtime imports** (`./money`, not
  `~/lib/money`). The `~/` alias resolves in Nuxt but not under vitest or bun,
  so an aliased runtime import makes the builder untestable and unusable from
  a verification script. `import type … from "~/…"` is fine (erased).

## Typst language & preview quirks

- **Typst resolves module names in DEFINITION ORDER.** A `#let` function can
  only reference names defined *above* it in the same file — self-recursion
  works, but calling a helper defined later fails at render time with
  `unknown variable: <name>`. Appending a new helper to the bottom of
  `common.typ` is therefore only safe if nothing above it calls it. This
  shipped a real bug once: `header-logo` was appended below `doc-header`,
  which calls it, so **any payslip with a header logo failed to render** —
  and it survived review because the verification renders all used
  `logo_file: null`, exercising only the wordmark fallback. When adding a
  shared Typst helper, place it above its callers and render at least one
  case that actually takes the new branch.
- **Typst rejects `length * length`.** `h * m.width / m.height` parses
  left-to-right and multiplies two lengths; parenthesise so the ratio is
  computed first: `h * (m.width / m.height)`.
- **Typst markup quirks** — bare `#` in markup starts an expression;
  `#:` inside a string is fine, but `Account #:` outside a string
  trips the parser. Same for `.map().flatten()` style — use
  `..for x in arr { ( a, b, ) }` to produce table rows.
- **iframe `contentWindow.print()` needs same-origin.** Binding an
  iframe directly to a Tauri `asset://` URL (from `convertFileSrc()`)
  means the iframe is cross-origin to the renderer, and any
  programmatic `print()` call is blocked by same-origin policy.
  Build a blob URL from the file's bytes (read via the fs plugin)
  and point the iframe at that — blob URLs inherit the renderer's
  origin. The `PdfPreviewModal` shows the pattern.
