import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Sample } from "./Sample";
import "../styles/nightly.css";
import "./sistema.css";

export const metadata: Metadata = { title: "Sistema visual" };

/** Todas las piezas en todos sus estados. Es para quien construye: en producción no existe. */
export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return <Sample />;
}
