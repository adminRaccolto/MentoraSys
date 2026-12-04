import { revalidatePath } from "next/cache";
import { z } from "zod";
import { temasDemonstracao } from "@/lib/arato/demonstracao";
import { urlDemonstracao } from "@/lib/arato/demonstracao-validacao";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { lerDadosArato } from "@/lib/arato/requisicao";
import { prisma } from "@/lib/prisma";

const video = z.object({
  tema: z.enum(temasDemonstracao.map(item => item.id)),
  url: z.union([urlDemonstracao, z.literal("")]),
});

export async function PUT(request: Request) {
  const empresa = await exigirAcessoArato();
  const entrada = await lerDadosArato(request, 2300);
  if (entrada.erro) return entrada.erro;
  const analisada = video.safeParse(entrada.dados);
  if (!analisada.success) return Response.json({ erro: "Escolha o tema e informe um link HTTPS válido." }, { status: 422 });

  const { tema, url } = analisada.data;
  const chave = { empresa_id: empresa.id, topico: tema };
  if (url) {
    await prisma.aratoVideoDemonstracao.upsert({
      where: { empresa_id_topico: chave }, update: { url }, create: { ...chave, url },
    });
  } else {
    await prisma.aratoVideoDemonstracao.deleteMany({ where: chave });
  }
  revalidatePath("/arato/crm/videos");
  revalidatePath("/arato-demonstracao");
  return Response.json({ ok: true });
}
