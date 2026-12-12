import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { esquemaTituloArato, faturaCartaoArato, parcelasArato } from "@/lib/arato/financeiro";
import { lerDadosArato } from "@/lib/arato/requisicao";
import { prisma } from "@/lib/prisma";

class ConflitoTitulo extends Error {}

export async function PUT(request: Request) {
  const empresa = await exigirAcessoArato();
  const entrada = await lerDadosArato(request, 8192);
  if (entrada.erro) return entrada.erro;
  if (entrada.dados && typeof entrada.dados === "object" && "baixado_em" in entrada.dados) {
    return Response.json({ erro: "Recarregue o Financeiro e registre o pagamento ou recebimento pela ação de baixa da linha." }, { status: 409 });
  }
  const resultado = esquemaTituloArato.safeParse(entrada.dados);
  if (!resultado.success) {
    const erro = resultado.error.issues.find(item => item.code === "custom")?.message;
    return Response.json({ erro: erro ?? "Confira a descrição, o valor e as datas." }, { status: 422 });
  }

  const titulo = resultado.data;
  const escopo = { id: titulo.id, empresa_id: empresa.id };
  try {
    await prisma.$transaction(async tx => {
      const atual = await tx.aratoTituloFinanceiro.findFirst({ where: escopo, include: { fatura_originada: { select: { id: true } } } });
      if (Boolean(atual) !== Boolean(titulo.versao)) {
        if (atual && !titulo.versao) return;
        throw new ConflitoTitulo("O lançamento foi alterado. Reabra o registro.");
      }

      const fornecedor = titulo.tipo === "PAGAR" && titulo.fornecedor_id
        ? await tx.aratoFornecedor.findFirst({
          where: { id: titulo.fornecedor_id, empresa_id: empresa.id, ...(atual?.fornecedor_id === titulo.fornecedor_id ? {} : { ativo: true }) },
        }) : null;
      if (titulo.tipo === "PAGAR" && titulo.fornecedor_id && !fornecedor) throw new ConflitoTitulo("Selecione um fornecedor válido.");
      const contaId = titulo.conta_financeira_id || null;
      if (contaId) {
        const conta = await tx.aratoContaFinanceira.findFirst({
          where: { id: contaId, empresa_id: empresa.id, ...(atual?.conta_financeira_id === contaId ? {} : { ativo: true }) },
          select: { id: true },
        });
        if (!conta) throw new ConflitoTitulo("Selecione uma conta financeira válida.");
      }
      const dados = {
        tipo: titulo.tipo, descricao: titulo.descricao, contraparte: fornecedor?.nome ?? titulo.contraparte,
        fornecedor_id: fornecedor?.id ?? null, conta_financeira_id: contaId, forma_pagamento: titulo.forma_pagamento || null,
        valor: titulo.valor, vencimento: new Date(`${titulo.vencimento}T00:00:00Z`), observacoes: titulo.observacoes || null,
      };

      if (atual && titulo.versao) {
        const protegido = atual.baixado_em || atual.contrato_id || atual.repasse_origem_id || atual.fatura_cartao_id || atual.fatura_originada;
        const externo = atual.asaas_pagamento_id || atual.asaas_solicitado_em || atual.stripe_solicitado_em;
        const alterados = await tx.aratoTituloFinanceiro.updateMany({
          where: { ...escopo, atualizado_em: new Date(titulo.versao) },
          data: protegido || externo ? {
            observacoes: dados.observacoes,
            vencimento: atual.contrato_id && !externo && !atual.baixado_em ? dados.vencimento : undefined,
          } : dados,
        });
        if (!alterados.count) throw new ConflitoTitulo("O lançamento mudou. Reabra o registro.");
        return;
      }

      const parcelas = parcelasArato(titulo.valor, titulo.parcelas ?? 1, titulo.vencimento);
      const cartao = titulo.forma_pagamento === "CREDITO"
        ? await tx.aratoCartao.findFirst({ where: { empresa_id: empresa.id, id: titulo.cartao_id, ativo: true } }) : null;
      if (titulo.forma_pagamento === "CREDITO" && !cartao) throw new ConflitoTitulo("Selecione um cartão ativo.");
      const registros = [];
      for (const [i, parcela] of parcelas.entries()) {
        let fatura;
        if (cartao) {
          const periodo = faturaCartaoArato(titulo.vencimento, cartao.dia_fechamento, cartao.dia_vencimento, i);
          const chave = { empresa_id: empresa.id, cartao_id: cartao.id, competencia: periodo.competencia };
          fatura = await tx.aratoFaturaCartao.upsert({
            where: { empresa_id_cartao_id_competencia: chave },
            create: { ...chave, ...periodo }, update: {},
          });
          if (fatura.titulo_id) throw new ConflitoTitulo("Uma das faturas já foi fechada. Confira a data da compra.");
        }
        registros.push({
          ...dados, ...parcela, empresa_id: empresa.id, id: i === 0 ? titulo.id : randomUUID(),
          conta_financeira_id: cartao ? null : contaId, data_compra: cartao ? dados.vencimento : null,
          fatura_cartao_id: fatura?.id ?? null, vencimento: fatura?.vencimento ?? parcela.vencimento,
          parcelamento_id: parcelas.length > 1 ? titulo.id : null, parcela_numero: parcelas.length > 1 ? i + 1 : null,
          parcelas_total: parcelas.length > 1 ? parcelas.length : null,
        });
      }
      await tx.aratoTituloFinanceiro.createMany({ data: registros });
    }, { isolationLevel: "Serializable" });
  } catch (erro) {
    if (erro instanceof ConflitoTitulo) return Response.json({ erro: erro.message }, { status: 409 });
    if (typeof erro === "object" && erro !== null && "code" in erro && ["P2002", "P2034"].includes(String(erro.code))) {
      return Response.json({ erro: "Outro lançamento foi gravado ao mesmo tempo. Atualize e confira antes de repetir." }, { status: 409 });
    }
    return Response.json({ erro: "Não foi possível salvar o lançamento." }, { status: 503 });
  }
  revalidatePath("/arato/financeiro");
  revalidatePath("/arato/faturamento");
  return Response.json({ ok: true, id: titulo.id });
}
