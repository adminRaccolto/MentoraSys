import { buscarEmpresaArato } from "@/lib/arato/empresa";
import { referenciaBillingSandboxArato, stripeBillingSandboxArato } from "@/lib/arato/stripe-billing-sandbox";
import { prisma } from "@/lib/prisma";

export async function POST(req: Request) {
  const config = stripeBillingSandboxArato();
  if (!config) return new Response(null, { status: 503 });
  const assinatura = req.headers.get("stripe-signature");
  if (!assinatura) return new Response(null, { status: 400 });

  const { stripe } = config;
  let evento;
  try { evento = stripe.webhooks.constructEvent(await req.text(), assinatura, config.segredo); }
  catch { return new Response(null, { status: 400 }); }
  if (evento.livemode) return new Response(null, { status: 204 });

  let id;
  if (evento.type === "checkout.session.completed" || evento.type === "checkout.session.async_payment_succeeded"
    || evento.type === "checkout.session.async_payment_failed") {
    const sessao = evento.data.object;
    if (sessao.metadata?.arato_fluxo !== referenciaBillingSandboxArato) return new Response(null, { status: 204 });
    id = typeof sessao.subscription === "string" ? sessao.subscription : sessao.subscription?.id;
  } else if (evento.type === "customer.subscription.created" || evento.type === "customer.subscription.updated"
    || evento.type === "customer.subscription.deleted") {
    if (evento.data.object.metadata.arato_fluxo !== referenciaBillingSandboxArato) return new Response(null, { status: 204 });
    id = evento.data.object.id;
  } else if (evento.type === "invoice.paid" || evento.type === "invoice.payment_failed") {
    const assinatura = evento.data.object.parent?.subscription_details;
    if (assinatura?.metadata?.arato_fluxo !== referenciaBillingSandboxArato) return new Response(null, { status: 204 });
    id = typeof assinatura.subscription === "string" ? assinatura.subscription : assinatura.subscription?.id;
  }

  if (!id) return new Response(null, { status: 204 });
  const subscription = await stripe.subscriptions.retrieve(id);
  if (subscription.livemode || subscription.metadata.arato_fluxo !== referenciaBillingSandboxArato) return new Response(null, { status: 204 });

  const empresa = await buscarEmpresaArato();
  if (!empresa) return new Response(null, { status: 503 });
  const contrato = await prisma.aratoContrato.findFirst({
    where: { id: subscription.metadata.contrato_id, empresa_id: empresa.id },
    select: { stripe_checkout_teste_id: true, stripe_assinatura_teste_id: true, stripe_assinatura_teste_status: true, atualizado_em: true },
  });
  if (!contrato?.stripe_checkout_teste_id) return new Response(null, { status: 204 });
  const sessao = await stripe.checkout.sessions.retrieve(contrato.stripe_checkout_teste_id);
  const vinculada = typeof sessao.subscription === "string" ? sessao.subscription : sessao.subscription?.id;
  if (sessao.livemode || vinculada !== id) return new Response(null, { status: 204 });

  const atual = await stripe.subscriptions.retrieve(id, { expand: ["latest_invoice"] });
  const fatura = typeof atual.latest_invoice === "object" ? atual.latest_invoice : null;
  const status = atual.status === "active"
    ? fatura?.status === "paid" ? "paga" : "aguardando_pagamento"
    : atual.status;
  if (contrato.stripe_assinatura_teste_id === id && contrato.stripe_assinatura_teste_status === status) return new Response(null, { status: 204 });
  const atualizado = await prisma.aratoContrato.updateMany({
    where: {
      id: subscription.metadata.contrato_id, empresa_id: empresa.id,
      stripe_checkout_teste_id: sessao.id, atualizado_em: contrato.atualizado_em,
    },
    data: { stripe_assinatura_teste_id: id, stripe_assinatura_teste_status: status },
  });
  return new Response(null, { status: atualizado.count ? 204 : 503 });
}
