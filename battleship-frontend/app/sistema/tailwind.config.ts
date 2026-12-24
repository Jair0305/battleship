import type { Config } from "tailwindcss";
import game from "../../tailwind.config";
import nightly from "../../tailwind.nightly";

/**
 * Solo para sistema.css: la configuración del juego más el preset. No basta el preset, porque Tailwind 3 se queda con
 * el último `@config` que leyó y puede aplicárselo también a globals.css: el juego perdería sus propias clases.
 */
const config: Config = { ...game, presets: [...(game.presets ?? []), nightly] };

export default config;
