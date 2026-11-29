# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

(A Nuxt 4 SSG frontend inside a Tauri 2 desktop shell on Windows and macOS. The design language is web, using NuxtUI 4 + Tailwind v4, not native OS controls. The one platform-specific surface is the custom window chrome: `decorations: false` on Windows, an overlay title bar keeping the OS traffic lights on macOS; see `app/components/TitleBar.vue`. There are no mobile targets.)

## Users

There's no single primary user: design has to serve two groups equally.

- **Owner-operators and freelancers** who keep their own books between other work. They aren't accountants. They need the app to be obvious and safe, and to get them from task to finished document fast.
- **In-house bookkeepers / office admins** at small Sri Lankan businesses who use it daily for long stretches. They want speed, keyboard flow and dense, scannable lists.

Accountants running several businesses are a secondary audience, served by the multi-business model.

## Product Purpose

Sakoram is a fully offline desktop bookkeeper for small Sri Lankan businesses. It covers quotes, invoices (with recurring invoices and credit notes), bills, vouchers (money in and out), customer statements, employees and payroll (EPF / ETF / PAYE-APIT payslips), letters, reports and reconciliation, and renders each document as a professional, print-ready PDF. Success means the user produces documents they're proud to send and keeps their books correct without a subscription, an account or an internet connection.

## Positioning

- **Yours, offline, private.** Everything runs on the user's machine. Each business is a portable folder the user chooses the location of, holding its own SQLite file, with optional encryption. No servers, no account, no telemetry. The only network feature is an opt-in, one-way Google Drive backup to the user's own Drive.
- **Built for Sri Lanka.** LKR by default, VAT, the April–March government fiscal year, and EPF / ETF / PAYE payroll out of the box.
- **Free, with nothing held back.** No tiers, trial or feature gating (since v0.130.0). The source is GPL-3.0-only.
- **Professional documents.** Typst-rendered PDFs with the business's own Stationery (Built-in, Full-page background, Header & footer images, or Pre-printed paper) on A4 / A5 / US Letter / US Legal.

## Operating Context

- Desktop, single user, often for long sessions. The light theme is a warm paper palette rather than pure white for exactly this reason (`docs/agents/decisions.md`). Dark mode is supported. Theme preference is per machine.
- Documents leave the app as PDFs: emailed, or printed (including onto pre-printed letterhead paper).
- One app can hold many businesses, and switching between them hard-reloads the app.
- First run passes a versioned Terms gate: an as-is, back-up-your-own-data notice (`app/pages/terms.vue`).
- Domain vocabulary is defined in `GLOSSARY.md` (Stationery, Safe area, Reserved band, Paper size, Layout, …). Use those terms, not the ones it lists under "Avoid".

## Capabilities and Constraints

- Money is integer cents with banker's rounding. Quantities are ×1000 integers and tax rates are basis points. One currency per business (LKR, USD, EUR, GBP, INR, AED, AUD, SGD), with no FX.
- Issued documents are immutable (only notes stay editable). Party details are snapshotted at issue time. Numbering is continuous per document type.
- UI must never fetch at runtime: icons (Lucide) and fonts (Inter, Inter Tight, Stack Sans Text, Miriam Libre, Amarna, Akt) are bundled.
- The UI is English only. No localisation is planned.
- Pre-1.0: no real user data exists yet.
- Out of scope: double-entry chart of accounts, per-document currency, inventory, time tracking.

## Brand Commitments

- Name **Sakoram**. In-app identity and tagline: **"Sakoram — The desktop bookkeeper!"** (window title, sidebar tooltip, About modal, README). Never "Bookkeeping" / "Book Keeping", which are retired names.
- The name, tagline, wordmark and icon are trademarks of **Gravitide** (`TRADEMARKS.md`). The GPL covers the code, not the brand.
- Assets: `app/assets/sakoram-wordmark.svg`, `docs/sakroam-text-logo.svg`, `docs/sakoram-logo-new.svg`, `docs/sakoram-logo-white-card.svg`, `docs/sakoram-logo.png`.
- The About modal carries the GPL's Appropriate Legal Notices. Never write "All rights reserved".
- The marketing site is a separate repo (`sakoram_website`). Its feature brief is `docs/marketing/sakoram-website-brief.md`.

## Evidence on Hand

- The app itself, its screenshots, the open GPL source, and the feature catalog in `docs/marketing/sakoram-website-brief.md`.
- **Absent:** there are no real users, customers, testimonials, case studies, press, usage numbers or benchmarks. Never fabricate any of them.

## Product Principles

1. **Correctness over cleverness.** The books must be right: money math, immutability and continuous numbering are never traded for convenience or visual effect.
2. **Obvious for the owner, fast for the bookkeeper.** Every flow has to be safe for an occasional, non-accountant user without slowing down a daily, keyboard-driven one.
3. **The document is the product's face.** The PDF that reaches a client carries the business's identity, so it deserves the most care.
4. **Local and honest.** Nothing leaves the machine unless the user explicitly sends it. Claims about the product stay truthful and unembellished.
5. **Everything for everyone.** No gates, upsells or locked features, ever.

## Accessibility & Inclusion

Target WCAG 2.2 AA: text and UI contrast in both the paper-light and dark themes, full keyboard operability with visible focus, and no information conveyed by colour alone. This is a design standard, not a certification claim. The UI supports zoom by scaling the root font size (`docs/agents/decisions.md`), so layouts must hold up when zoomed.
