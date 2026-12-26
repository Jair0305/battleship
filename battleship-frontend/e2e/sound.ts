import { expect, type Page } from "@playwright/test";
import type { SoundKit } from "../app/components/ui/sound/engine";
import { KIT } from "../app/sound/kit";

type Effect = keyof typeof KIT.takes;

interface Started {
  at: number;
  offset: number;
  loop: boolean;
  ended: boolean;
}

interface Heard {
  started: Started[];
  /** Listens to all that comes out of the page. */
  meter: AnalyserNode | null;
}

declare global {
  interface Window { heard: Heard }
}

const takes = Object.entries((KIT as SoundKit).takes).flatMap(([name, spans]) => spans.map(([start]) => ({ name: name as Effect, start })));

/** Notes every sound that a page starts and measures what comes out of it. Before its first address. */
export async function listenTo(page: Page) {
  await page.addInitScript(() => {
    const heard: Heard = { started: [], meter: null };
    window.heard = heard;
    const { start } = AudioBufferSourceNode.prototype;
    AudioBufferSourceNode.prototype.start = function (when = 0, offset = 0, ...rest) {
      const one = { at: performance.now(), offset, loop: this.loop, ended: false };
      heard.started.push(one);
      this.addEventListener("ended", () => { one.ended = true; });
      start.call(this, when, offset, ...rest);
    };
    const { connect } = AudioNode.prototype;
    AudioNode.prototype.connect = function (this: AudioNode, to: AudioNode | AudioParam, ...rest: number[]) {
      if (to instanceof AudioDestinationNode) {
        heard.meter ??= new AnalyserNode(to.context, { fftSize: 16_384 });
        Reflect.apply(connect, this, [heard.meter]);
      }
      return Reflect.apply(connect, this, [to, ...rest]);
    } as typeof connect;
  });
}

/** The effects that started since the last time that somebody asked. */
export async function effectsOf(page: Page): Promise<Effect[]> {
  const started = await page.evaluate(() => {
    const effects = window.heard.started.filter((one) => !one.loop);
    window.heard.started = window.heard.started.filter((one) => one.loop);
    return effects;
  });
  return started.map(({ offset }) => {
    const nearest = takes.reduce((best, take) => Math.abs(take.start - offset) < Math.abs(best.start - offset) ? take : best);
    expect(Math.abs(nearest.start - offset), "a sound starts where one of the takes does").toBeLessThan(0.03);
    return nearest.name;
  });
}

/** Waits until all of these started, whatever else sounds, and forgets everything up to then. */
export async function expectEffects(page: Page, ...wanted: (Effect | RegExp)[]) {
  const known: Effect[] = [];
  await expect.poll(async () => {
    known.push(...await effectsOf(page));
    return wanted.filter((one) => !known.some((name) => typeof one === "string" ? name === one : one.test(name))).map(String);
  }, { message: "These never sounded" }).toEqual([]);
  return known;
}

/** How many layers of music are playing. */
export const layers = (page: Page) => page.evaluate(() => window.heard.started.filter((one) => one.loop && !one.ended).length);

/** How loud the page is right now, from 0 to 1. */
export const loudness = (page: Page) => page.evaluate(() => {
  const { meter } = window.heard;
  if (!meter) return 0;
  const samples = new Float32Array(meter.fftSize);
  meter.getFloatTimeDomainData(samples);
  return Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length);
});

/** Playwright always sees a page as visible, so this is what the browser says when somebody goes to another tab. */
export async function lookAway(page: Page, away: boolean) {
  await page.evaluate((hidden) => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => hidden ? "hidden" : "visible" });
    document.dispatchEvent(new Event("visibilitychange"));
  }, away);
}
