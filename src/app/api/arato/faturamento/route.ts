import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { esquemaMensalidadeArato, formatarCompetenciaArato } from "@/lib/arato/faturamento";
import { lerDadosArato } from "@/lib/arato/requisicao";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  const empresa = await exigirAcessoArato();
  const entrada = await lerDadosArato(request, 4096);
  if (entrada.erro) return entrada.erro;

  const resultado = esquemaMensalidadeArato.safeParse(entrada.dados);
  if (!resultado.success) return Response.json({ erro: "Confira o contrato, a competência e o vencimento." }, { status: 422 });

  const { contrato_id, competencia, vencimento } = resultado.data;
  const contrato = await prisma.aratoContrato.findFirst({
    where: { id: contrato_id, empresa_id: empresa.id },
    select: {
      assinado_em: true,
      proposta: {
        select: { total_mensal: true, oportunidade: { select: { nome: true, fazenda: true } } },
      },
    },
  });
  if (!contrato) return Response.json({ erro: "Contrato não encontrado." }, { status: 404 });
  if (!contrato.assinado_em || contrato.proposta.total_mensal.lte(0)) {
    return Response.json({ erro: "Escolha um contrato assinado com mensalidade acima de zero." }, { status: 422 });
  }

  const { proposta } = contrato;
  const escopo = { empresa_id: empresa.id, contrato_id, competencia };
  const dataVencimento = new Date(`${vencimento}T00:00:00Z`);
  const id = randomUUID();
  const inseridos = await prisma.aratoTituloFinanceiro.createMany({
    data: {
      ...escopo,
      id,
      tipo: "RECEBER",
      descricao: `Mensalidade Arato · ${formatarCompetenciaArato(competencia)}`,
      contraparte: (proposta.oportunidade.fazenda || proposta.oportunidade.nome).slice(0, 150),
      valor: proposta.total_mensal,
      vencimento: dataVencimento,
    },
    skipDuplicates: true,
  });
  if (inseridos.count === 0) {
    const existente = await prisma.aratoTituloFinanceiro.findFirst({
      where: escopo,
      select: { id: true, vencimento: true },
    });
    if (!existente || existente.vencimento.getTime() !== dataVencimento.getTime()) {
      return Response.json({ erro: "Já há uma mensalidade para esta competência. Consulte o lançamento existente." }, { status: 409 });
    }
    return Response.json({ ok: true, id: existente.id });
  }

  revalidatePath("/arato/faturamento");
  revalidatePath("/arato/financeiro");
  return Response.json({ ok: true, id }, { status: 201 });
}
