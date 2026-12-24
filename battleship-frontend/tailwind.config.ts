import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";
import nightly from "./tailwind.nightly";

const config: Config = {
  presets: [nightly],
  content: ["./app/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        water: "var(--color-water)",
        hull: "var(--color-hull)",
        // Old look, until its last screen moves to the design system.
        night: {
          bg: "#090909",
          void: "#0d0d0b",
          ink: "#151513",
          panel: "#171713",
          line: "rgba(241, 251, 134, 0.16)",
          text: "#f7f7ef",
          muted: "#a3a398",
          faint: "#95958b",
          accent: "#b9f95a",
          "accent-strong": "#d7ff73",
          "accent-ink": "#101309",
          danger: "#ff5f69",
          warning: "#f5c85c",
          success: "#8df0b0",
          info: "#67d7ff",
          rival: "#ff6ba8",
          signal: "#8ac7ff",
        },
      },
      gridTemplateColumns: {
        side: "minmax(0, 1fr) 20rem",
      },
      fontFamily: {
        display: ["var(--font-geist)", "system-ui", "sans-serif"],
        mono: ["var(--font-geist)", "system-ui", "sans-serif"],
      },
      borderRadius: {
        night: "var(--night-radius)",
        "night-sm": "var(--night-radius-sm)",
      },
      boxShadow: {
        "night-inner": "var(--night-inner)",
      },
    },
  },
  plugins: [
    // Room for the two boards side by side. The same condition is in app/styles/game.css.
    plugin(({ addVariant }) => addVariant("wide", "@media (min-width: 900px), (min-width: 640px) and (orientation: landscape)")),
  ],
};

export default config;
