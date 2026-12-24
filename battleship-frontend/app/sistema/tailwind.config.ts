import type { Config } from "tailwindcss";
import nightly from "../../tailwind.nightly";

/** Solo para sistema.css. */
const config: Config = {
  presets: [nightly],
  content: { relative: true, files: ["./*.tsx", "../components/ui/*.tsx"] },
};

export default config;
