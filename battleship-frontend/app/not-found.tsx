import type { Metadata } from "next";
import Link from "next/link";
import { gameButtonClassName } from "./components/nightly/primitives";
import { Page } from "./components/Page";

export const metadata: Metadata = { title: "Página no encontrada" };

export default function NotFound() {
  return (
    <Page className="notice-page">
      <h1 className="font-display text-3xl leading-tight">Esta página no existe</h1>
      <p className="text-night-muted">Revisa el enlace o vuelve al inicio.</p>
      <Link href="/" className={gameButtonClassName()}>Ir al inicio</Link>
    </Page>
  );
}
