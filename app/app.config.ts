export default defineAppConfig({
	app: {
		name: "Sakoram",
		author: "Gravitide",
		repo: "https://github.com/gravitide/sakoram-book-keeping-app"
	},
	ui: {
		// NuxtUI's two smallest badges are 8px and 10px text. 12px on the
		// same overall height, so table rows don't grow.
		badge: {
			variants: {
				size: {
					xs: { base: "text-xs/4 py-0" },
					sm: { base: "text-xs/4 py-0.5" }
				}
			}
		},
		colors: {
			// Until the business's own accent loads (and on screens with no
			// business open). Keep in step with DEFAULT_THEME_COLOR.
			primary: "cyan",
			neutral: "zinc"
		},
		button: {
			// Sentence case at each size's own text size (md 14px, sm / xs
			// 12px): mixed-case words are quicker to read than capitals.
			slots: {
				base: "cursor-pointer"
			},
			// NuxtUI fades a filled button to 75% on hover, which drops its
			// label below 4.5:1 on the paper background.
			compoundVariants: [
				{ color: "primary" as const, variant: "solid" as const, class: "hover:bg-primary/90 active:bg-primary/90" },
				{ color: "success" as const, variant: "solid" as const, class: "hover:bg-success/90 active:bg-success/90" },
				{ color: "warning" as const, variant: "solid" as const, class: "hover:bg-warning/90 active:bg-warning/90" },
				{ color: "info" as const, variant: "solid" as const, class: "hover:bg-info/90 active:bg-info/90" },
				{ color: "error" as const, variant: "solid" as const, class: "hover:bg-error/90 active:bg-error/90" }
			]
		},
		card: {
			// Match the sidebar's softened drop shadow so every elevated
			// surface (KPI tiles, dashboard cards, section cards on
			// detail pages, modals) reads as a single visual layer
			// above the paper page bg. Tailwind-merge takes care of
			// overriding UCard's default shadow token.
			slots: {
				root: "shadow-md shadow-black/10"
			}
		},
		modal: {
			// Modal chrome (title + supporting description in the
			// header) AND the body content are not data the user copies
			// out — keep the whole dialog out of the drag-select cycle.
			// Form inputs inside the body still pick up user-select:text
			// via the global rule in main.css, so forms stay editable.
			// (Modals using #content instead of #body need to add
			// `select-none` themselves — the slot styling here only
			// reaches the default body slot.)
			slots: {
				title: "select-none",
				description: "select-none",
				body: "select-none"
			}
		},
		popover: {
			// Popover bodies host pickers (Client / Vendor / Employee /
			// Category / Date) and filter strips — list-like read-only
			// UI that shouldn't drag-select like data. Form inputs
			// (search boxes etc.) inside still stay text-selectable via
			// the input/textarea override in main.css.
			slots: {
				content: "select-none"
			}
		},
		formField: {
			slots: {
				root: "w-full",
				// Helper text shouldn't drag-select like data — same
				// rationale as the global `label` rule in main.css.
				hint: "select-none",
				description: "select-none",
				help: "select-none"
			}
		},
		input: {
			slots: {
				root: "w-full"
			}
		},
		textarea: {
			slots: {
				root: "w-full",
				base: "resize-none"
			}
		},
		accordion: {
			slots: {
				trigger: "cursor-pointer",
				item: "md:py-2"
			}
		},
		navigationMenu: {
			slots: {
				link: "cursor-pointer"
			}
		}
	}
});
