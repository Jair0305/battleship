"use client";

import { useSyncExternalStore } from "react";
import { IconButton } from "./Button";
import { cx } from "./cx";
import { MusicIcon, SpeakerIcon } from "./icons";
import { cue } from "./sound/cue";
import { setSound, soundSettings, watchSoundSettings, type SoundSettings } from "./sound/settings";

/** Lo que pinta el servidor, que no sabe qué eligió cada quien. */
const USUAL: SoundSettings = { music: true, effects: true };

/** Un botón para la música y otro para los efectos. Apagado, su icono va tachado. */
export function SoundControls({ className }: { className?: string }) {
  const { music, effects } = useSyncExternalStore(watchSoundSettings, soundSettings, () => USUAL);
  return (
    <div role="group" aria-label="Sonido" className={cx("flex shrink-0", className)}>
      <IconButton aria-label="Música" aria-pressed={music} title={music ? "Quitar la música" : "Poner la música"} onClick={() => setSound({ music: !music })}>
        <MusicIcon off={!music} />
      </IconButton>
      <IconButton
        aria-label="Efectos de sonido"
        aria-pressed={effects}
        title={effects ? "Quitar los efectos" : "Poner los efectos"}
        onClick={() => {
          setSound({ effects: !effects });
          cue("on");
        }}
      >
        <SpeakerIcon off={!effects} />
      </IconButton>
    </div>
  );
}
