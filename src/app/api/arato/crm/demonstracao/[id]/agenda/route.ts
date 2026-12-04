import { conviteDemonstracao } from "@/lib/arato/convite-demonstracao";
import { nomesModalidadesDemonstracao } from "@/lib/arato/demonstracao";
import { idLeadArato } from "@/lib/arato/demonstracao-validacao";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { prisma } from "@/lib/prisma";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const empresa = await exigirAcessoArato();
  const { id } = await params;
  if (!idLeadArato.safeParse(id).success) return new Response(null, { status: 404 });
  const agenda = await prisma.aratoDemonstracao.findUnique({
    where: { empresa_id_oportunidade_id: { empresa_id: empresa.id, oportunidade_id: id } },
    include: { oportunidade: { select: { nome: true } } },
  });
  if (!agenda?.inicio || !agenda.modalidade || !agenda.duracao_minutos) {
    return new Response(null, { status: 404 });
  }

  const video = agenda.modalidade === "IA" ? await prisma.aratoVideoDemonstracao.findUnique({
    where: { empresa_id_topico: { empresa_id: empresa.id, topico: "geral" } },
    select: { url: true },
  }) : null;
  const descricao = [nomesModalidadesDemonstracao[agenda.modalidade], agenda.implantador, agenda.link_reuniao ?? video?.url]
    .filter(Boolean).join("\n");
  return new Response(conviteDemonstracao({
    id,
    inicio: agenda.inicio,
    duracao: agenda.duracao_minutos,
    atualizado: agenda.atualizado_em,
    titulo: `Demonstração Arato · ${agenda.oportunidade.nome}`,
    descricao,
  }), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="demonstracao-arato.ics"',
      "Cache-Control": "private, no-store",
    },
  });
}
