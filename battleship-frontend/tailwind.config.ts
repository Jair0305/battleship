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
      },
      gridTemplateColumns: {
        side: "minmax(0, 1fr) 20rem",
      },
    },
  },
  plugins: [
    // Room for the two boards side by side. The same condition is in app/styles/game.css.
    plugin(({ addVariant }) => addVariant("wide", "@media (min-width: 900px), (min-width: 640px) and (orientation: landscape)")),
  ],
};

export default config;
