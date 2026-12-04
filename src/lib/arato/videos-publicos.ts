import "server-only";

import { temasDemonstracao } from "@/lib/arato/demonstracao";
import { buscarEmpresaArato } from "@/lib/arato/empresa";
import { prisma } from "@/lib/prisma";

export async function videosPublicosArato() {
  const empresa = await buscarEmpresaArato();
  if (!empresa) return [];
  const videos = await prisma.aratoVideoDemonstracao.findMany({
    where: { empresa_id: empresa.id }, select: { topico: true, url: true },
  });
  const urls = new Map(videos.map(item => [item.topico, item.url]));
  return temasDemonstracao.flatMap(tema => {
    const url = urls.get(tema.id);
    return url ? [{ ...tema, url }] : [];
  });
}
