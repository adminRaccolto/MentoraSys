"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { verificarPermissao, obterEmpresaAtiva } from "@/lib/permissoes";
import { registrar } from "@/lib/auditoria";
import { prepararDps, emitirNota, ErroEmissao, type OpcoesEmissao } from "@/lib/nfse/emissao";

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
