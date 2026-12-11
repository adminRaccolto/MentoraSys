"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { verificarPermissao, obterEmpresaAtiva } from "@/lib/permissoes";
import { registrar } from "@/lib/auditoria";
import { prepararDps, emitirNota, carregarCertificado, ErroEmissao, type OpcoesEmissao } from "@/lib/nfse/emissao";
import { montarPedidoCancelamento, MOTIVOS_CANCELAMENTO, type MotivoCancelamento } from "@/lib/nfse/eventos";
import { assinarPedidoEvento } from "@/lib/nfse/assinatura";
import { registrarEvento, consultarEventos, consultarNfse, FalhaComunicacaoSefin } from "@/lib/nfse/sefin";
import type { Ambiente } from "@/lib/nfse/dps";

const schemaOpcoes = z.object({
  perfilId: z.string().min(1, "Selecione o serviço"),
  descricao: z.string().trim().min(1, "Informe a descrição do serviço").max(2000),
  issRetido: z.boolean(),
  aplicarRetencoesFederais: z.boolean(),
  informacoesComplementares: z.string().trim().max(2000).optional(),
});

function mensagem(e: unknown) {
  if (e instanceof ErroEmissao) return e.message;
  console.error("[nfse]", e);
  return e instanceof Error ? e.message : "Erro inesperado na emissão";
}

export async function previaNfse(notaId: string, input: OpcoesEmissao) {
  await verificarPermissao("faturamento", "editar");
  const empresaId = await obterEmpresaAtiva();
  const parsed = schemaOpcoes.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0].message };
  try {
    const prep = await prepararDps(notaId, empresaId, parsed.data);
    return {
      ok: true as const,
      ambiente: prep.ambiente,
      valor: Number(prep.nota.valor),
      retencoes: prep.tributos.retencoes,
      valorLiquido: prep.tributos.valorLiquido,
      aliquotaIssInformada: prep.tributos.valores.pAliq ?? null,
    };
  } catch (e) {
    return { ok: false as const, error: mensagem(e) };
  }
}

export async function emitirNfseNacional(notaId: string, input: OpcoesEmissao) {
  await verificarPermissao("faturamento", "editar");
  const empresaId = await obterEmpresaAtiva();
  const parsed = schemaOpcoes.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0].message };

  try {
    const r = await emitirNota(notaId, empresaId, parsed.data);
    await registrar({
      recurso: "faturamento",
      acao: r.ok ? "emitir_nfse_nacional" : "rejeicao_nfse_nacional",
      registroId: notaId,
      detalhes: r.ok ? { chave: r.chaveAcesso, numero: r.numero } : { erros: r.erros.map((e) => e.codigo || e.descricao).slice(0, 5) },
    });
    revalidatePath("/faturamento");
    if (r.ok) return { ok: true as const, numero: r.numero, alertas: r.alertas.map((a) => a.descricao) };
    return { ok: false as const, error: "A Sefin Nacional não aceitou a nota", erros: r.erros, pendente: !!r.pendente };
  } catch (e) {
    revalidatePath("/faturamento");
    return { ok: false as const, error: mensagem(e) };
  }
}

export async function xmlNfse(notaId: string) {
  await verificarPermissao("faturamento", "editar");
  const empresaId = await obterEmpresaAtiva();
  const nota = await prisma.notaFiscal.findFirst({
    where: { id: notaId, empresa_id: empresaId },
    select: { nfse_xml: true, nfse_chave_acesso: true, numero_nfse: true },
  });
  if (!nota?.nfse_xml) return { ok: false as const, error: "XML da NFS-e não disponível" };
  return { ok: true as const, xml: nota.nfse_xml, nome: `NFSe-${nota.numero_nfse ?? nota.nfse_chave_acesso}.xml` };
}

const schemaCancelamento = z.object({
  motivo: z.enum(Object.keys(MOTIVOS_CANCELAMENTO) as [MotivoCancelamento, ...MotivoCancelamento[]]),
  justificativa: z.string().trim().min(15, "A justificativa precisa ter ao menos 15 caracteres").max(255, "A justificativa pode ter até 255 caracteres"),
});

async function notaNacional(notaId: string, empresaId: string) {
  const nota = await prisma.notaFiscal.findFirst({
    where: { id: notaId, empresa_id: empresaId },
    select: { id: true, status: true, nfse_provider: true, nfse_chave_acesso: true, nfse_ambiente: true },
  });
  if (!nota?.nfse_chave_acesso || nota.nfse_provider !== "nacional") throw new ErroEmissao("Esta nota não tem NFS-e emitida pelo Emissor Nacional.");
  return { ...nota, chave: nota.nfse_chave_acesso, ambiente: (nota.nfse_ambiente ?? "PRODUCAO") as Ambiente };
}

