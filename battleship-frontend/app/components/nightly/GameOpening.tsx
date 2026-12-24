/**
 * The Nightly Games opening: two eyes wake up, wink and stretch into the logo (4.6 s).
 *
 * It plays once per tab, when someone opens the game. A click, a tap or any key skips it. When the video can't play
 * (an iPhone saving battery, a slow connection, reduced motion) the still logo takes its place for a moment.
 *
 * The videos live in public/opening. To change the opening, replace those three files. They are silent and labelled
 * sRGB: without that label Chrome and Safari show the video's black darker than the page's, and its edges can be seen.
 */
interface OpeningOptions {
  folder: string;
  /** Paths that never show it: a match someone opened from a link must not start covered. */
  liveMatch: string;
  skip: string;
}

/**
 * Runs in the browser as an inline script, before the page is painted, so the game never flashes first.
 * The server sends the source of this function: it can't use anything declared outside of it.
 */
function playOpening({ folder, liveMatch, skip }: OpeningOptions) {
  const key = "nightly-opening";
  try {
    // "off" in localStorage turns it off for good; the browser tests use it.
    if (localStorage.getItem(key) === "off" || sessionStorage.getItem(key)) return;
  } catch {
    // Without storage it simply plays on every visit.
  }
  if (new RegExp(liveMatch).test(location.pathname)) return;

  const cover = document.createElement("div");
  cover.id = "nightly-opening";
  cover.style.cssText = "position:fixed;inset:0;z-index:2147483000;background:#0a0a0a;cursor:pointer;touch-action:none;transition:opacity .35s ease";

  const fill = "position:absolute;inset:0;width:100%;height:100%;object-fit:contain;";
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.disablePictureInPicture = true;
  video.setAttribute("aria-hidden", "true");
  video.style.cssText = fill;

  const logo = document.createElement("img");
  logo.alt = "Nightly Games";
  logo.src = `${folder}/nightly-games.svg`;
  logo.style.cssText = "position:absolute;inset:0;margin:auto;width:min(72vw,720px);opacity:0;transition:opacity .3s ease";

  const button = document.createElement("button");
  button.type = "button";
  button.textContent = skip;
  button.style.cssText = "position:absolute;right:max(12px,env(safe-area-inset-right));bottom:max(12px,env(safe-area-inset-bottom));min-width:44px;min-height:44px;padding:0 16px;border:0;background:none;color:#f2f2f2;font:500 15px/1 var(--font-geist,system-ui),system-ui,sans-serif;cursor:pointer;opacity:0;transition:opacity .4s ease";

  cover.append(video, logo, button);
  document.documentElement.append(cover);

  let playing = false;
  let left = false;
  const timers: number[] = [];
  const after = (ms: number, run: () => void) => timers.push(window.setTimeout(run, ms));

  const leave = () => {
    if (left) return;
    left = true;
    timers.forEach(clearTimeout);
    window.removeEventListener("keydown", onKey, true);
    cover.style.opacity = "0";
    window.setTimeout(() => {
      cover.remove();
      video.pause();
      URL.revokeObjectURL(video.src);
    }, 380);
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.key === "Shift") return;
    // The key only skips the opening; it must not also press something behind it.
    event.preventDefault();
    event.stopPropagation();
    leave();
  };
  const stillLogo = () => {
    if (playing || left) return;
    playing = true;
    video.remove();
    logo.style.opacity = "1";
    after(1500, leave);
  };

  const start = () => {
    try {
      sessionStorage.setItem(key, "1");
    } catch {
      // Same as above.
    }
    after(400, () => { button.style.opacity = ".75"; });
    after(9000, leave);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return stillLogo();
    after(2500, stillLogo);
    video.onplaying = () => { playing = true; };
    video.onended = leave;
    video.onerror = stillLogo;
    // Downloaded whole first: iPhones refuse a video address that can't serve it in pieces.
    const file = matchMedia("(orientation: portrait)").matches ? "nightly-games-vertical.mp4" : "nightly-games.mp4";
    fetch(`${folder}/${file}`)
      .then((response) => (response.ok ? response.blob() : Promise.reject(new Error(String(response.status)))))
      .then((film) => {
        if (playing || left) return undefined;
        video.src = URL.createObjectURL(film);
        return video.play();
      })
      .catch(stillLogo);
  };

  cover.addEventListener("click", leave);
  cover.addEventListener("wheel", (event) => event.preventDefault(), { passive: false });
  window.addEventListener("keydown", onKey, true);
  // Opened in a background tab: wait until someone is looking.
  if (document.hidden) document.addEventListener("visibilitychange", start, { once: true });
  else start();
}

export function GameOpening({ liveMatch }: { liveMatch: string }) {
  const options: OpeningOptions = { folder: "/opening", liveMatch, skip: "Saltar" };
  return <script dangerouslySetInnerHTML={{ __html: `(${playOpening.toString()})(${JSON.stringify(options)})` }} />;
}
