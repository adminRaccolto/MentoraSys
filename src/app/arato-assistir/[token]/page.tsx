import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { identificarAcesso } from "@/lib/arato/acesso-video";
import { prisma } from "@/lib/prisma";
import { PlayerApresentacao } from "./player";

export const metadata: Metadata = {
  title: "Demonstração do Arato",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function AssistirApresentacao({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const id = identificarAcesso(token);
  if (!id || !await prisma.aratoVideoAcesso.findUnique({ where: { id }, select: { id: true } })) notFound();

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 px-5 py-12">
      <h1 className="text-3xl font-bold">Conheça o Arato</h1>
      <p>Assista à apresentação do sistema de gestão da fazenda. Você pode voltar sempre pelo link do e-mail.</p>
      <PlayerApresentacao token={token} />
      <p className="text-sm">Registramos os trechos reproduzidos neste link para acompanhar sua demonstração.</p>
      <a className="inline-block rounded-lg bg-[#194b76] px-4 py-3 text-white" href="https://web.arato.agr.br/cadastro?fluxo=teste">
        Começar teste de 14 dias
      </a>
    </main>
  );
}
