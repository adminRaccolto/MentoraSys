import { z } from "zod";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { itensFaturaArato } from "@/lib/arato/itens-fatura";
import { stripeTesteArato } from "@/lib/arato/stripe-teste";
import { prisma } from "@/lib/prisma";

export async function POST(req: Request) {
  const empresa = await exigirAcessoArato();
  const config = stripeTesteArato();
  if (!config) return Response.json({ erro: "O ambiente de teste da Stripe está indisponível." }, { status: 503 });

  const dados = z.object({ titulo_id: z.uuid() }).safeParse(await req.json().catch(() => null));
  if (!dados.success) return Response.json({ erro: "Mensalidade inválida." }, { status: 422 });
  const titulo = await prisma.aratoTituloFinanceiro.findFirst({
    where: { id: dados.data.titulo_id, empresa_id: empresa.id, tipo: "RECEBER", baixado_em: null, asaas_pagamento_id: null },
    select: {
      id: true, valor: true, competencia: true,
      contrato: { select: { assinado_em: true, proposta: { select: { pacote_nome: true, mensalidade: true, adicionais: true } } } },
    },
  });
  if (!titulo?.contrato?.assinado_em || !titulo.competencia) {
    return Response.json({ erro: "Escolha uma mensalidade em aberto de contrato assinado." }, { status: 422 });
  }

  const proposta = titulo.contrato.proposta;
  let linhas;
  try {
    linhas = itensFaturaArato({ ...proposta, mensalidade: Number(proposta.mensalidade) }, Number(titulo.valor));
  } catch {
    return Response.json({ erro: "Confira o valor da mensalidade com o contrato assinado." }, { status: 409 });
  }

  try {
    const { stripe } = config;
    await prisma.aratoFaturaStripeTeste.createMany({ data: { titulo_id: titulo.id }, skipDuplicates: true });
    const registro = await prisma.aratoFaturaStripeTeste.findUniqueOrThrow({ where: { titulo_id: titulo.id } });
    const referencia = `arato-teste-${titulo.id}`;
    const dentroDaJanela = Date.now() - registro.solicitado_em.getTime() < 23 * 60 * 60 * 1000;
    if (!registro.fatura_id && !dentroDaJanela) {
      return Response.json({ erro: "Confira a tentativa de emissão no painel Stripe antes de reenviar." }, { status: 409 });
    }

    let fatura;
    if (registro.fatura_id) {
      fatura = await stripe.invoices.retrieve(registro.fatura_id);
    } else {
      const cliente = await stripe.customers.create(
        { email: config.email, name: "Homologação Arato", metadata: { referencia } },
        { idempotencyKey: `${referencia}-cliente` },
      );
      fatura = await stripe.invoices.create({
        customer: cliente.id, currency: "brl", collection_method: "send_invoice", days_until_due: 7,
        auto_advance: false, pending_invoice_items_behavior: "exclude", metadata: { referencia },
      }, { idempotencyKey: `${referencia}-fatura` });
      await prisma.aratoFaturaStripeTeste.update({ where: { titulo_id: titulo.id }, data: { fatura_id: fatura.id } });
      fatura = await stripe.invoices.retrieve(fatura.id);
    }

    if (fatura.livemode || fatura.metadata?.referencia !== referencia || fatura.currency !== "brl") {
      return Response.json({ erro: "A referência da fatura Stripe não corresponde à mensalidade." }, { status: 409 });
    }
    if (fatura.status === "draft") {
      if (!fatura.lines.data.length) {
        if (!dentroDaJanela) return Response.json({ erro: "Confira o rascunho no painel Stripe antes de reenviar." }, { status: 409 });
        fatura = await stripe.invoices.addLines(fatura.id, {
          lines: linhas.itens,
        }, { idempotencyKey: `${referencia}-itens` });
      }
      if (fatura.total !== linhas.total || fatura.amount_due !== linhas.total) {
        return Response.json({ erro: "O total da fatura Stripe diverge da mensalidade." }, { status: 409 });
      }
      fatura = await stripe.invoices.finalizeInvoice(fatura.id, { auto_advance: false }, { idempotencyKey: `${referencia}-finalizar` });
    }
    if (!fatura.hosted_invoice_url || fatura.total !== linhas.total) {
      return Response.json({ erro: "A Stripe ainda não disponibilizou a fatura de teste." }, { status: 409 });
    }
    await prisma.aratoFaturaStripeTeste.update({
      where: { titulo_id: titulo.id },
      data: { link: fatura.hosted_invoice_url },
    });
    return Response.json({ ok: true });
  } catch {
    return Response.json({ erro: "A emissão de teste falhou. Tente retomar pela mesma mensalidade." }, { status: 502 });
  }
}
