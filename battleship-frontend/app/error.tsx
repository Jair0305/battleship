"use client";

import { useEffect } from "react";
import { MessagePage } from "./components/MessagePage";
import { Button, ButtonLink } from "./components/ui";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <MessagePage urgent title="Algo falló en esta página" text="Inténtalo de nuevo. Si estabas en una partida, sigue en su mesa.">
      <Button variant="primary" onClick={() => retry()}>Intentar de nuevo</Button>
      <ButtonLink
        href="/"
        prefetch={false}
        onClick={(event) => {
          event.preventDefault();
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load, so nothing broken is left
          window.location.assign("/");
        }}
      >
        Ir al inicio
      </ButtonLink>
    </MessagePage>
  );
}
