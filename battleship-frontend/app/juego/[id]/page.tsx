import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TableScreen } from "../../components/battleship/TableScreen";

export const metadata: Metadata = {
  title: "Mesa",
  description: "Entra a esta mesa de Battleship para jugar o ver la partida.",
};

export default async function TablePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const mesaId = Number(id);
  if (!/^\d+$/.test(id) || !Number.isSafeInteger(mesaId)) notFound();
  return <TableScreen key={mesaId} mesaId={mesaId} />;
}
