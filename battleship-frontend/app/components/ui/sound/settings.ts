/** Qué quiere oír quien juega. Se recuerda en este navegador y vale para todas sus pestañas. */
export interface SoundSettings {
  music: boolean;
  effects: boolean;
}

const KEY = "nightly-sound";
const SILENCE: SoundSettings = { music: false, effects: false };

let settings: SoundSettings | null = null;
const listeners = new Set<() => void>();

/** Quien pidió gastar pocos datos no baja la música hasta que la enciende. */
function preferred(): SoundSettings {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  return { music: !connection?.saveData, effects: true };
}

function stored(): SoundSettings {
  const usual = preferred();
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<SoundSettings> | null;
    return {
      music: typeof kept?.music === "boolean" ? kept.music : usual.music,
      effects: typeof kept?.effects === "boolean" ? kept.effects : usual.effects,
    };
  } catch {
    return usual;
  }
}

export function soundSettings(): SoundSettings {
  if (typeof window === "undefined") return SILENCE;
  return settings ??= stored();
}

export function setSound(change: Partial<SoundSettings>) {
  settings = { ...soundSettings(), ...change };
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Sin almacenamiento vale hasta que se cierre la página.
  }
  listeners.forEach(listener => listener());
}

function onStorage(event: StorageEvent) {
  if (event.key !== KEY && event.key !== null) return;
  settings = stored();
  listeners.forEach(listener => listener());
}

export function watchSoundSettings(listener: () => void) {
  if (listeners.size === 0) window.addEventListener("storage", onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}
