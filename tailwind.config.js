/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{js,jsx,ts,tsx}"],
  theme: {
    container: {
      center: true,
      padding: "var(--page-gutter)",
    },
    extend: {
      colors: {
        canvas: "var(--color-canvas)",
        surface: {
          DEFAULT: "var(--color-surface)",
          soft: "var(--color-surface-soft)",
          muted: "var(--color-surface-muted)",
        },
        ink: {
          DEFAULT: "var(--color-ink)",
          strong: "var(--color-ink-strong)",
          soft: "var(--color-ink-soft)",
          muted: "var(--color-muted)",
        },
        brand: {
          DEFAULT: "var(--color-brand)",
          hover: "var(--color-brand-hover)",
          deep: "var(--color-brand-deep)",
        },
        line: {
          DEFAULT: "var(--color-line)",
          soft: "var(--color-line-soft)",
          strong: "var(--color-line-strong)",
        },
        focus: "var(--color-focus)",
        success: {
          DEFAULT: "var(--color-success)",
          soft: "var(--color-success-bg)",
        },
        warning: {
          DEFAULT: "var(--color-warning)",
          soft: "var(--color-warning-bg)",
        },
        danger: {
          DEFAULT: "var(--color-danger)",
          soft: "var(--color-danger-bg)",
        },
        receipt: {
          DEFAULT: "var(--color-receipt)",
          ink: "var(--color-receipt-ink)",
          muted: "var(--color-receipt-muted)",
          secondary: "var(--color-receipt-secondary)",
          contrast: "var(--color-receipt-contrast)",
          line: "var(--color-receipt-line)",
          accent: "var(--color-receipt-accent)",
        },
      },
      fontFamily: {
        sans: ["var(--font-ui)"],
      },
      fontSize: {
        xs: "var(--font-size-xs)",
        ui: "var(--font-size-ui)",
        sm: "var(--font-size-sm)",
        base: "var(--font-size-base)",
        lg: "var(--font-size-lg)",
        xl: "var(--font-size-xl)",
        "2xl": "var(--font-size-2xl)",
        "3xl": "var(--font-size-3xl)",
      },
      spacing: {
        1: "var(--space-1)",
        2: "var(--space-2)",
        3: "var(--space-3)",
        4: "var(--space-4)",
        6: "var(--space-6)",
        8: "var(--space-8)",
        12: "var(--space-12)",
        16: "var(--space-16)",
      },
      borderRadius: {
        control: "var(--radius-control)",
        panel: "var(--radius-panel)",
        ticket: "var(--radius-ticket)",
      },
      maxWidth: {
        app: "var(--container-app)",
        tenant: "var(--container-tenant)",
        ticket: "var(--container-ticket)",
      },
      boxShadow: {
        panel: "var(--shadow-panel)",
        menu: "var(--shadow-menu)",
        modal: "var(--shadow-modal)",
        ticket: "var(--shadow-ticket)",
        raised: "var(--shadow-raised)",
        header: "var(--shadow-header)",
      },
    },
  },
  plugins: [],
}
