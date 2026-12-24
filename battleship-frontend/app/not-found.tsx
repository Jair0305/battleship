import type { Metadata } from "next";
import { MessagePage } from "./components/MessagePage";
import { ButtonLink } from "./components/ui";

export const metadata: Metadata = { title: "Página no encontrada" };

export default function NotFound() {
  return (
    <MessagePage title="Esta página no existe" text="Revisa el enlace o vuelve al inicio.">
      <ButtonLink variant="primary" href="/">Ir al inicio</ButtonLink>
    </MessagePage>
  );
}
