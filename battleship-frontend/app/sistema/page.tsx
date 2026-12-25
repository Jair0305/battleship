import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = { title: "Sistema visual" };

/**
 * Todas las piezas en todos sus estados. Es para quien construye: en producción no existe.
 * La muestra se importa adentro de la condición para que la compilación tampoco lleve su código ni sus estilos.
 */
export default async function Page() {
  if (process.env.NODE_ENV !== "production") {
    const { Sample } = await import("./Sample");
    return <Sample />;
  }
  notFound();
}
