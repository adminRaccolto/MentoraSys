"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { verificarPermissao, obterEmpresaAtiva } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { registrar } from "@/lib/auditoria";
import { criptografar } from "@/lib/cripto";
import { lerCertificadoA1 } from "@/lib/certificado-a1";
import { REGIMES_TRIBUTARIOS, OP_SIMPLES_POR_REGIME, optanteSimples } from "@/lib/regime-tributario";

const so = (re: RegExp, msg: string) => z.string().trim().regex(re, msg);
const opcional = <T extends z.ZodTypeAny>(s: T) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), s.optional());
const percentual = opcional(z.coerce.number().min(0, "Mínimo 0").max(100, "Máximo 100"));
const percentualObrig = z.coerce.number().min(0, "Mínimo 0").max(100, "Máximo 100");

// ─── Dados fiscais da empresa ─────────────────────────────────────────────────

const schemaDadosFiscais = z.object({
  inscricao_municipal: opcional(z.string().trim().max(15, "Máximo 15 caracteres")),
  municipio_ibge: so(/^\d{7}$/, "Código IBGE tem 7 dígitos"),
  regime_tributario: z.enum(REGIMES_TRIBUTARIOS),
  regime_apuracao_sn: opcional(z.enum(["1", "2", "3"])),
  regime_especial: z.enum(["0", "1", "2", "3", "4", "5", "6", "9"]),
  convenio_ativo: z.boolean(),
  aliquota_simples: percentual,
  ambiente: z.enum(["HOMOLOGACAO", "PRODUCAO"]),
  versao_leiaute: z.enum(["1.01"]),
  serie_dps: so(/^\d{1,5}$/, "Série numérica de até 5 dígitos"),
  proximo_dps_homologacao: z.coerce.number().int().min(1),
  proximo_dps_producao: z.coerce.number().int().min(1),
  lp_aliq_pis: percentualObrig,
  lp_aliq_cofins: percentualObrig,
  lp_presuncao_irpj: percentualObrig,
  lp_presuncao_csll: percentualObrig,
  lp_aliq_irpj: percentualObrig,
  lp_aliq_irpj_adicional: percentualObrig,
  lp_limite_adicional_mensal: z.coerce.number().min(0, "Mínimo 0"),
  lp_aliq_csll: percentualObrig,
});

export async function salvarDadosFiscais(input: z.input<typeof schemaDadosFiscais>) {
  await verificarPermissao("configuracoes", "editar");
  const empresaId = await obterEmpresaAtiva();
  const parsed = schemaDadosFiscais.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0].message };
  const d = parsed.data;

  const dados = {
    inscricao_municipal: d.inscricao_municipal ?? null,
    municipio_ibge: d.municipio_ibge,
    regime_tributario: d.regime_tributario,
    op_simples_nacional: OP_SIMPLES_POR_REGIME[d.regime_tributario],
    regime_apuracao_sn: d.regime_tributario === "SIMPLES_NACIONAL" ? (d.regime_apuracao_sn ?? "1") : null,
    regime_especial: d.regime_especial,
    convenio_ativo: d.convenio_ativo,
    aliquota_simples: optanteSimples(d.regime_tributario) ? (d.aliquota_simples ?? null) : null,
    lp_aliq_pis: d.lp_aliq_pis,
    lp_aliq_cofins: d.lp_aliq_cofins,
    lp_presuncao_irpj: d.lp_presuncao_irpj,
    lp_presuncao_csll: d.lp_presuncao_csll,
    lp_aliq_irpj: d.lp_aliq_irpj,
    lp_aliq_irpj_adicional: d.lp_aliq_irpj_adicional,
    lp_limite_adicional_mensal: d.lp_limite_adicional_mensal,
    lp_aliq_csll: d.lp_aliq_csll,
    ambiente: d.ambiente,
    versao_leiaute: d.versao_leiaute,
    serie_dps: d.serie_dps,
    proximo_dps_homologacao: d.proximo_dps_homologacao,
    proximo_dps_producao: d.proximo_dps_producao,
  };
  await prisma.configFiscal.upsert({
    where: { empresa_id: empresaId },
    update: dados,
    create: { empresa_id: empresaId, ...dados },
  });

  await registrar({ recurso: "tributacao", acao: "salvar_dados_fiscais", registroId: empresaId, detalhes: { ambiente: d.ambiente, regime: d.regime_tributario } });
  revalidatePath("/tributacao");
  revalidatePath("/financeiro/impostos");
  return { ok: true as const };
}

// ─── Certificado digital A1 ───────────────────────────────────────────────────

export async function enviarCertificado(formData: FormData) {
  try {
    return await gravarCertificado(formData);
  } catch (e) {
    console.error("[certificado]", e);
    return { ok: false as const, error: `Erro ao enviar o certificado: ${e instanceof Error ? e.message : String(e)}` };
  }
}

