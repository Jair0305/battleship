import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";

/**
 * Lleva los tokens de app/styles/nightly.css a Tailwind. Mismo archivo en Buscaminas y en Battleship.
 * Solo agrega nombres nuevos: ninguna clase que ya exista cambia. Se usa con `presets: [nightly]`.
 */

/** Un control deshabilitado o en espera no reacciona al puntero. */
const enabled = ":not(:disabled):not([aria-disabled='true'])";

const nightly: Partial<Config> = {
  theme: {
    extend: {
      colors: {
        page: "var(--color-page)",
        surface: "var(--color-surface)",
        raised: "var(--color-raised)",
        line: { DEFAULT: "var(--color-line)", strong: "var(--color-line-strong)" },
        "control-line": "var(--color-control-line)",
        text: "var(--color-text)",
        subtle: "var(--color-subtle)",
        coordinate: "var(--color-coordinate)",
        action: { DEFAULT: "var(--color-action)", hover: "var(--color-action-hover)", pressed: "var(--color-action-pressed)" },
        "on-action": "var(--color-on-action)",
        focus: "var(--color-focus)",
        danger: { DEFAULT: "var(--color-danger)", line: "var(--color-danger-line)", wash: "var(--color-danger-wash)" },
        "on-danger": "var(--color-on-danger)",
        ok: "var(--color-ok)",
        backdrop: "var(--color-backdrop)",
        "player-a": "var(--color-player-a)",
        "player-b": "var(--color-player-b)",
        "territory-a": "var(--color-territory-a)",
        "territory-b": "var(--color-territory-b)",
        tile: { DEFAULT: "var(--color-tile)", line: "var(--color-tile-line)", "line-hover": "var(--color-tile-line-hover)" },
        floor: "var(--color-floor)",
      },
      fontSize: {
        axis: ["var(--text-axis)", { lineHeight: "1" }],
        small: ["var(--text-small)", { lineHeight: "var(--leading-body)" }],
        control: ["var(--text-control)", { lineHeight: "var(--leading-body)" }],
        body: ["var(--text-body)", { lineHeight: "var(--leading-body)" }],
        lead: ["var(--text-lead)", { lineHeight: "var(--leading-body)" }],
        "title-sm": ["var(--text-title-sm)", { lineHeight: "var(--leading-title)", letterSpacing: "var(--tracking-title)", fontWeight: "600" }],
        title: ["var(--text-title)", { lineHeight: "var(--leading-title)", letterSpacing: "var(--tracking-title)", fontWeight: "600" }],
        "title-lg": ["var(--text-title-lg)", { lineHeight: "var(--leading-title)", letterSpacing: "var(--tracking-title)", fontWeight: "600" }],
        score: ["var(--text-score)", { lineHeight: "1", letterSpacing: "var(--tracking-title)", fontWeight: "600" }],
        "score-lg": ["var(--text-score-lg)", { lineHeight: "1", letterSpacing: "var(--tracking-title)", fontWeight: "600" }],
        display: ["var(--text-display)", { lineHeight: "var(--leading-title)", letterSpacing: "var(--tracking-display)", fontWeight: "600" }],
      },
      spacing: {
        "control-sm": "var(--control-sm)",
        control: "var(--control-md)",
        "control-lg": "var(--control-lg)",
        field: "var(--field-height)",
        segment: "var(--segment-height)",
        header: "var(--header-height)",
        gutter: "var(--page-gutter)",
        section: "var(--section-gap)",
        card: "var(--card-pad)",
      },
      width: {
        page: "calc(min(100%, var(--page-width)) - 2 * var(--page-gutter))",
        "entry-logo": "var(--entry-logo)",
        dialog: "min(100% - 2 * var(--page-gutter), var(--dialog-width))",
        toast: "min(100% - 2 * var(--page-gutter), var(--toast-width))",
        "toast-side": "var(--toast-side-width)",
      },
      padding: { entry: "var(--entry-top)" },
      maxWidth: { panel: "var(--panel-width)" },
      maxHeight: { dialog: "calc(100dvh - 2rem)" },
      margin: {
        "optical-display": "var(--optical-display)",
        // Un botón chico sin caja se alinea por su letra: esto le quita su aire y su contorno, que no se ve.
        hang: "calc(-0.75rem - var(--control-outline))",
      },
      gridTemplateColumns: { entry: "minmax(0, 1fr) var(--panel-width)", "entry-narrow": "minmax(0, var(--panel-width))" },
      borderWidth: { control: "var(--control-outline)", field: "var(--field-outline)" },
      borderRadius: {
        "control-sm": "var(--radius-control-sm)",
        control: "var(--radius-control)",
        "control-lg": "var(--radius-control-lg)",
        segmented: "var(--radius-segmented)",
        card: "var(--radius-card)",
      },
      transitionDuration: { fast: "var(--duration-fast)", dialog: "var(--duration-dialog)" },
      zIndex: { header: "var(--layer-header)", dialog: "var(--layer-dialog)", toast: "var(--layer-toast)" },
      animation: {
        "dialog-in": "ui-dialog-in var(--duration-dialog) var(--ease-out)",
        "fade-in": "ui-fade-in var(--duration-dialog) var(--ease-out)",
        // La etiqueta de un botón cede su lugar al giro con retraso: si la respuesta llega antes, no parpadea nada.
        "wait-in": "ui-fade-in 1ms var(--duration-fast) backwards",
        "wait-out": "ui-fade-in 1ms var(--duration-fast) reverse forwards",
      },
    },
  },
  plugins: [
    plugin(({ addUtilities, addVariant }) => {
      // Un nombre largo parte renglón donde haga falta, en vez de cortarse o ensanchar la página.
      addUtilities({ ".wrap-anywhere": { "overflow-wrap": "anywhere" } });
      addVariant("can-hover", `@media (hover: hover) { &${enabled}:hover }`);
      addVariant("pressed", `&${enabled}:active`);
      addVariant("touch", "@media (pointer: coarse)");
    }),
  ],
};

export default nightly;
