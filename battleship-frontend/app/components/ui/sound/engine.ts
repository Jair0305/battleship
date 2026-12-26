import { answerCues, type SharedCue } from "./cue";
import { soundSettings, watchSoundSettings } from "./settings";

/*
 * El sonido de un juego de NightlyGames: efectos y música sobre Web Audio, sin dependencias.
 *
 * Nada se baja ni suena antes del primer gesto: antes, el navegador no lo permite y la página no debe pesar más por
 * eso. La música va en capas que empiezan juntas y siguen a compás, así que una partida las sube y las baja.
 */

/** El mismo sonido en dos formatos: `webm` pesa menos y `mp3` es para quien no lo sabe abrir. */
export type SoundFiles = Readonly<Record<"webm" | "mp3", string>>;

/** Dónde empieza y cuánto dura, en segundos. */
export type SoundSpan = readonly [start: number, length: number];

/** Lo que escribe `sound/build.py`. */
export interface SoundKit {
  /** El segundo en el que cada archivo trae el clic que dice cuánto lo movió su formato. */
  readonly mark: number;
  readonly effects: SoundFiles;
  readonly takes: Readonly<Record<string, readonly SoundSpan[]>>;
  readonly themes: Readonly<Record<string, { readonly files: SoundFiles; readonly layers: Readonly<Record<string, SoundSpan>> }>>;
}

export interface Scene<K extends SoundKit = SoundKit> {
  theme: keyof K["themes"] & string;
  /** El volumen de cada capa del tema. 1 es como se grabó y la que falta no se oye. */
  layers: Readonly<Record<string, number>>;
  /** El volumen de todo el tema. */
  level: number;
  /** Como detrás de una pared: en pausa o con el resultado a la vista. */
  muffled?: boolean;
}

export interface PlayOptions {
  /** 1 es como se grabó. 2, una octava más arriba y en la mitad de tiempo. */
  rate?: number;
  /** 1 es como se grabó. */
  gain?: number;
  /** De -1, a la izquierda, a 1, a la derecha. */
  pan?: number;
  /** Segundos que tarda en empezar. */
  delay?: number;
  /** Lejos, sin agudos. */
  far?: boolean;
  /** Algo que se está esperando: suena también con la pestaña escondida. */
  alert?: boolean;
  /** Segundos que la música le deja el lugar. */
  duck?: number;
}

/** Un archivo ya abierto y los segundos que su formato lo movió. */
interface Tape {
  buffer: AudioBuffer;
  shift: number;
}

interface Playing {
  theme: string;
  out: GainNode;
  layers: Map<string, GainNode>;
  sources: AudioBufferSourceNode[];
  /** El momento en el que empezó la primera vuelta. */
  since: number;
  length: number;
}

const PATH = "/sound/";
/** Los gestos con los que algún navegador deja sonar una página. */
const GESTURES = ["pointerdown", "pointerup", "touchend", "keydown", "click"] as const;
const VOICES = 32;
/** Dos veces el mismo efecto en menos que esto se oye como uno, más fuerte. */
const TWICE = 0.035;
/** Lo que se espera antes de volver a la música de siempre: entre dos partidas pasa un momento sin ninguna. */
const AWAY_MS = 700;
const RETRY_MS = 10_000;
/** Lo que un efecto espera a los archivos, con el primer clic. Más tarde ya no viene al caso. */
const LOADING_MS = 400;
/** Lo que espera a que despierte el audio, que con la computadora ocupada se tarda. */
const WAKING_MS = 2_000;
/** Lo que el audio espera para descansar: que la música termine de irse. */
const RESTING_MS = 1_000;
const EFFECTS_LEVEL = 0.7;
/** Desde aquí la salida se dobla, para que varios golpes a la vez no pasen de 1, que es donde el navegador los corta. */
const BEND = 0.75;
/** Lo más fuerte que se espera antes de doblarla. */
const LOUDEST = 4;
const OPEN_HZ = 20_000;
const MUFFLED_HZ = 700;
/** Cincuenta milisegundos de silencio en un WAV. */
const SILENCE = `data:audio/wav;base64,UklGRrQBAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YZABAACA${"gICA".repeat(133)}`;

