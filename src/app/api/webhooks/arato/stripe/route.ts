import { buscarEmpresaArato } from "@/lib/arato/empresa";
import { stripeTesteArato } from "@/lib/arato/stripe-teste";
import { prisma } from "@/lib/prisma";

export async function POST(req: Request) {
  const config = stripeTesteArato();
  if (!config) return new Response(null, { status: 503 });
  const assinatura = req.headers.get("stripe-signature");
  if (!assinatura) return new Response(null, { status: 400 });

  let evento;
  try {
    evento = config.stripe.webhooks.constructEvent(await req.text(), assinatura, config.segredo);
  } catch {
    return new Response(null, { status: 400 });
  }
  if (evento.livemode || (evento.type !== "invoice.paid" && evento.type !== "invoice.payment_failed")) {
    return new Response(null, { status: 204 });
  }

  const empresa = await buscarEmpresaArato();
  if (!empresa) return new Response(null, { status: 503 });
  const fatura = evento.data.object;
  const registro = await prisma.aratoFaturaStripeTeste.findFirst({
    where: { fatura_id: fatura.id, titulo: { empresa_id: empresa.id } },
    select: { titulo_id: true, titulo: { select: { valor: true } } },
  });
  if (!registro || fatura.currency !== "brl" || fatura.metadata?.referencia !== `arato-teste-${registro.titulo_id}`) {
    return new Response(null, { status: 204 });
  }

  const valor = Math.round(Number(registro.titulo.valor) * 100);
  const pago = evento.type === "invoice.paid" && fatura.status === "paid" && fatura.amount_paid === valor;
  if (fatura.total === valor && (pago || evento.type === "invoice.payment_failed")) {
    await prisma.aratoFaturaStripeTeste.updateMany({
      where: { titulo_id: registro.titulo_id, OR: [{ status: null }, { status: { not: "paga" } }] },
      data: { status: pago ? "paga" : "falha_pagamento" },
    });
  }
  return new Response(null, { status: 204 });
}
