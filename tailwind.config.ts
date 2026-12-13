import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        "bg-main": "var(--bg-main)",
        "bg-card": "var(--bg-card)",
        "bg-card-alt": "var(--bg-card-alt)",
        accent: "var(--color-accent)",
        secondary: "var(--color-secondary)",
        caret: "var(--color-caret)",
        "text-typed": "var(--color-text-typed)",
        "text-untyped": "var(--color-text-untyped)",
        "text-active": "var(--color-text-active)",
        error: "var(--color-error)",
        "error-extra": "var(--color-error-extra)",
        "theme-border": "var(--color-border)",
      },
      boxShadow: {
        "accent-glow": "var(--glow-accent)",
      },
      fontFamily: {
        sans: ["var(--font-geist-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-jetbrains-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
    },
  },
  plugins: [],
};

export default config;
