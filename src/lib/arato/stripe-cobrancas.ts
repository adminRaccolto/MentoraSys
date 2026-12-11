import "server-only";
import Stripe from "stripe";
import { z } from "zod";
import { hojeCuiaba } from "@/lib/arato/financeiro";
import { itensFaturaArato } from "@/lib/arato/itens-fatura";
import { prisma } from "@/lib/prisma";

const idempotenciaMs = 23 * 60 * 60 * 1000;

export function stripeCobrancasArato() {
  const chave = process.env.ARATO_STRIPE_LIVE_KEY?.trim();
  const segredo = process.env.ARATO_STRIPE_LIVE_WEBHOOK_SECRET?.trim();
  if (!chave || !/^rk_live_/.test(chave) || !segredo?.startsWith("whsec_")) return null;
  return { stripe: new Stripe(chave, { maxNetworkRetries: 1, timeout: 8000 }), segredo };
}

export class FalhaStripeArato extends Error {
  constructor(message: string, public status = 409) { super(message); }
}

const tituloCobravel = {
  tipo: "RECEBER" as const,
  baixado_em: null,
  asaas_pagamento_id: null,
  asaas_solicitado_em: null,
  contrato: { assinado_em: { not: null }, acesso_substituido_em: null },
};

export async function emitirCobrancaStripeArato(stripe: Stripe, empresaId: string, tituloId: string) {
  const escopo = { id: tituloId, empresa_id: empresaId };
  const titulo = await prisma.aratoTituloFinanceiro.findFirst({
    where: { ...escopo, ...tituloCobravel },
    include: { contrato: {
      select: {
        id: true, cliente_nome: true, cliente_email: true, stripe_cliente_id: true,
        proposta: { select: { pacote_nome: true, mensalidade: true, adicionais: true } },
      },
    } },
  });
  if (!titulo?.contrato || !titulo.competencia) throw new FalhaStripeArato("Selecione uma mensalidade em aberto de um contrato vigente.", 422);
  if (titulo.stripe_enviado_em && titulo.stripe_link) return;
  if (["cancelada", "revisar_pagamento"].includes(titulo.stripe_status ?? "")) {
    throw new FalhaStripeArato("Confira esta cobrança no painel Stripe antes de prosseguir.");
  }

  const contrato = titulo.contrato;
  const email = z.email().safeParse(contrato.cliente_email?.trim());
  if (!email.success) throw new FalhaStripeArato("O contrato precisa de um e-mail de cobrança válido.", 422);
  const proposta = contrato.proposta;
  let linhas;
  try {
    linhas = itensFaturaArato({ ...proposta, mensalidade: Number(proposta.mensalidade) }, Number(titulo.valor));
  } catch {
    throw new FalhaStripeArato("Confira o valor da mensalidade com o contrato assinado.");
  }

  const dia = titulo.vencimento.toISOString().slice(0, 10);
  if (!titulo.stripe_solicitado_em) {
    if (dia < hojeCuiaba()) throw new FalhaStripeArato("Ajuste o vencimento antes de emitir esta mensalidade.", 422);
    const reservado = await prisma.aratoTituloFinanceiro.updateMany({
      where: { ...escopo, ...tituloCobravel, stripe_solicitado_em: null, atualizado_em: titulo.atualizado_em },
      data: { stripe_solicitado_em: new Date(), stripe_status: "emissao_pendente" },
    });
    if (!reservado.count) throw new FalhaStripeArato("A mensalidade mudou. Atualize a página e consulte a cobrança.");
  }
  const registro = await prisma.aratoTituloFinanceiro.findUniqueOrThrow({ where: { id: tituloId } });
  const referencia = `arato-${tituloId}`;
  const podeRepetir = Date.now() - registro.stripe_solicitado_em!.getTime() < idempotenciaMs;
  const conciliarEmissao = () => new FalhaStripeArato("Consulte a tentativa no painel Stripe antes de reenviar.");

  let fatura: Stripe.Invoice;
  if (registro.stripe_fatura_id) {
    fatura = await stripe.invoices.retrieve(registro.stripe_fatura_id);
  } else {
    if (!podeRepetir) throw conciliarEmissao();
    let clienteId = contrato.stripe_cliente_id;
    if (!clienteId) {
      const cliente = await stripe.customers.create({
        email: email.data,
        name: contrato.cliente_nome ?? titulo.contraparte,
        preferred_locales: ["pt-BR"],
        metadata: { arato_contrato: contrato.id },
      }, { idempotencyKey: `arato-contrato-${contrato.id}` });
      clienteId = cliente.id;
      await prisma.aratoContrato.updateMany({
        where: { id: contrato.id, empresa_id: empresaId, stripe_cliente_id: null },
        data: { stripe_cliente_id: clienteId },
      });
    }
    fatura = await stripe.invoices.create({
      customer: clienteId, currency: "brl", collection_method: "send_invoice",
      due_date: Date.parse(`${dia}T23:59:59-04:00`) / 1000,
      auto_advance: false, pending_invoice_items_behavior: "exclude",
      description: titulo.descricao,
      metadata: { referencia, arato_contrato: contrato.id, competencia: titulo.competencia },
    }, { idempotencyKey: `${referencia}-fatura` });
    await prisma.aratoTituloFinanceiro.updateMany({ where: escopo, data: { stripe_fatura_id: fatura.id } });
    fatura = await stripe.invoices.retrieve(fatura.id);
  }

  if (!fatura.livemode || fatura.metadata?.referencia !== referencia || fatura.currency !== "brl") {
    throw new FalhaStripeArato("A referência da fatura Stripe diverge da mensalidade.");
  }
  if (fatura.account_country !== "BR") throw new FalhaStripeArato("Use a conta brasileira da Stripe para esta cobrança.");
  if (fatura.status === "draft") {
    if (!fatura.lines.data.length) {
      if (!podeRepetir) throw conciliarEmissao();
      fatura = await stripe.invoices.addLines(fatura.id, { lines: linhas.itens }, { idempotencyKey: `${referencia}-itens` });
    }
    if (fatura.total !== linhas.total || fatura.amount_due !== linhas.total) throw new FalhaStripeArato("O total da fatura Stripe diverge da mensalidade.");
    fatura = await stripe.invoices.finalizeInvoice(fatura.id, { auto_advance: false }, { idempotencyKey: `${referencia}-finalizar` });
  }
  if (fatura.customer_email?.toLowerCase() !== email.data.toLowerCase()) {
    throw new FalhaStripeArato("O e-mail da fatura Stripe diverge do contrato. Confira o cadastro de cobrança.");
  }
  if (!fatura.hosted_invoice_url || fatura.total !== linhas.total || !["open", "paid"].includes(fatura.status ?? "")
    || (fatura.status === "open" && fatura.amount_due !== linhas.total)) {
    throw new FalhaStripeArato("Confira o estado da fatura no painel Stripe.");
  }

  await prisma.aratoTituloFinanceiro.updateMany({ where: escopo, data: { stripe_link: fatura.hosted_invoice_url } });
  await prisma.aratoTituloFinanceiro.updateMany({
    where: { ...escopo, stripe_status: "emissao_pendente" }, data: { stripe_status: "aguardando_pagamento" },
  });
  if (registro.stripe_enviado_em || fatura.status === "paid") return;

  await prisma.aratoTituloFinanceiro.updateMany({
    where: { ...escopo, stripe_envio_solicitado_em: null, stripe_enviado_em: null },
    data: { stripe_envio_solicitado_em: new Date() },
  });
  const envio = await prisma.aratoTituloFinanceiro.findUniqueOrThrow({
    where: { id: tituloId }, select: { stripe_envio_solicitado_em: true, stripe_enviado_em: true, baixado_em: true, stripe_status: true },
  });
  if (envio.stripe_enviado_em || envio.baixado_em || ["cancelada", "revisar_pagamento"].includes(envio.stripe_status ?? "")) return;
  if (!envio.stripe_envio_solicitado_em || Date.now() - envio.stripe_envio_solicitado_em.getTime() >= idempotenciaMs) throw conciliarEmissao();

  await stripe.invoices.sendInvoice(fatura.id, {}, { idempotencyKey: `${referencia}-enviar` });
  await prisma.aratoTituloFinanceiro.updateMany({
    where: { ...escopo, stripe_enviado_em: null }, data: { stripe_enviado_em: new Date() },
  });
}

