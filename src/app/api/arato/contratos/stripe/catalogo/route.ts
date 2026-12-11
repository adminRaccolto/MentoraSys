import { z } from "zod";
import { conferirPrecoStripeArato, DivergenciaCatalogoStripeArato, itensAssinaturaStripeArato } from "@/lib/arato/catalogo-stripe";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { lerDadosArato } from "@/lib/arato/requisicao";
import { referenciaBillingSandboxArato, stripeBillingSandboxArato } from "@/lib/arato/stripe-billing-sandbox";
import { prisma } from "@/lib/prisma";

export async function POST(req: Request) {
  const empresa = await exigirAcessoArato();
  const entrada = await lerDadosArato(req, 2048);
  if (entrada.erro) return entrada.erro;
  const dados = z.object({ contrato_id: z.uuid(), checkout: z.boolean().optional() }).safeParse(entrada.dados);
  if (!dados.success) return Response.json({ erro: "Selecione um contrato." }, { status: 422 });

  const config = stripeBillingSandboxArato();
  if (!config) return Response.json({ erro: "Configure a conta e os preços do sandbox Stripe." }, { status: 503 });

  const contrato = await prisma.aratoContrato.findFirst({
    where: { id: dados.data.contrato_id, empresa_id: empresa.id, assinado_em: { not: null }, acesso_substituido_em: null },
    select: { id: true, stripe_checkout_teste_id: true, stripe_checkout_teste_em: true, proposta: { select: { pacote_id: true, pacote_nome: true, mensalidade: true, adicionais: true, total_mensal: true } } },
  });
  if (!contrato) return Response.json({ erro: "Selecione um contrato assinado e vigente." }, { status: 404 });

  try {
    const { stripe, conta, mapa, email, configuracao } = config;
    const { mensalidade, total_mensal, ...proposta } = contrato.proposta;
    const { itens, total } = itensAssinaturaStripeArato({ ...proposta, mensalidade: Number(mensalidade), total_mensal: Number(total_mensal) }, mapa);
    const identidade = await stripe.accounts.retrieve(null);
    if (identidade.id !== conta) return Response.json({ erro: "A chave Stripe não pertence ao sandbox configurado." }, { status: 503 });
    await Promise.all(itens.map(async item => conferirPrecoStripeArato(item, await stripe.prices.retrieve(item.price), false)));
    if (!dados.data.checkout) return Response.json({ ok: true, total_centavos: total }, { headers: { "Cache-Control": "no-store" } });
    if (!configuracao?.startsWith("pmc_")) {
      return Response.json({ erro: "Configure os meios de pagamento de cartão no sandbox." }, { status: 503 });
    }

    const escopo = { id: contrato.id, empresa_id: empresa.id };
    const anterior = contrato.stripe_checkout_teste_id
      ? await stripe.checkout.sessions.retrieve(contrato.stripe_checkout_teste_id) : null;
    if (anterior?.status === "complete") return Response.json({ ok: true, concluido: true });
    if (anterior?.status === "open" && anterior.url?.startsWith("https://checkout.stripe.com/")) {
      return Response.json({ ok: true, url: anterior.url });
    }

    if (anterior && anterior.status !== "expired") {
      return Response.json({ erro: "Confira a sessão de Checkout no painel Stripe antes de tentar novamente." }, { status: 409 });
    }
    const referenciaEm = anterior ? anterior.expires_at * 1000 : 0;
    const inicio = contrato.stripe_checkout_teste_em;
    const precisaReservar = !inicio || inicio.getTime() < referenciaEm;
    if (!precisaReservar && inicio && Date.now() - inicio.getTime() >= 23 * 60 * 60 * 1000) {
      return Response.json({ erro: "Confira a sessão de teste no painel Stripe antes de tentar novamente." }, { status: 409 });
    }
    if (precisaReservar) {
      const reservado = await prisma.aratoContrato.updateMany({
        where: { ...escopo, stripe_checkout_teste_id: contrato.stripe_checkout_teste_id, stripe_checkout_teste_em: inicio },
        data: { stripe_checkout_teste_em: new Date() },
      });
      if (!reservado.count) return Response.json({ erro: "Uma tentativa já está em andamento. Tente novamente." }, { status: 409 });
    }

    const origem = new URL(process.env.ARATO_GESTAO_PUBLIC_URL ?? "https://app.raccolto.com.br");
    if (origem.protocol !== "https:") return Response.json({ erro: "Configure o endereço HTTPS do Gestão Arato." }, { status: 503 });
    const retorno = new URL("/arato/contratos", origem);
    retorno.searchParams.set("operacao", contrato.id);
    const metadata = { arato_fluxo: referenciaBillingSandboxArato, contrato_id: contrato.id };
    const sessao = await stripe.checkout.sessions.create({
      mode: "subscription", locale: "pt-BR", customer_email: email,
      line_items: itens.map(({ price, quantity }) => ({ price, quantity })),
      metadata, subscription_data: { metadata, billing_mode: { type: "flexible" } },
      client_reference_id: contrato.id, payment_method_configuration: configuracao,
      integration_identifier: "arato-billing-nsvkbcxr",
      success_url: retorno.toString(), cancel_url: retorno.toString(),
    }, { idempotencyKey: `arato-sandbox-checkout-${contrato.id}-${anterior?.id ?? "inicial"}` });
    if (sessao.livemode || !sessao.url?.startsWith("https://checkout.stripe.com/")) {
      return Response.json({ erro: "O Checkout de teste não foi confirmado." }, { status: 502 });
    }
    const vinculada = await prisma.aratoContrato.updateMany({
      where: { ...escopo, stripe_checkout_teste_id: contrato.stripe_checkout_teste_id },
      data: { stripe_checkout_teste_id: sessao.id },
    });
    if (!vinculada.count) return Response.json({ erro: "A sessão mudou durante a emissão. Consulte novamente." }, { status: 409 });
    return Response.json({ ok: true, url: sessao.url }, { headers: { "Cache-Control": "no-store" } });
  } catch (erro) {
    if (erro instanceof DivergenciaCatalogoStripeArato) return Response.json({ erro: erro.message }, { status: 409 });
    return Response.json({ erro: "A Stripe não confirmou o catálogo do contrato." }, { status: 502 });
  }
}
