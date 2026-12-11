import "server-only";
import { buscarDocumentoAuthentique, criarDocumentoAuthentique } from "@/lib/authentique";
import { alterarAcessoContratoArato, provisionarContaArato } from "@/lib/arato/catalogo";
import { moedaArato } from "@/lib/arato/apresentacao";
import { adicionaisPropostaArato, beneficiosContratados, nomeAdicionalContratado } from "@/lib/arato/propostas";
import { cadastroContratante, emailCliente } from "@/lib/arato/fluxo-cliente";
import { prisma } from "@/lib/prisma";
import { avancarFaseCrm } from "@/lib/arato/avancar-crm";

const incluir = { proposta: { include: { oportunidade: true } } } as const;
export class FalhaOperacaoArato extends Error {
  constructor(message: string, readonly status = 422) { super(message); }
}
const escape = (texto: string) => texto.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

async function obterContrato(empresaId: string, id: string) {
  const contrato = await prisma.aratoContrato.findFirst({ where: { id, empresa_id: empresaId }, include: incluir });
  if (!contrato) throw new FalhaOperacaoArato("Contrato não encontrado.", 404);
  return contrato;
}

export async function solicitarAssinaturaArato(empresaId: string, id: string) {
  const contrato = await obterContrato(empresaId, id);
  const sandbox = process.env.ARATO_AUTHENTIQUE_PRODUCAO !== "true";
  const migrarDoTeste = Boolean(contrato.assinatura_externa_id && contrato.assinatura_sandbox && !sandbox);
  if (contrato.assinado_em || (contrato.assinatura_externa_id && !migrarDoTeste)) return;
  const emailAgb = emailCliente.safeParse(process.env.ARATO_SIGNATARIO_AGB_EMAIL);
  const nomeAgb = process.env.ARATO_SIGNATARIO_AGB_NOME?.trim();
  if (!emailAgb.success || !nomeAgb || !process.env.AUTHENTIQUE_API_KEY) {
    throw new FalhaOperacaoArato("Configure a Autentique e o signatário da AGB.", 503);
  }
  const cliente = cadastroContratante.safeParse(contrato);
  if (!cliente.success || cliente.data.cliente_email === emailAgb.data) throw new FalhaOperacaoArato("Revise os dados do contratante.");
  if (!contrato.minuta?.trim()) throw new FalhaOperacaoArato("Preencha a minuta antes de enviar para assinatura.");
  const adicionais = adicionaisPropostaArato.safeParse(contrato.proposta.adicionais);
  if (!adicionais.success) throw new FalhaOperacaoArato("Revise os adicionais da proposta aceita.");

  const where = { id, empresa_id: empresaId };
  const gravado = await prisma.aratoContrato.updateMany({
    where: { ...where, atualizado_em: contrato.atualizado_em, assinado_em: null,
      ...(migrarDoTeste ? { assinatura_externa_id: contrato.assinatura_externa_id } : { assinatura_solicitada_em: null }),
    },
    data: { assinatura_solicitada_em: new Date(), assinatura_sandbox: sandbox,
      assinatura_externa_id: null, assinatura_teste_concluida_em: null },
  });
  if (!gravado.count) throw new FalhaOperacaoArato("O contrato mudou ou já tem uma solicitação. Confira a pasta da Autentique.", 409);

  const { data } = cliente;
  const titulo = `Arato — Contrato ${id}`;
  const pdfHtml = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><body>
    <h1>Contrato Arato</h1><p>Contratante: ${escape(data.cliente_nome)} — ${escape(data.fazenda_nome)} — ${escape(data.cliente_documento)}</p>
    <p>Pacote: ${escape(contrato.proposta.pacote_nome)} · mensalidade total: ${moedaArato.format(Number(contrato.proposta.total_mensal))}</p>
    ${adicionais.data.map(item => `<p>${escape(nomeAdicionalContratado(item))} · ${moedaArato.format(item.mensalidade)}</p>`).join("")}
    <div style="white-space:pre-wrap">${escape(contrato.minuta)}</div></body></html>`;

  const documento = await criarDocumentoAuthentique({
    nome: titulo, htmlContent: pdfHtml, sandbox,
    signatarios: [{ email: data.cliente_email, nome: data.cliente_nome }, { email: emailAgb.data, nome: nomeAgb }],
  });
  await prisma.$transaction(async tx => {
    await tx.aratoContrato.update({ where, data: { assinatura_externa_id: documento.id } });
    if (!sandbox) {
      await avancarFaseCrm(tx, { empresa_id: empresaId, id: contrato.proposta.oportunidade_id }, "CONTRATO");
    }
  });
}

export async function sincronizarAssinaturaArato(empresaId: string, id: string) {
  const contrato = await obterContrato(empresaId, id);
  if (contrato.assinado_em || contrato.assinatura_teste_concluida_em || !contrato.assinatura_externa_id) return;
  const documento = await buscarDocumentoAuthentique(contrato.assinatura_externa_id);
  if (!documento || documento.id !== contrato.assinatura_externa_id || documento.nome !== `Arato — Contrato ${id}`) return;
  const data = documento?.assinado_em?.slice(0, 10);
  if (!documento?.pdf_assinado_url || !data || !/^\d{4}-\d{2}-\d{2}$/.test(data)) return;

  await prisma.aratoContrato.updateMany({
    where: { id, empresa_id: empresaId, assinatura_externa_id: contrato.assinatura_externa_id, assinado_em: null },
    data: contrato.assinatura_sandbox ? { assinatura_teste_concluida_em: new Date() } : {
      assinado_em: new Date(`${data}T00:00:00Z`), referencia_assinatura: `Autentique · ${documento.id}`,
      assinatura_registrada_por: "autentique", arquivo_assinado_url: documento.pdf_assinado_url,
    },
  });
}

export async function ativarContratoArato(empresaId: string, id: string, usuarioId: string) {
  const contrato = await obterContrato(empresaId, id);
  if (!contrato.assinado_em) {
    throw new FalhaOperacaoArato("Registre uma assinatura válida para ativar o cliente.");
  }
  if (contrato.acesso_substituido_em) throw new FalhaOperacaoArato("Esta conta já foi transferida para outro contrato.", 409);
  const adicionais = adicionaisPropostaArato.safeParse(contrato.proposta.adicionais);
  if (!adicionais.success) throw new FalhaOperacaoArato("Revise os adicionais da proposta.");
  const cliente = cadastroContratante.safeParse(contrato);
  const lead = contrato.proposta.oportunidade;
  let conta = contrato.conta_arato_id
    ?? (cliente.success && lead.email?.toLowerCase() === cliente.data.cliente_email ? lead.conta_arato_id : null);

  if (!conta) {
    if (!cliente.success) throw new FalhaOperacaoArato("Preencha os dados do contratante para criar a conta.");
    const reserva = await prisma.aratoContrato.updateMany({
      where: { id, empresa_id: empresaId, conta_arato_id: null, atualizado_em: contrato.atualizado_em },
      data: { provisionamento_solicitado_em: contrato.provisionamento_solicitado_em ?? new Date() },
    });
    if (!reserva.count) throw new FalhaOperacaoArato("O contrato mudou. Reabra o registro antes de ativar.", 409);
    const criada = await provisionarContaArato({
      contrato: id, nome: cliente.data.cliente_nome, email: cliente.data.cliente_email,
      documento: cliente.data.cliente_documento, fazenda: cliente.data.fazenda_nome, pacote: contrato.proposta.pacote_id,
    });
    if (criada.estado !== "ok") throw new FalhaOperacaoArato("O cadastro não foi confirmado. Confira se a conta já existe e repita a operação.", 409);
    conta = criada.dados.conta_id;
  }

  const contaId = conta;
  await prisma.$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${contaId}::text, 0))`;
    const atual = await tx.aratoContrato.findFirst({
      where: { id, empresa_id: empresaId }, select: { conta_arato_id: true, atualizado_em: true, acesso_substituido_em: true },
    });
    if (!atual || atual.acesso_substituido_em || (atual.conta_arato_id && atual.conta_arato_id !== contaId)) {
      throw new FalhaOperacaoArato("O vínculo mudou. Confira qual conta deve receber o acesso.", 409);
    }
    const travado = await tx.aratoContrato.updateMany({
      where: { id, empresa_id: empresaId, atualizado_em: atual.atualizado_em },
      data: { atualizado_em: new Date() },
    });
    if (!travado.count) throw new FalhaOperacaoArato("O vínculo mudou. Reabra o contrato.", 409);
    const alterada = await alterarAcessoContratoArato(contaId, {
      contrato_id: id, acao: "ATIVAR", pacote: contrato.proposta.pacote_id,
      ...beneficiosContratados(adicionais.data), pro_bono: contrato.proposta.total_mensal.eq(0),
    });
    if (alterada.estado !== "ok") throw new FalhaOperacaoArato("O Arato não confirmou a ativação. Tente novamente.", 503);
    const agora = new Date();
    await tx.aratoContrato.updateMany({
      where: { id: { not: id }, empresa_id: empresaId, conta_arato_id: contaId, acesso_confirmado_em: { not: null }, acesso_substituido_em: null },
      data: { acesso_substituido_em: agora, acesso_automatico: false, cobranca_recorrente: false },
    });
    await tx.aratoContrato.update({ where: { id, empresa_id: empresaId }, data: {
      conta_arato_id: contaId, conta_vinculada_em: agora, conta_vinculada_por: usuarioId,
      pacote_aplicado_em: agora, pacote_aplicado_por: usuarioId, acesso_confirmado_em: agora, acesso_bloqueado_em: null, acesso_bloqueio_cobranca: false,
    } });
  }, { timeout: 15000 });
}

export async function bloquearContratoArato(empresaId: string, id: string) {
  const contrato = await obterContrato(empresaId, id);
  if (!contrato.conta_arato_id || !contrato.acesso_confirmado_em) throw new FalhaOperacaoArato("Ative a conta pelo contrato antes de bloquear o acesso.");
  const bloqueada = await alterarAcessoContratoArato(contrato.conta_arato_id, { contrato_id: id, acao: "BLOQUEAR" });
  if (bloqueada.estado !== "ok" || bloqueada.dados.status !== "inadimplente") {
    throw new FalhaOperacaoArato("O Arato não confirmou o bloqueio desta conta.", 409);
  }
  await prisma.aratoContrato.updateMany({ where: { id, empresa_id: empresaId, conta_arato_id: contrato.conta_arato_id }, data: { acesso_bloqueado_em: new Date(), acesso_bloqueio_cobranca: false } });
}