async function gravarCertificado(formData: FormData) {
  await verificarPermissao("configuracoes", "editar");
  const empresaId = await obterEmpresaAtiva();

  const file = formData.get("file");
  const senha = String(formData.get("senha") ?? "");
  if (!(file instanceof File)) return { ok: false as const, error: "Selecione o arquivo do certificado" };
  if (!/\.(pfx|p12)$/i.test(file.name)) return { ok: false as const, error: "Formato inválido. Use o arquivo .pfx ou .p12 do certificado A1" };
  if (file.size > 1024 * 1024) return { ok: false as const, error: "Arquivo muito grande para um certificado A1" };
  if (!senha) return { ok: false as const, error: "Informe a senha do certificado" };

  const buffer = Buffer.from(await file.arrayBuffer());
  let cert;
  try {
    cert = lerCertificadoA1(buffer, senha);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Certificado inválido" };
  }
  if (cert.validade < new Date()) {
    return { ok: false as const, error: `Certificado vencido em ${cert.validade.toLocaleDateString("pt-BR")}` };
  }

  const empresa = await prisma.empresa.findUnique({ where: { id: empresaId }, select: { cnpj: true } });
  const cnpjEmpresa = (empresa?.cnpj ?? "").replace(/\D/g, "");
  if (cert.cnpj && cnpjEmpresa && cert.cnpj !== cnpjEmpresa) {
    return { ok: false as const, error: "O CNPJ do certificado é diferente do CNPJ da empresa ativa" };
  }

  const path = `${empresaId}/certificado.pfx`;
  const { error } = await supabaseAdmin.storage
    .from("certificados")
    .upload(path, buffer, { upsert: true, contentType: "application/x-pkcs12" });
  if (error) return { ok: false as const, error: `Erro ao guardar o certificado: ${error.message}` };

  const dados = {
    certificado_path: path,
    certificado_senha: criptografar(senha),
    certificado_titular: cert.titular,
    certificado_cnpj: cert.cnpj,
    certificado_validade: cert.validade,
  };
  await prisma.configFiscal.upsert({
    where: { empresa_id: empresaId },
    update: dados,
    create: { empresa_id: empresaId, ...dados },
  });

  await registrar({ recurso: "tributacao", acao: "enviar_certificado", registroId: empresaId, detalhes: { validade: cert.validade } });
  revalidatePath("/tributacao");
  return {
    ok: true as const,
    certificado: { titular: cert.titular, cnpj: cert.cnpj, validade: cert.validade.toISOString() },
  };
}

export async function removerCertificadoFiscal() {
  await verificarPermissao("configuracoes", "editar");
  const empresaId = await obterEmpresaAtiva();

  await supabaseAdmin.storage.from("certificados").remove([`${empresaId}/certificado.pfx`]);
  await prisma.configFiscal.updateMany({
    where: { empresa_id: empresaId },
    data: { certificado_path: null, certificado_senha: null, certificado_titular: null, certificado_cnpj: null, certificado_validade: null },
  });

  await registrar({ recurso: "tributacao", acao: "remover_certificado", registroId: empresaId });
  revalidatePath("/tributacao");
  return { ok: true as const };
}

// ─── Perfis tributários (serviços) ────────────────────────────────────────────

const schemaPerfil = z
  .object({
    nome: z.string().trim().min(2, "Informe um nome").max(80),
    padrao: z.boolean(),
    ativo: z.boolean(),
    codigo_trib_nacional: so(/^\d{6}$/, "Código de tributação nacional tem 6 dígitos"),
    codigo_trib_municipal: opcional(so(/^\d{3}$/, "Código de tributação municipal tem 3 dígitos")),
    codigo_nbs: opcional(so(/^\d{9}$/, "Código NBS tem 9 dígitos")),
    descricao_servico: opcional(z.string().trim().max(2000)),
    trib_issqn: z.enum(["1", "2", "3", "4"]),
    aliquota_iss: percentual,
    ret_issqn: z.enum(["1", "2", "3"]),
    cst_pis_cofins: opcional(so(/^\d{2}$/, "CST PIS/COFINS tem 2 dígitos")),
    aliquota_pis: percentual,
    aliquota_cofins: percentual,
    ret_pis_cofins: opcional(z.enum(["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"])),
    ret_pis: percentual,
    ret_cofins: percentual,
    ret_irrf: percentual,
    ret_csll: percentual,
    ret_inss: percentual,
    ibscbs_cst: so(/^\d{3}$/, "CST do IBS/CBS tem 3 dígitos"),
    ibscbs_class_trib: so(/^\d{6}$/, "cClassTrib tem 6 dígitos"),
    ibscbs_ind_operacao: so(/^\d{6}$/, "Indicador da operação (cIndOp) tem 6 dígitos"),
    ibscbs_ind_final: z.enum(["0", "1"]),
    ibscbs_tp_oper: opcional(z.enum(["1", "2", "3", "4", "5"])),
    aliq_ref_cbs: percentual,
    aliq_ref_ibs_uf: percentual,
    aliq_ref_ibs_mun: percentual,
    p_tot_trib_fed: percentual,
    p_tot_trib_est: percentual,
    p_tot_trib_mun: percentual,
  })
  .refine((d) => d.ibscbs_class_trib.startsWith(d.ibscbs_cst), {
    message: "O cClassTrib deve começar pelos 3 dígitos do CST",
    path: ["ibscbs_class_trib"],
  });

