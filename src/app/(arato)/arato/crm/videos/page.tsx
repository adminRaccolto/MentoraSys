import type { Metadata } from "next";
import Link from "next/link";
import { temasDemonstracao } from "@/lib/arato/demonstracao";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { prisma } from "@/lib/prisma";
import { EditorVideo } from "./editor-video";

export const metadata: Metadata = { title: "Catálogo de vídeos" };

export default async function CatalogoDeVideos() {
  const empresa = await exigirAcessoArato();
  const videos = await prisma.aratoVideoDemonstracao.findMany({
    where: { empresa_id: empresa.id }, select: { topico: true, url: true },
  });
  const urls = new Map(videos.map(item => [item.topico, item.url]));

  return (
    <>
      <nav aria-label="Acessos ao catálogo" className="flex flex-wrap gap-4 text-sm text-[#194b76]">
        <Link href="/arato/crm" className="underline">CRM</Link>
        <Link href="/arato/crm/agenda" className="underline">Agenda de demonstrações</Link>
        <Link href="/arato-demonstracao" className="underline">Ver página de vídeos para leads</Link>
      </nav>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight">Catálogo de vídeos</h1>
      <p className="mt-2 max-w-2xl text-sm text-[#496278]">Cadastre o link HTTPS após gravar cada vídeo. Os links salvos ficam disponíveis na página de demonstração para quem receber o endereço.</p>
      <div className="mt-5 grid gap-3 md:grid-cols-2">
        {temasDemonstracao.map(item => {
          const url = urls.get(item.id) ?? "";
          return <EditorVideo key={JSON.stringify([item.id, url])} tema={item.id} nome={item.nome} atual={url} />;
        })}
      </div>
    </>
  );
}
