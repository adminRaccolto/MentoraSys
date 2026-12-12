import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { idLeadArato } from "@/lib/arato/demonstracao-validacao";
import { prisma } from "@/lib/prisma";
import FormularioAcompanhamento from "./formulario";

export default async function AcompanhamentoLead({ params }: { params: Promise<{ id: string }> }) {
  const empresa = await exigirAcessoArato();
  const id = idLeadArato.safeParse((await params).id);
  if (!id.success) notFound();
  const [lead, membros] = await Promise.all([
    prisma.aratoOportunidade.findFirst({ where: { id: id.data, empresa_id: empresa.id } }),
    prisma.membroEmpresa.findMany({
      where: { empresa_id: empresa.id, ativo: true },
      orderBy: { usuario: { nome: "asc" } },
      select: { usuario: { select: { id: true, nome: true } } },
    }),
  ]);
  if (!lead) notFound();

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/arato/crm" className="text-sm underline">Voltar ao CRM</Link>
      <h1 className="mt-3 text-3xl font-semibold">{lead.nome}</h1>
      <p className="mt-1 text-sm text-[#496278]">{[lead.fazenda, lead.email, lead.telefone].filter(Boolean).join(" · ")}</p>
      <FormularioAcompanhamento equipe={membros.map(item => item.usuario)} inicial={{
        id: lead.id, versao: lead.acompanhamento_em?.toISOString() ?? null,
        responsavel_id: lead.responsavel_id ?? "", proxima_acao: lead.proxima_acao ?? "",
        proxima_acao_em: lead.proxima_acao_em?.toISOString().slice(0, 10) ?? "", notas_comerciais: lead.notas_comerciais ?? "",
      }} />
    </div>
  );
}
