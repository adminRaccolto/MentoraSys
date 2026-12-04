import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { avancarFaseCrm } from "@/lib/arato/avancar-crm";
import { consultarCatalogoArato } from "@/lib/arato/catalogo";
import { enviarEmailArato } from "@/lib/arato/mensagens";
import { linkPublicoArato } from "@/lib/arato/publicacao";
import { prisma } from "@/lib/prisma";

export function idPropostaAutomatica(leadId: string) {
  const hash = createHash("sha256").update(`arato-teste:${leadId}`).digest("hex");
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

export async function enviarPropostasDeTesteArato(empresaId: string) {
  if (process.env.ARATO_PROPOSTAS_AUTOMATICAS !== "true") return;
  const agora = Date.now();
  const contatos = await prisma.aratoOportunidade.findMany({
    where: {
      empresa_id: empresaId, interesse: "TESTE", email: { not: null },
      criado_em: { lte: new Date(agora - 11 * 86400000), gte: new Date(agora - 14 * 86400000) },
      propostas: { none: {} },
    },
    select: { id: true, email: true },
  });
  if (contatos.length) {
    const catalogo = await consultarCatalogoArato();
    const pacote = catalogo.estado === "ok" && catalogo.dados.pacotes.find(item => item.id === "gestao");
    if (pacote) for (const contato of contatos) {
      const id = idPropostaAutomatica(contato.id);
      const nonce = randomUUID();
      if (!linkPublicoArato(id, nonce)) break;
      await prisma.$transaction([prisma.aratoProposta.createMany({
        skipDuplicates: true,
        data: {
          id, empresa_id: empresaId, oportunidade_id: contato.id, pacote_id: pacote.id, pacote_nome: pacote.nome,
          mensalidade: pacote.preco_mensal, total_mensal: pacote.preco_mensal, adicionais: [],
          publicada_em: new Date(), publica_ate: new Date(agora + 7 * 86400000),
          publicacao_nonce: nonce, email_publicacao: contato.email,
        },
      }), avancarFaseCrm(prisma, {
        empresa_id: empresaId, id: contato.id, propostas: { some: { id } },
      }, "PROPOSTA")]);
    }
  }

  const pendentes = await prisma.aratoProposta.findMany({
    where: {
      empresa_id: empresaId, oportunidade: { interesse: "TESTE" },
      publica_ate: { gt: new Date() }, aceite_registrado_em: null, convite_enviado_em: null, email_publicacao: { not: null },
    },
    select: { id: true, oportunidade_id: true, publicacao_nonce: true, email_publicacao: true },
  });
  for (const proposta of pendentes) {
    if (proposta.id !== idPropostaAutomatica(proposta.oportunidade_id) || !proposta.publicacao_nonce || !proposta.email_publicacao) continue;
    const link = linkPublicoArato(proposta.id, proposta.publicacao_nonce);
    if (link && await enviarEmailArato(proposta.email_publicacao, "Proposta Arato para continuar após o teste",
      `Consulte sua proposta do Arato: ${link}\n\nRaccolto • Gestão Arato`, `arato-proposta-${proposta.publicacao_nonce}`)) {
      await prisma.aratoProposta.updateMany({ where: {
        id: proposta.id, empresa_id: empresaId, publicacao_nonce: proposta.publicacao_nonce,
      }, data: { convite_enviado_em: new Date() } });
    }
  }
}
