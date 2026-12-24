"use client";

import { useEffect } from "react";
import { GameButton, gameButtonClassName } from "./components/nightly/primitives";
import { Page } from "./components/Page";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <Page>
      <div className="notice-page" role="alert">
      <h1 className="font-display text-3xl leading-tight">Algo falló en esta página</h1>
      <p className="text-night-muted">Inténtalo de nuevo. Si estabas en una partida, sigue en su mesa.</p>
      <div className="flex flex-wrap gap-2">
        <GameButton onClick={() => retry()}>Intentar de nuevo</GameButton>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full load, so nothing broken is left */}
        <a href="/" className={gameButtonClassName("secondary")}>Ir al inicio</a>
      </div>
      </div>
    </Page>
  );
}
