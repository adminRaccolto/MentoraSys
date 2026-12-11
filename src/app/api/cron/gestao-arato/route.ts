import { buscarEmpresaArato } from "@/lib/arato/empresa";
import { asaasAratoConfigurado } from "@/lib/arato/asaas";
import { ativarContratoArato, sincronizarAssinaturaArato } from "@/lib/arato/operacao";
import { enviarPropostasDeTesteArato } from "@/lib/arato/propostas-automaticas";
import { atualizarBloqueiosArato, conciliarMensalidadeArato, gerarMensalidadesArato, gerarRepassesArato } from "@/lib/arato/recorrencia";
import { emitirMensalidadesStripeArato, stripeCobrancasArato } from "@/lib/arato/stripe-cobrancas";
import { prisma } from "@/lib/prisma";

export const maxDuration = 300;

export async function GET(request: Request) {
  const chave = process.env.CRON_SECRET;
  if (!chave || request.headers.get("authorization") !== `Bearer ${chave}`) return Response.json({ ok: false }, { status: 401 });
  const empresa = await buscarEmpresaArato();
  if (!empresa) return Response.json({ ok: false }, { status: 503 });
  const empresaId = empresa.id;
  let falhas = 0;
  async function rodar(funcao: () => Promise<unknown>) {
    try { await funcao(); } catch { falhas += 1; }
  }

  await rodar(() => enviarPropostasDeTesteArato(empresaId));
  const assinaturas = await prisma.aratoContrato.findMany({
    where: { empresa_id: empresaId, assinado_em: null, assinatura_teste_concluida_em: null, assinatura_externa_id: { not: null } }, select: { id: true },
  });
  for (const item of assinaturas) await rodar(() => sincronizarAssinaturaArato(empresaId, item.id));

  const ativacoes = await prisma.aratoContrato.findMany({
    where: {
      empresa_id: empresaId, acesso_automatico: true, acesso_confirmado_em: null, acesso_substituido_em: null, assinado_em: { not: null },
    },
    select: { id: true },
  });
  for (const item of ativacoes) await rodar(() => ativarContratoArato(empresaId, item.id, "rotina-gestao-arato"));

  await rodar(() => gerarMensalidadesArato(empresaId));
  const stripe = stripeCobrancasArato();
  const inicioStripe = process.env.ARATO_STRIPE_PRIMEIRA_COMPETENCIA;
  if (stripe && inicioStripe && /^\d{4}-(0[1-9]|1[0-2])$/.test(inicioStripe)) {
    await rodar(() => emitirMensalidadesStripeArato(stripe.stripe, empresaId, inicioStripe));
  }
  if (asaasAratoConfigurado()) {
    const titulos = await prisma.aratoTituloFinanceiro.findMany({
      where: { empresa_id: empresaId, baixado_em: null, asaas_pagamento_id: { not: null }, contrato: { cobranca_recorrente: true, acesso_confirmado_em: { not: null }, acesso_substituido_em: null } },
      select: { asaas_pagamento_id: true },
    });
    for (const item of titulos) await rodar(async () => {
      if (item.asaas_pagamento_id) await conciliarMensalidadeArato(empresaId, item.asaas_pagamento_id);
    });
    await rodar(() => atualizarBloqueiosArato(empresaId));
  }
  await rodar(() => gerarRepassesArato(empresaId));
  return Response.json({ ok: falhas === 0, falhas }, { status: falhas ? 207 : 200 });
}
