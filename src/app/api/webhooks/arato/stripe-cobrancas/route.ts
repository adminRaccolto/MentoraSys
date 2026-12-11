import { buscarEmpresaArato } from "@/lib/arato/empresa";
import { stripeCobrancasArato } from "@/lib/arato/stripe-cobrancas";
import { prisma } from "@/lib/prisma";

const dataCuiaba = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Cuiaba", dateStyle: "short" });

export async function POST(req: Request) {
  const config = stripeCobrancasArato();
  if (!config) return new Response(null, { status: 503 });
  const assinatura = req.headers.get("stripe-signature");
  if (!assinatura) return new Response(null, { status: 400 });
  let evento;
  try { evento = config.stripe.webhooks.constructEvent(await req.text(), assinatura, config.segredo); }
  catch { return new Response(null, { status: 400 }); }

  if (!evento.livemode) return new Response(null, { status: 204 });
  if (evento.type === "charge.refunded" || evento.type === "charge.dispute.created") {
    const pagamento = evento.data.object.payment_intent;
    const id = typeof pagamento === "string" ? pagamento : pagamento?.id;
    if (!id) return new Response(null, { status: 204 });
    const empresa = await buscarEmpresaArato();
    if (!empresa) return new Response(null, { status: 503 });
    for await (const item of config.stripe.invoicePayments.list({ payment: { type: "payment_intent", payment_intent: id } })) {
      const fatura = typeof item.invoice === "string" ? item.invoice : item.invoice.id;
      await prisma.aratoTituloFinanceiro.updateMany({
        where: { empresa_id: empresa.id, stripe_fatura_id: fatura },
        data: { stripe_status: "revisar_pagamento" },
      });
    }
    return new Response(null, { status: 204 });
  }
  if (evento.type !== "invoice.payment_succeeded" && evento.type !== "invoice.payment_failed"
    && evento.type !== "invoice.voided" && evento.type !== "invoice.sent") return new Response(null, { status: 204 });

  const fatura = evento.data.object;
  if (!fatura.livemode || fatura.currency !== "brl" || !fatura.metadata?.referencia?.startsWith("arato-")) {
    return new Response(null, { status: 204 });
  }

  const empresa = await buscarEmpresaArato();
  if (!empresa) return new Response(null, { status: 503 });
  const titulo = await prisma.aratoTituloFinanceiro.findFirst({
    where: { empresa_id: empresa.id, stripe_fatura_id: fatura.id },
    select: { id: true, contrato_id: true, competencia: true, valor: true },
  });
  if (!titulo || fatura.metadata.referencia !== `arato-${titulo.id}`
    || fatura.metadata.arato_contrato !== titulo.contrato_id || fatura.metadata.competencia !== titulo.competencia) {
    return new Response(null, { status: 204 });
  }

  const escopo = { id: titulo.id, empresa_id: empresa.id, stripe_fatura_id: fatura.id };
  const valor = Math.round(Number(titulo.valor) * 100);
  if (evento.type === "invoice.sent") {
    await prisma.aratoTituloFinanceiro.updateMany({
      where: { ...escopo, stripe_enviado_em: null },
      data: { stripe_enviado_em: new Date(evento.created * 1000) },
    });
  } else if (evento.type === "invoice.payment_succeeded" && fatura.status === "paid"
    && fatura.total === valor && fatura.amount_paid === valor && fatura.amount_remaining === 0 && fatura.status_transitions.paid_at) {
    const dia = dataCuiaba.format(new Date(fatura.status_transitions.paid_at * 1000));
    await prisma.aratoTituloFinanceiro.updateMany({
      where: { ...escopo, baixado_em: null, stripe_status: { in: ["emissao_pendente", "aguardando_pagamento", "falha_pagamento"] } },
      data: { baixado_em: new Date(`${dia}T00:00:00Z`), stripe_status: "paga" },
    });
  } else if (evento.type === "invoice.voided" && fatura.status === "void") {
    await prisma.aratoTituloFinanceiro.updateMany({ where: { ...escopo, baixado_em: null, stripe_status: { not: "revisar_pagamento" } }, data: { stripe_status: "cancelada" } });
  } else if (evento.type === "invoice.payment_failed" && fatura.status === "open") {
    await prisma.aratoTituloFinanceiro.updateMany({
      where: { ...escopo, baixado_em: null, stripe_status: { in: ["emissao_pendente", "aguardando_pagamento"] } },
      data: { stripe_status: "falha_pagamento" },
    });
  }
  return new Response(null, { status: 204 });
}
