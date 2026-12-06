import type { Config } from "tailwindcss";

// Tailwind theme maps exclusively onto the verified design tokens in src/styles/tokens.css.
const v = (name: string) => `var(--${name})`;

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    screens: { sm: "640px", nav: "770px", md: "768px", lg: "1024px", xl: "1280px", "2xl": "1440px" },
    // Default Tailwind palette is intentionally removed: only verified tokens are available.
    colors: {
      transparent: "transparent", current: "currentColor", white: "#ffffff", black: "#000000",
        primary: { DEFAULT: v("c-primary"), hover: v("c-primary-hover"), link: v("c-primary-link"), tint: v("c-primary-tint"), soft: v("c-primary-soft"), "soft-border": v("c-primary-soft-border"), "soft-text": v("c-primary-soft-text") },
        teal: { dark: v("c-teal-dark"), label: v("c-teal-label"), bright: v("c-accent-bright"), cash: v("c-accent-cash"), cal: v("c-calendar-head"), slate: v("c-slate-teal"), pale: v("c-pale-teal") },
        purple: { DEFAULT: v("c-purple"), bg: v("c-purple-bg") },
        orange: { DEFAULT: v("c-orange"), bg: v("c-orange-bg"), save: v("c-orange-save") },
        green: { DEFAULT: v("c-green"), bg: v("c-green-bg") },
        red: { DEFAULT: v("c-red"), bg: v("c-red-bg"), dark: v("c-danger-dark"), alert: v("c-alert-red"), weekend: v("c-weekend") },
        evt: { "green-bg": v("c-evt-green-bg"), "green-border": v("c-evt-green-border"), "blue-bg": v("c-evt-blue-bg"), "blue-border": v("c-evt-blue-border"), title: v("c-evt-title"), time: v("c-evt-time") },
        success: v("c-success"), info: v("c-info"), warning: v("c-warning"), danger: v("c-danger"), secondary: v("c-secondary"),
        toast: { success: v("c-toast-success"), error: v("c-toast-error"), warning: v("c-toast-warning"), info: v("c-toast-info") },
        icon: { lightblue: v("c-icon-lightblue"), lightgreen: v("c-icon-lightgreen"), lilac: v("c-icon-lilac"), steel: v("c-icon-steel") },
        status: { active: v("c-status-active"), pending: v("c-status-pending") },
        page: { DEFAULT: v("c-page"), alt: v("c-page-alt") },
        surface: v("c-surface"),
        th: { bg: v("c-table-head"), text: v("c-text-th") },
        stripe: v("c-table-stripe"),
        divider: v("c-divider"),
        rule: v("c-rule"),
        input: { border: v("c-input-border"), "disabled-bg": v("c-input-disabled-bg"), "disabled-border": v("c-input-disabled-border") },
        ink: { strong: v("c-text-strong"), DEFAULT: v("c-text"), 2: v("c-text-2"), muted: v("c-text-muted"), label: v("c-text-label"), value: v("c-text-value") },
        nav: v("c-nav"),
        btn2: { text: v("c-btn-secondary-text"), border: v("c-btn-secondary-border") },
    },
    extend: {
      fontFamily: { sans: ["Montserrat", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "Roboto", "Arial", "sans-serif"] },
      boxShadow: { card: v("shadow-card"), row: v("shadow-row"), tile: v("shadow-tile"), box: v("shadow-box"), login: v("shadow-login"), list: v("shadow-list"), dropdown: v("shadow-dropdown"), float: v("shadow-float") },
      borderRadius: { input: v("r-input"), sm: v("r-sm"), tile: v("r-tile"), card: v("r-card"), modal: v("r-modal"), login: v("r-login"), pill: v("r-pill") },
      height: { header: v("h-header"), nav: v("h-nav") },
      maxWidth: { container: v("container-max") },
      backgroundImage: { brand: v("gradient-brand") },
    },
  },
  plugins: [],
} satisfies Config;
