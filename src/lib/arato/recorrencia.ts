import "server-only";
import { randomUUID } from "node:crypto";
import { asaasAratoConfigurado, asaasAratoProducao, buscarCobrancaArato, criarCobrancaArato, lerCobrancaArato } from "@/lib/arato/asaas";
import { alterarAcessoContratoArato } from "@/lib/arato/catalogo";
import { formatarCompetenciaArato } from "@/lib/arato/faturamento";
import { hojeCuiaba } from "@/lib/arato/financeiro";
import { cadastroContratante } from "@/lib/arato/fluxo-cliente";
import { enviarEmailArato } from "@/lib/arato/mensagens";
import { prisma } from "@/lib/prisma";

export function vencimentoRecorrente(competencia: string, dia: number, hoje: string) {
  const [ano, mes] = competencia.split("-").map(Number);
  const limite = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const vencimento = `${competencia}-${String(Math.min(dia, limite)).padStart(2, "0")}`;
  return vencimento < hoje ? hoje : vencimento;
}

export async function gerarMensalidadesArato(empresaId: string) {
  const hoje = hojeCuiaba();
  const mes = hoje.slice(0, 7);
  const contratos = await prisma.aratoContrato.findMany({
    where: {
      empresa_id: empresaId, cobranca_recorrente: true, assinado_em: { not: null }, acesso_confirmado_em: { not: null }, acesso_substituido_em: null, primeira_competencia: { lte: mes },
      proposta: { total_mensal: { gt: 0 } },
    },
    select: { id: true, cliente_nome: true, fazenda_nome: true, dia_vencimento: true, proposta: {
      select: { total_mensal: true, oportunidade: { select: { nome: true, fazenda: true } } },
    } },
  });
  if (!contratos.length) return;
  await prisma.aratoTituloFinanceiro.createMany({
    skipDuplicates: true,
    data: contratos.map(contrato => ({
      id: randomUUID(), empresa_id: empresaId, contrato_id: contrato.id, competencia: mes, tipo: "RECEBER",
      descricao: `Mensalidade Arato · ${formatarCompetenciaArato(mes)}`,
      contraparte: contrato.fazenda_nome || contrato.cliente_nome || contrato.proposta.oportunidade.fazenda || contrato.proposta.oportunidade.nome,
      valor: contrato.proposta.total_mensal,
      vencimento: new Date(`${vencimentoRecorrente(mes, contrato.dia_vencimento ?? 10, hoje)}T00:00:00Z`),
    })),
  });
}

export async function emitirMensalidadeArato(empresaId: string, id: string) {
  const where = { id, empresa_id: empresaId };
  const titulo = await prisma.aratoTituloFinanceiro.findFirst({
    where: { ...where, tipo: "RECEBER", baixado_em: null }, include: { contrato: true },
  });
  if (!titulo?.contrato?.assinado_em || !asaasAratoConfigurado()) return false;
  const cliente = cadastroContratante.safeParse(titulo.contrato);
  if (!cliente.success) return false;
  const ref = `arato-${titulo.id}`;
  let link = titulo.asaas_link;

  if (!titulo.asaas_pagamento_id) {
    const corte = new Date(Date.now() - 5 * 60000);
    const reserva = await prisma.aratoTituloFinanceiro.updateMany({
      where: { ...where, asaas_pagamento_id: null, baixado_em: null, OR: [{ asaas_solicitado_em: null }, { asaas_solicitado_em: { lt: corte } }] },
      data: { asaas_solicitado_em: new Date() },
    });
    if (!reserva.count) return false;

    const vencimento = titulo.vencimento.toISOString().slice(0, 10);
    const pagamento = await buscarCobrancaArato(ref) ?? await criarCobrancaArato({
      nome: cliente.data.cliente_nome, documento: cliente.data.cliente_documento, email: cliente.data.cliente_email,
      valor: Number(titulo.valor), descricao: titulo.descricao, ref,
      vencimento: vencimento < hojeCuiaba() ? hojeCuiaba() : vencimento,
    });
    if (pagamento.externalReference !== ref || !titulo.valor.eq(pagamento.value)) {
      throw new Error("Cobrança com referência ou valor diferente do título");
    }
    link = pagamento.invoiceUrl ?? null;
    await prisma.aratoTituloFinanceiro.update({ where, data: { asaas_pagamento_id: pagamento.id, asaas_link: link, vencimento: new Date(`${pagamento.dueDate}T00:00:00Z`) } });
  }

  if (link && /^https:\/\//.test(link) && !titulo.aviso_cobranca_em && asaasAratoProducao()) {
    const enviado = await enviarEmailArato(
      cliente.data.cliente_email, titulo.descricao,
      `Olá, ${cliente.data.cliente_nome}. Consulte a mensalidade do Arato neste endereço: ${link}\n\nRaccolto • Gestão Arato`,
      `arato-cobranca-${titulo.id}`,
    );
    if (enviado) await prisma.aratoTituloFinanceiro.updateMany({ where, data: { aviso_cobranca_em: new Date() } });
  }
  return true;
}

