"use client";

/* eslint-disable @next/next/no-img-element -- El logo es un SVG con medidas fijas; next/image no lo optimiza. */
import { useLayoutEffect } from "react";
import { cx } from "./cx";

const SEEN = "ui-intro-seen";
/** Si el video no arranca en este tiempo, se queda el logo. */
const PATIENCE = 1500;

/**
 * Decide si toca animar y, si toca, tapa el logo hasta que la animación termine en él.
 * Se escribe como texto dentro de la página para que corra antes de pintar, así que solo puede usar sus argumentos.
 */
function playIntro(seenKey: string, patience: number) {
  const root = document.querySelector<HTMLElement>(".ui-intro");
  const logo = root?.querySelector("img");
  const video = root?.querySelector("video");
  if (!root || !logo || !video || root.dataset.intro) return;
  // Una entrada oculta, porque ya hay sesión, ni descarga el video ni lo da por visto.
  if (!root.getClientRects().length || getComputedStyle(root).visibility === "hidden") return;

  let seen = false;
  try {
    seen = Boolean(sessionStorage.getItem(seenKey));
  } catch {
    // Sin almacenamiento no hay forma de saber si ya se vio.
  }
  let timer = 0;
  const showLogo = () => {
    clearTimeout(timer);
    root.dataset.intro = "logo";
    video.pause();
  };
  // Un logo que ya se ve no se quita. Con movimiento reducido, el CSS lo muestra desde el principio.
  if (seen || getComputedStyle(logo).opacity !== "0") return showLogo();

  const wait = () => {
    clearTimeout(timer);
    timer = window.setTimeout(showLogo, patience);
  };
  video.addEventListener("waiting", wait);
  video.addEventListener("playing", () => {
    clearTimeout(timer);
    try {
      sessionStorage.setItem(seenKey, "1");
    } catch {
      // Da igual: se verá otra vez.
    }
  });
  video.addEventListener("ended", showLogo);
  video.addEventListener("error", showLogo);

  root.dataset.intro = "video";
  video.muted = true;
  wait();
  video.play().catch(showLogo);
}

const START = `(${playIntro})(${JSON.stringify(SEEN)},${PATIENCE})`;

/**
 * La animación de Diego, una vez por sesión. Mide lo mismo con video y con logo, así que nada se mueve.
 * Con movimiento reducido, sin JavaScript, si el video falla o si ya se vio, queda el logo.
 */
export function Intro({ className }: { className?: string }) {
  // Al llegar desde otra página de la app el script no corre; aquí se hace lo mismo antes de pintar.
  useLayoutEffect(() => playIntro(SEEN, PATIENCE), []);

  return (
    <div className={cx("ui-intro", className)} suppressHydrationWarning>
      <img src="/brand/logo.svg" alt="NightlyGames" width={1663} height={260} fetchPriority="high" />
      <video src="/brand/intro.mp4" width={1920} height={1080} muted playsInline preload="none" disablePictureInPicture disableRemotePlayback aria-hidden="true" tabIndex={-1} />
      <script
        type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: START }}
      />
    </div>
  );
}
