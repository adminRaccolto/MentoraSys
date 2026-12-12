import { revalidatePath } from "next/cache";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { esquemaBaixaArato, hojeCuiaba } from "@/lib/arato/financeiro";
import { lerDadosArato } from "@/lib/arato/requisicao";
import { prisma } from "@/lib/prisma";

export async function POST(req: Request) {
  const empresa = await exigirAcessoArato();
  const entrada = await lerDadosArato(req, 2048);
  if (entrada.erro) return entrada.erro;
  const dados = esquemaBaixaArato.safeParse(entrada.dados);
  if (!dados.success || dados.data.data > hojeCuiaba()) {
    return Response.json({ erro: "Confira a conta, a forma e a data da baixa." }, { status: 422 });
  }
  const d = dados.data;
  const escopo = { empresa_id: empresa.id, id: d.id };
  try {
    const erro = await prisma.$transaction(async tx => {
      const titulo = await tx.aratoTituloFinanceiro.findFirst({ where: escopo });
      if (!titulo || titulo.baixado_em || titulo.atualizado_em.toISOString() !== d.versao) return "O título já foi baixado ou alterado. Atualize a página.";
      if (titulo.fatura_cartao_id || titulo.stripe_solicitado_em || titulo.asaas_solicitado_em || titulo.asaas_pagamento_id) {
        return "A baixa deste título é controlada pela fatura do cartão ou pela integração de cobrança.";
      }
      if (titulo.repasse_origem_id) {
        const origem = await tx.aratoTituloFinanceiro.findFirst({
          where: { empresa_id: empresa.id, id: titulo.repasse_origem_id },
          select: { baixado_em: true, stripe_status: true },
        });
        if (!origem?.baixado_em || ["revisar_pagamento", "cancelada"].includes(origem.stripe_status ?? "")) {
          return "Resolva a revisão da mensalidade de origem antes de pagar o repasse.";
        }
      }
      const conta = await tx.aratoContaFinanceira.findFirst({ where: { empresa_id: empresa.id, id: d.conta_id, ativo: true } });
      if (!conta) return "Selecione uma conta financeira ativa.";
      const baixa = await tx.aratoTituloFinanceiro.updateMany({
        where: { ...escopo, atualizado_em: new Date(d.versao), baixado_em: null },
        data: { baixado_em: new Date(`${d.data}T00:00:00Z`), conta_financeira_id: conta.id, forma_baixa: d.forma, baixa_usuario_id: empresa.usuarioId },
      });
      return baixa.count ? null : "O título mudou. Reabra antes de baixar.";
    }, { isolationLevel: "Serializable" });
    if (erro) return Response.json({ erro }, { status: 409 });
  } catch {
    return Response.json({ erro: "Não foi possível confirmar a baixa. Atualize a página antes de repetir." }, { status: 409 });
  }
  revalidatePath("/arato/financeiro");
  revalidatePath("/arato/financeiro/cadastros");
  revalidatePath("/arato/faturamento");
  return Response.json({ ok: true });
}

export async function DELETE(req: Request) {
  const empresa = await exigirAcessoArato();
  const entrada = await lerDadosArato(req, 2048);
  if (entrada.erro) return entrada.erro;
  const dados = esquemaBaixaArato.pick({ id: true, versao: true }).safeParse(entrada.dados);
  if (!dados.success) return Response.json({ erro: "Selecione o título original." }, { status: 422 });
  const d = dados.data;
  try {
    const erro = await prisma.$transaction(async tx => {
      const titulo = await tx.aratoTituloFinanceiro.findFirst({
        where: { empresa_id: empresa.id, id: d.id, baixado_em: { not: null }, fatura_cartao_id: null,
          stripe_solicitado_em: null, stripe_fatura_id: null, asaas_solicitado_em: null, asaas_pagamento_id: null,
          atualizado_em: new Date(d.versao) },
      });
      if (!titulo) return "A baixa foi alterada ou é controlada por uma integração.";
      const repassePago = await tx.aratoTituloFinanceiro.findFirst({
        where: { empresa_id: empresa.id, repasse_origem_id: titulo.id, baixado_em: { not: null } }, select: { id: true },
      });
      if (repassePago) return "Há um repasse já pago. Revise o repasse antes de estornar o recebimento.";
      const removida = await tx.aratoTituloFinanceiro.updateMany({
        where: { empresa_id: empresa.id, id: titulo.id, atualizado_em: new Date(d.versao) },
        data: { baixado_em: null, forma_baixa: null, baixa_usuario_id: null },
      });
      return removida.count ? null : "A baixa mudou. Atualize a página antes de repetir.";
    }, { isolationLevel: "Serializable" });
    if (erro) return Response.json({ erro }, { status: 409 });
  } catch {
    return Response.json({ erro: "Não foi possível confirmar o estorno. Atualize a página antes de repetir." }, { status: 409 });
  }
  revalidatePath("/arato/financeiro");
  revalidatePath("/arato/financeiro/cadastros");
  revalidatePath("/arato/faturamento");
  return Response.json({ ok: true });
}