export async function emitirMensalidadesStripeArato(stripe: Stripe, empresaId: string, primeiraCompetencia: string) {
  const atual = hojeCuiaba().slice(0, 7);
  const titulos = await prisma.aratoTituloFinanceiro.findMany({
    where: {
      empresa_id: empresaId, ...tituloCobravel,
      competencia: { gte: primeiraCompetencia, lte: atual },
      vencimento: { gte: new Date(`${hojeCuiaba()}T00:00:00Z`) },
      stripe_enviado_em: null,
      AND: [
        { OR: [{ stripe_fatura_id: { not: null } }, { stripe_solicitado_em: null }, { stripe_solicitado_em: { gt: new Date(Date.now() - idempotenciaMs) } }] },
        { OR: [{ stripe_envio_solicitado_em: null }, { stripe_envio_solicitado_em: { gt: new Date(Date.now() - idempotenciaMs) } }] },
        { OR: [{ stripe_status: null }, { stripe_status: { notIn: ["paga", "cancelada", "revisar_pagamento"] } }] },
      ],

      contrato: {
        ...tituloCobravel.contrato, cobranca_recorrente: true, acesso_confirmado_em: { not: null },
        cliente_email: { not: null }, primeira_competencia: { lte: atual },
      },
    },
    orderBy: [{ stripe_solicitado_em: { sort: "asc", nulls: "first" } }, { id: "asc" }],
    select: { id: true }, take: 12,
  });
  let falhas = 0;
  for (let inicio = 0; inicio < titulos.length; inicio += 4) {
    const resultados = await Promise.allSettled(titulos.slice(inicio, inicio + 4).map(item => emitirCobrancaStripeArato(stripe, empresaId, item.id)));
    falhas += resultados.filter(resultado => resultado.status === "rejected").length;
  }
  if (falhas) throw new Error(`Falha de emissão Stripe em ${falhas} mensalidade(s).`);
}