export function createSound<const K extends SoundKit>(kit: K, home: Scene<K>) {
  type Effect = keyof K["takes"] & string;

  let context: AudioContext | null = null;
  /** El audio desde que se empieza a abrir, con el primer gesto. */
  let opening: Promise<AudioContext> | null = null;
  let effectsOut: GainNode;
  /** Por aquí pasa lo que no se oye con la pestaña escondida. */
  let seenOut: GainNode;
  let musicOut: GainNode;
  let wall: BiquadFilterNode;
  let ducked: GainNode;
  let effects: Tape | null = null;
  let voices = 0;
  /** Lo último que se pidió antes de poder sonar, y hasta cuándo viene al caso. */
  let late: { name: Effect; options: PlayOptions; until: number } | null = null;
  /** Cuántos efectos se han pedido, para saber si un clic ya tuvo el suyo. */
  let asked = 0;
  const last = new Map<string, { at: number; take: number }>();

  const scenes: { scene: Scene<K> }[] = [];
  let leaving: ReturnType<typeof setTimeout> | undefined;
  let playing: Playing | null = null;
  let theme: { name: string; tape: Tape } | null = null;
  /** Por dónde iba cada tema: volver a la portada no empieza la canción otra vez. */
  const position = new Map<string, number>();
  let failedAt = -Infinity;

  // -------------------------------------------------------------------------------------------------- los archivos
  let format: "webm" | "mp3" | null = null;

  /** Baja un archivo y lo abre. Lo primero no espera a que el audio esté listo. */
  async function open(files: SoundFiles, audio: AudioContext | Promise<AudioContext>): Promise<Tape> {
    const used = (format ??= new Audio().canPlayType('audio/webm; codecs="opus"') ? "webm" : "mp3");
    const answer = await fetch(PATH + files[used]);
    if (!answer.ok) throw new Error(`${files[used]}: ${answer.status}`);
    const data = await answer.arrayBuffer();
    const ready = await audio;
    try {
      const buffer = await ready.decodeAudioData(data);
      return { buffer, shift: findMark(buffer, kit.mark) - kit.mark };
    } catch (caught) {
      // Hay navegadores que dicen que sí a un formato que Web Audio no les abre.
      if (used === "mp3") throw caught;
      format = "mp3";
      return open(files, audio);
    }
  }

  let openingEffects = false;
  async function openEffects(audio: Promise<AudioContext>) {
    if (effects || openingEffects || performance.now() - failedAt < RETRY_MS) return;
    openingEffects = true;
    try {
      effects = await open(kit.effects, audio);
      catchUp();
    } catch {
      failedAt = performance.now();
    }
    openingEffects = false;
  }

  let openingTheme: string | null = null;
  async function openTheme(name: string, audio: AudioContext) {
    if (theme?.name === name || openingTheme === name || performance.now() - failedAt < RETRY_MS) return;
    openingTheme = name;
    try {
      const tape = await open(kit.themes[name].files, audio);
      if (openingTheme !== name) return;
      openingTheme = null;
      // Un tema abierto ocupa decenas de megas: solo se queda el que se va a oír.
      if (scene().theme !== name) return;
      theme = { name, tape };
      tune();
    } catch {
      failedAt = performance.now();
      if (openingTheme === name) openingTheme = null;
    }
  }

  // ------------------------------------------------------------------------------------------------------ la música
  const scene = () => scenes.at(-1)?.scene ?? home;

  function start(audio: AudioContext, { name, tape }: { name: string; tape: Tape }): Playing {
    const out = new GainNode(audio, { gain: 0 });
    out.connect(musicOut);
    out.gain.setTargetAtTime(1, audio.currentTime, 0.3);
    const spans = Object.entries(kit.themes[name].layers);
    const length = Math.max(...spans.map(([, [, seconds]]) => seconds));
    const when = audio.currentTime + 0.05;
    const from = position.get(name) ?? 0;
    const layers = new Map<string, GainNode>();
    const sources = spans.map(([layer, [begin, seconds]]) => {
      const loopStart = begin + tape.shift;
      const source = new AudioBufferSourceNode(audio, { buffer: tape.buffer, loop: true, loopStart, loopEnd: loopStart + seconds });
      const gain = new GainNode(audio, { gain: scene().layers[layer] ?? 0 });
      source.connect(gain).connect(out);
      source.start(when, loopStart + from % seconds);
      layers.set(layer, gain);
      return source;
    });
    return { theme: name, out, layers, sources, since: when - from, length };
  }

  function stop(audio: AudioContext, song: Playing, fade: number) {
    position.set(song.theme, Math.max(0, audio.currentTime - song.since) % song.length);
    song.out.gain.cancelScheduledValues(audio.currentTime);
    song.out.gain.setTargetAtTime(0, audio.currentTime, fade / 4);
    song.sources.forEach(source => source.stop(audio.currentTime + fade));
    song.sources[0].onended = () => song.out.disconnect();
  }

  /** Deja sonando lo que pide la escena de ahora, con sus capas en su volumen. */
  function tune() {
    if (!context) return;
    const { music } = soundSettings();
    if (!music) theme = null;
    if (!music || document.hidden) {
      // Quien la quita la quiere fuera ya.
      if (playing) stop(context, playing, 0.3);
      playing = null;
      return;
    }
    if (context.state !== "running") return;
    const wanted = scene();
    if (playing?.theme !== wanted.theme) {
      // La de antes sigue hasta que la nueva esté lista. Entonces una se va mientras la otra entra.
      if (theme?.name !== wanted.theme) return void openTheme(wanted.theme, context);
      if (playing) stop(context, playing, 2.4);
      playing = start(context, theme);
    }
    const now = context.currentTime;
    playing.layers.forEach((gain, layer) => gain.gain.setTargetAtTime(wanted.layers[layer] ?? 0, now, 0.6));
    musicOut.gain.setTargetAtTime(wanted.level, now, 0.4);
    wall.frequency.setTargetAtTime(wanted.muffled ? MUFFLED_HZ : OPEN_HZ, now, 0.12);
  }

  /** Pone una escena hasta que se llame a lo que devuelve. Vale la última que se puso. */
  function enter(next: Scene<K>) {
    const entry = { scene: next };
    scenes.push(entry);
    clearTimeout(leaving);
    tune();
    return {
      change(other: Scene<K>) {
        entry.scene = other;
        if (scenes.at(-1) === entry) tune();
      },
      leave() {
        scenes.splice(scenes.indexOf(entry), 1);
        clearTimeout(leaving);
        leaving = setTimeout(tune, AWAY_MS);
      },
    };
  }

  // ----------------------------------------------------------------------------------------------------- los efectos
  function play(name: Effect, options: PlayOptions = {}, until = performance.now() + (effects ? WAKING_MS : LOADING_MS)) {
    asked++;
    const { rate = 1, gain = 1, pan = 0, delay = 0, far = false, alert = false, duck = 0 } = options;
    if (!opening || !soundSettings().effects || (document.hidden && !alert)) return;
    if (!context || !effects || (context.state !== "running" && !alert)) {
      late = { name, options, until };
      return;
    }
    // Con la pestaña escondida el audio descansa, pero lo que se está esperando lo despierta.
    if (alert) void context.resume();
    const now = context.currentTime;
    const takes = kit.takes[name];
    const before = last.get(name);
    if (voices >= VOICES || (!delay && before && now - before.at < TWICE)) return;
    let take = Math.floor(Math.random() * takes.length);
    if (take === before?.take) take = (take + 1) % takes.length;
    last.set(name, { at: now, take });

    const [begin, seconds] = takes[take];
    const source = new AudioBufferSourceNode(context, { buffer: effects.buffer, playbackRate: rate });
    let out: AudioNode = source;
    if (far) out = out.connect(new BiquadFilterNode(context, { type: "lowpass", frequency: 900 }));
    if (pan) out = out.connect(new StereoPannerNode(context, { pan }));
    if (gain !== 1) out = out.connect(new GainNode(context, { gain }));
    out.connect(alert ? effectsOut : seenOut);
    voices++;
    source.onended = () => {
      voices--;
      out.disconnect();
      rest();
    };
    source.start(now + delay, begin + effects.shift, seconds);
    if (duck) {
      // Lo que otro efecto pidió para antes sigue en pie.
      ducked.gain.cancelScheduledValues(now + delay);
      ducked.gain.setTargetAtTime(0.22, now + delay, 0.04);
      ducked.gain.setTargetAtTime(1, now + delay + duck, 0.7);
    }
  }

  function catchUp() {
    if (!late) return;
    const { name, options, until } = late;
    late = null;
    if (performance.now() < until) play(name, options, until);
  }

  // ------------------------------------------------------------------------------------------------------ la página
  async function openAudio() {
    const { audioSession, userAgentData } = navigator as Navigator & { audioSession?: { type: string }; userAgentData?: { mobile: boolean } };
    // En un iPhone respeta el botón de silencio y no corta la música que ya estaba sonando.
    if (audioSession) audioSession.type = "ambient";
    // En una computadora, Chromium detiene la página mientras el sistema contesta por dónde va a sonar, y la primera
    // vez tarda hasta dos segundos. Un <audio> lo pregunta sin detenerla y deja lista la respuesta. Los demás no lo
    // necesitan, y Safari solo abre el audio dentro del gesto, sin esperar nada antes.
    if (userAgentData && !userAgentData.mobile) {
      const silence = new Audio(SILENCE);
      silence.muted = true;
      await silence.play().catch(() => {});
    }
    context = new AudioContext();
    const out = new GainNode(context, { gain: 1 / LOUDEST });
    out.connect(new WaveShaperNode(context, { curve: bent() })).connect(context.destination);
    effectsOut = new GainNode(context, { gain: EFFECTS_LEVEL });
    seenOut = new GainNode(context, { gain: document.hidden ? 0 : 1 });
    seenOut.connect(effectsOut).connect(out);
    musicOut = new GainNode(context, { gain: scene().level });
    wall = new BiquadFilterNode(context, { type: "lowpass", frequency: OPEN_HZ, Q: 0.5 });
    ducked = new GainNode(context);
    musicOut.connect(wall).connect(ducked).connect(out);
    context.addEventListener("statechange", () => {
      tune();
      catchUp();
    });
    rest();
    return context;
  }

  function wake() {
    const { music, effects: hits } = soundSettings();
    if (!music && !hits) return;
    // Abierto sin un gesto se queda mudo, y el navegador lo avisa en la consola.
    if (!opening && navigator.userActivation && !navigator.userActivation.isActive) return;
    opening ??= openAudio();
    if (context && context.state !== "running" && !document.hidden) void context.resume();
    if (hits) void openEffects(opening);
    if (music && playing?.theme !== scene().theme) tune();
  }

  /** Nadie oye: la pestaña está escondida, o quitaron la música y los efectos. */
  function unheard() {
    const { music, effects: hits } = soundSettings();
    return document.hidden || (!music && !hits);
  }

  /** El audio descansa cuando nadie oye y ya no queda nada sonando. */
  function rest() {
    if (unheard()) setTimeout(() => { if (unheard() && voices === 0) void context?.suspend(); }, RESTING_MS);
  }

  /** Cambió si alguien oye. */
  function settle() {
    if (unheard()) rest();
    else void context?.resume();
  }

  function onVisibility() {
    if (!context) return;
    tune();
    seenOut.gain.setTargetAtTime(document.hidden ? 0 : 1, context.currentTime, 0.05);
    settle();
  }

  /** Un botón o un enlace suena al usarlo, salvo que lo que hizo ya tenga su propio efecto. Se mira antes de que la
      página atienda el clic, que puede dejarlo esperando una respuesta. */
  function onClick(event: MouseEvent) {
    const target = event.target instanceof Element ? event.target.closest("button, a[href], summary") : null;
    if (!target || target.closest(".ui-board") || target.getAttribute("aria-disabled") === "true") return;
    const before = asked;
    setTimeout(() => { if (asked === before) play("tap" as Effect); });
  }

  function onChange(event: Event) {
    if (event.target instanceof HTMLSelectElement || (event.target instanceof HTMLInputElement && event.target.type === "radio")) play("on" as Effect);
  }

  /** Empieza a atender a la página. Devuelve cómo dejar de hacerlo. */
  function listen() {
    const settingsChanged = () => {
      wake();
      // También calla lo que ya estaba sonando.
      if (context) effectsOut.gain.setTargetAtTime(soundSettings().effects ? EFFECTS_LEVEL : 0, context.currentTime, 0.02);
      tune();
      settle();
    };
    GESTURES.forEach(type => window.addEventListener(type, wake, { capture: true, passive: true }));
    document.addEventListener("click", onClick, true);
    document.addEventListener("change", onChange);
    document.addEventListener("visibilitychange", onVisibility);
    const unwatch = watchSoundSettings(settingsChanged);
    answerCues(name => play(name satisfies SharedCue as Effect));
    return () => {
      GESTURES.forEach(type => window.removeEventListener(type, wake, { capture: true }));
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("change", onChange);
      document.removeEventListener("visibilitychange", onVisibility);
      unwatch();
      answerCues(null);
    };
  }

  return { play, enter, listen };
}

export type Sound<K extends SoundKit = SoundKit> = ReturnType<typeof createSound<K>>;

/** La curva de la salida: igual hasta `BEND` y de ahí cada vez más plana, sin pasar de 1. */
export function bent() {
  const middle = 4_096;
  return Float32Array.from({ length: 2 * middle + 1 }, (_, i) => {
    const level = (i / middle - 1) * LOUDEST;
    const over = Math.abs(level) - BEND;
    return over <= 0 ? level : Math.sign(level) * (BEND + (1 - BEND) * Math.tanh(over / (1 - BEND)));
  });
}

/** El primer sonido de un archivo es su marca. Un formato la entrega unos milisegundos antes o después. */
export function findMark(buffer: Pick<AudioBuffer, "getChannelData" | "sampleRate">, expected: number) {
  const samples = buffer.getChannelData(0);
  const end = Math.min(samples.length, Math.round(0.3 * buffer.sampleRate));
  for (let i = 0; i < end; i++) if (Math.abs(samples[i]) > 0.3) return i / buffer.sampleRate;
  return expected;
}