const temCancelamento = (xmls: string[]) => xmls.find((x) => x.includes("e101101") || x.includes("e105102")) ?? null;

export async function cancelarNfseNacional(notaId: string, input: { motivo: MotivoCancelamento; justificativa: string }) {
  await verificarPermissao("faturamento", "editar");
  const empresaId = await obterEmpresaAtiva();
  const parsed = schemaCancelamento.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0].message };

  try {
    const nota = await notaNacional(notaId, empresaId);
    if (nota.status === "CANCELADA") return { ok: false as const, error: "Esta NFS-e já está cancelada." };
    const empresa = await prisma.empresa.findUnique({ where: { id: empresaId }, select: { cnpj: true } });
    const cert = await carregarCertificado(empresaId);
    const cred = { chavePem: cert.chavePem, cadeiaPem: cert.cadeiaPem };

    const { id, infPedReg } = montarPedidoCancelamento({
      ambiente: nota.ambiente,
      chaveAcesso: nota.chave,
      cnpjAutor: empresa?.cnpj ?? "",
      motivo: parsed.data.motivo,
      justificativa: parsed.data.justificativa,
    });
    const pedido = assinarPedidoEvento(infPedReg, id, cert.chavePem, cert.certificadoBase64);
    const r = await registrarEvento(nota.ambiente, cred, nota.chave, pedido);

    let eventoXml: string | null = r.ok ? r.eventoXml : null;
    if (!r.ok) {
      // A nota pode já ter sido cancelada antes (pelo portal ou numa tentativa sem resposta)
      eventoXml = temCancelamento(await consultarEventos(nota.ambiente, cred, nota.chave).catch(() => []));
      if (!eventoXml) {
        await registrar({ recurso: "faturamento", acao: "rejeicao_cancelamento_nfse", registroId: notaId, detalhes: { erros: r.erros.map((e) => e.codigo || e.descricao).slice(0, 5) } });
        return { ok: false as const, error: "A Sefin Nacional não aceitou o cancelamento", erros: r.erros };
      }
    }

    await prisma.notaFiscal.update({
      where: { id: notaId },
      data: { status: "CANCELADA", nfse_cancelamento_xml: eventoXml, nfse_cancelada_em: new Date() },
    });
    await registrar({
      recurso: "faturamento",
      acao: "cancelar_nfse_nacional",
      registroId: notaId,
      detalhes: { chave: nota.chave, motivo: parsed.data.motivo, justificativa: parsed.data.justificativa },
    });
    revalidatePath("/faturamento");
    return { ok: true as const };
  } catch (e) {
    if (e instanceof FalhaComunicacaoSefin) return { ok: false as const, error: e.message };
    return { ok: false as const, error: mensagem(e) };
  }
}

export async function sincronizarNfse(notaId: string) {
  await verificarPermissao("faturamento", "editar");
  const empresaId = await obterEmpresaAtiva();
  try {
    const nota = await notaNacional(notaId, empresaId);
    const cert = await carregarCertificado(empresaId);
    const cred = { chavePem: cert.chavePem, cadeiaPem: cert.cadeiaPem };
    const [xml, eventos] = await Promise.all([
      consultarNfse(nota.ambiente, cred, nota.chave),
      consultarEventos(nota.ambiente, cred, nota.chave),
    ]);
    const cancelamento = temCancelamento(eventos);
    const cancelou = !!cancelamento && nota.status !== "CANCELADA";

    await prisma.notaFiscal.update({
      where: { id: notaId },
      data: {
        ...(xml ? { nfse_xml: xml, numero_nfse: xml.match(/<nNFSe>(\d+)<\/nNFSe>/)?.[1] ?? undefined } : {}),
        ...(cancelou ? { status: "CANCELADA" as const, nfse_cancelamento_xml: cancelamento, nfse_cancelada_em: new Date() } : {}),
      },
    });
    if (cancelou) await registrar({ recurso: "faturamento", acao: "cancelamento_nfse_detectado", registroId: notaId, detalhes: { chave: nota.chave } });
    revalidatePath("/faturamento");
    return { ok: true as const, cancelada: !!cancelamento, xmlAtualizado: !!xml };
  } catch (e) {
    if (e instanceof FalhaComunicacaoSefin) return { ok: false as const, error: e.message };
    return { ok: false as const, error: mensagem(e) };
  }
}