export async function conciliarMensalidadeArato(empresaId: string, pagamentoId: string) {
  const titulo = await prisma.aratoTituloFinanceiro.findFirst({
    where: { empresa_id: empresaId, asaas_pagamento_id: pagamentoId }, select: {
      id: true, valor: true, asaas_recebimento_confirmado: true, baixado_em: true,
    },
  });
  if (!titulo) return;
  const pagamento = await lerCobrancaArato(pagamentoId);
  if (pagamento.id !== pagamentoId || pagamento.externalReference !== `arato-${titulo.id}` || !titulo.valor.eq(pagamento.value)) return;
  if (["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"].includes(pagamento.status)) {
    const data = pagamento.paymentDate ?? pagamento.clientPaymentDate;
    if (!data || !/^\d{4}-\d{2}-\d{2}$/.test(data)) return;
    await prisma.aratoTituloFinanceiro.updateMany({
      where: { id: titulo.id, empresa_id: empresaId, baixado_em: null },
      data: { baixado_em: new Date(`${data}T00:00:00Z`), asaas_recebimento_confirmado: true },
    });
  } else if (["REFUNDED", "CHARGEBACK_REQUESTED", "CHARGEBACK_DISPUTE"].includes(pagamento.status) && titulo.asaas_recebimento_confirmado) {
    await prisma.aratoTituloFinanceiro.updateMany({
      where: { id: titulo.id, empresa_id: empresaId, asaas_recebimento_confirmado: true },
      data: { baixado_em: null, asaas_recebimento_confirmado: false },
    });
  }
}

export async function atualizarBloqueiosArato(empresaId: string) {
  if (!asaasAratoProducao()) return;
  const corte = new Date(`${hojeCuiaba()}T00:00:00Z`);
  corte.setUTCDate(corte.getUTCDate() - 3);
  const contratos = await prisma.aratoContrato.findMany({
    where: { empresa_id: empresaId, conta_arato_id: { not: null }, acesso_automatico: true, acesso_confirmado_em: { not: null } },
    select: { id: true, conta_arato_id: true, acesso_bloqueado_em: true, acesso_bloqueio_cobranca: true,
      _count: { select: { mensalidades: { where: { asaas_pagamento_id: { not: null }, baixado_em: null, vencimento: { lt: corte } } } } } },
  });
  for (const contrato of contratos) {
    if (!contrato.conta_arato_id) continue;
    const bloquear = contrato._count.mensalidades > 0 && !contrato.acesso_bloqueado_em;
    const liberar = contrato._count.mensalidades === 0 && contrato.acesso_bloqueio_cobranca;
    if (!bloquear && !liberar) continue;
    const resultado = await alterarAcessoContratoArato(contrato.conta_arato_id, {
      contrato_id: contrato.id, acao: bloquear ? "BLOQUEAR" : "REATIVAR",
    });
    if (resultado.estado === "ok" && resultado.dados.status === (bloquear ? "inadimplente" : "ativo")) {
      await prisma.aratoContrato.updateMany({
        where: { id: contrato.id, empresa_id: empresaId, conta_arato_id: contrato.conta_arato_id },
        data: { acesso_bloqueado_em: bloquear ? new Date() : null, acesso_bloqueio_cobranca: bloquear },
      });
    }
  }
}


export async function gerarRepassesArato(empresaId: string) {
  const origens = await prisma.aratoTituloFinanceiro.findMany({
    where: {
      empresa_id: empresaId, tipo: "RECEBER", baixado_em: { not: null },
      contrato: { bpo_nome: { not: "" }, bpo_percentual: { gt: 0 } },
    },
    select: { id: true, valor: true, descricao: true, contrato: { select: { bpo_nome: true, bpo_percentual: true } } },
  });
  if (!origens.length) return;
  const jaCriados = await prisma.aratoTituloFinanceiro.findMany({
    where: { empresa_id: empresaId, repasse_origem_id: { not: null } }, select: { repasse_origem_id: true },
  });
  const existentes = new Set(jaCriados.map(item => item.repasse_origem_id));
  const novos = origens.flatMap(({ id, valor, descricao, contrato }) => {
    if (existentes.has(id) || !contrato?.bpo_nome || !contrato.bpo_percentual) return [];
    const repasse = valor.mul(contrato.bpo_percentual).div(100).toDecimalPlaces(2);
    if (repasse.lte(0)) return [];
    return [{
      id: randomUUID(), empresa_id: empresaId, tipo: "PAGAR" as const, repasse_origem_id: id,
      valor: repasse, descricao: `Repasse BPO · ${descricao}`.slice(0, 150), contraparte: contrato.bpo_nome,
      vencimento: new Date(`${hojeCuiaba()}T00:00:00Z`),
    }];
  });
  if (novos.length) await prisma.aratoTituloFinanceiro.createMany({ data: novos, skipDuplicates: true });
}