export type PerfilTributarioInput = z.input<typeof schemaPerfil>;

export async function salvarPerfilTributario(id: string | null, input: PerfilTributarioInput) {
  await verificarPermissao("configuracoes", "editar");
  const empresaId = await obterEmpresaAtiva();
  const parsed = schemaPerfil.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0].message };
  const d = parsed.data;

  const dados = {
    nome: d.nome,
    padrao: d.padrao,
    ativo: d.ativo,
    codigo_trib_nacional: d.codigo_trib_nacional,
    codigo_trib_municipal: d.codigo_trib_municipal ?? null,
    codigo_nbs: d.codigo_nbs ?? null,
    descricao_servico: d.descricao_servico ?? null,
    trib_issqn: d.trib_issqn,
    aliquota_iss: d.aliquota_iss ?? null,
    ret_issqn: d.ret_issqn,
    cst_pis_cofins: d.cst_pis_cofins ?? null,
    aliquota_pis: d.aliquota_pis ?? null,
    aliquota_cofins: d.aliquota_cofins ?? null,
    ret_pis_cofins: d.ret_pis_cofins ?? null,
    ret_pis: d.ret_pis ?? null,
    ret_cofins: d.ret_cofins ?? null,
    ret_irrf: d.ret_irrf ?? null,
    ret_csll: d.ret_csll ?? null,
    ret_inss: d.ret_inss ?? null,
    ibscbs_cst: d.ibscbs_cst,
    ibscbs_class_trib: d.ibscbs_class_trib,
    ibscbs_ind_operacao: d.ibscbs_ind_operacao,
    ibscbs_ind_final: d.ibscbs_ind_final,
    ibscbs_tp_oper: d.ibscbs_tp_oper ?? null,
    aliq_ref_cbs: d.aliq_ref_cbs ?? null,
    aliq_ref_ibs_uf: d.aliq_ref_ibs_uf ?? null,
    aliq_ref_ibs_mun: d.aliq_ref_ibs_mun ?? null,
    p_tot_trib_fed: d.p_tot_trib_fed ?? null,
    p_tot_trib_est: d.p_tot_trib_est ?? null,
    p_tot_trib_mun: d.p_tot_trib_mun ?? null,
  };

  if (id) {
    const existe = await prisma.perfilTributario.findFirst({ where: { id, empresa_id: empresaId }, select: { id: true } });
    if (!existe) return { ok: false as const, error: "Serviço tributário não encontrado" };
  }

  const perfil = await prisma.$transaction(async (tx) => {
    if (d.padrao) {
      await tx.perfilTributario.updateMany({ where: { empresa_id: empresaId, padrao: true }, data: { padrao: false } });
    }
    return id
      ? tx.perfilTributario.update({ where: { id }, data: dados })
      : tx.perfilTributario.create({ data: { empresa_id: empresaId, ...dados } });
  });

  await registrar({
    recurso: "tributacao",
    acao: id ? "editar_perfil_tributario" : "criar_perfil_tributario",
    registroId: perfil.id,
    detalhes: { nome: d.nome, cTribNac: d.codigo_trib_nacional, aliquota_iss: d.aliquota_iss ?? null, cClassTrib: d.ibscbs_class_trib },
  });
  revalidatePath("/tributacao/servicos");
  return { ok: true as const, id: perfil.id };
}

export async function excluirPerfilTributario(id: string) {
  await verificarPermissao("configuracoes", "editar");
  const empresaId = await obterEmpresaAtiva();

  const perfil = await prisma.perfilTributario.findFirst({
    where: { id, empresa_id: empresaId },
    select: { id: true, nome: true, _count: { select: { notas_fiscais: true } } },
  });
  if (!perfil) return { ok: false as const, error: "Serviço tributário não encontrado" };
  if (perfil._count.notas_fiscais > 0) {
    return { ok: false as const, error: "Já há notas com este serviço. Desative em vez de excluir." };
  }

  await prisma.perfilTributario.delete({ where: { id } });
  await registrar({ recurso: "tributacao", acao: "excluir_perfil_tributario", registroId: id, detalhes: { nome: perfil.nome } });
  revalidatePath("/tributacao/servicos");
  return { ok: true as const };
}
