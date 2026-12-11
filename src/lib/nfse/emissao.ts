import "server-only";
import { prisma } from "@/lib/prisma";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { descriptografar } from "@/lib/cripto";
import { lerCertificadoA1 } from "@/lib/certificado-a1";
import { cargaFederalLP, PARAMETROS_LP_PADRAO } from "@/lib/regime-tributario";
import { montarInfDps, idDps, type Ambiente, type DadosDps, type EnderecoNacional, type TotalTributos } from "./dps";
import { assinarDps } from "./assinatura";
import { enviarDps, consultarChavePorDps, consultarNfse, FalhaComunicacaoSefin, type ErroSefin } from "./sefin";

// Valores de retenção de até R$ 10,00 são dispensados (IRRF e PIS/COFINS/CSLL — Lei 10.833/2003, art. 31, §3º)
const LIMITE_DISPENSA_RETENCAO = 10;

export class ErroEmissao extends Error {}

export interface OpcoesEmissao {
  perfilId: string;
  descricao: string;
  issRetido: boolean;
  aplicarRetencoesFederais: boolean;
  informacoesComplementares?: string | null;
}

const so = (v: string | null | undefined) => (v ?? "").replace(/\D/g, "");
const arred = (v: number) => Math.round(v * 100) / 100;
const num = (v: { toString(): string } | null | undefined) => (v == null ? null : Number(v));

// ─── Certificado ──────────────────────────────────────────────────────────────

export async function carregarCertificado(empresaId: string) {
  const cfg = await prisma.configFiscal.findUnique({ where: { empresa_id: empresaId } });
  if (!cfg?.certificado_path || !cfg.certificado_senha) {
    throw new ErroEmissao("Nenhum certificado A1 cadastrado. Envie em Contabilidade e Tributação → Dados fiscais.");
  }
  const { data, error } = await supabaseAdmin.storage.from("certificados").download(cfg.certificado_path);
  if (error || !data) throw new ErroEmissao("Não foi possível ler o certificado guardado. Envie o arquivo novamente.");
  const cert = lerCertificadoA1(Buffer.from(await data.arrayBuffer()), descriptografar(cfg.certificado_senha));
  const agora = new Date();
  if (cert.validade < agora) {
    throw new ErroEmissao(
      `O certificado digital venceu em ${cert.validade.toLocaleDateString("pt-BR")}. Envie o certificado renovado em Contabilidade e Tributação → Dados fiscais.`,
    );
  }
  if (cert.inicioValidade > agora) throw new ErroEmissao("O certificado digital ainda não está válido.");
  return cert;
}

// ─── Município do tomador ─────────────────────────────────────────────────────

async function municipioPorCep(cep: string): Promise<string | null> {
  try {
    const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const j = (await r.json()) as { ibge?: string; erro?: boolean };
    return j.erro || !j.ibge || !/^\d{7}$/.test(j.ibge) ? null : j.ibge;
  } catch {
    return null;
  }
}

// ─── Cálculo dos tributos da nota ─────────────────────────────────────────────

type Perfil = NonNullable<Awaited<ReturnType<typeof prisma.perfilTributario.findFirst>>>;
type Config = NonNullable<Awaited<ReturnType<typeof prisma.configFiscal.findFirst>>>;

export interface ResumoTributos {
  valores: DadosDps["valores"];
  retencoes: { iss: number; irrf: number; pis: number; cofins: number; csll: number; inss: number };
  valorLiquido: number;
}

export function calcularTributos(perfil: Perfil, cfg: Config, valor: number, tomadorPJ: boolean, op: Pick<OpcoesEmissao, "issRetido" | "aplicarRetencoesFederais">): ResumoTributos {
  const opSimp = cfg.op_simples_nacional as "1" | "2" | "3";
  const regAp = cfg.regime_apuracao_sn ?? "1";
  const aliqIss = num(perfil.aliquota_iss);

  // ISS
  const tpRetISSQN = op.issRetido ? "2" : "1";
  if (op.issRetido) {
    if (perfil.trib_issqn !== "1") throw new ErroEmissao("Não há retenção de ISS em serviço imune, de exportação ou sem incidência.");
    if (opSimp === "2") throw new ErroEmissao("MEI não pode ter ISS retido.");
    if (cfg.regime_especial !== "0") throw new ErroEmissao("Com regime especial de tributação o ISS não pode ser retido.");
  }
  let exigeAliquota = false;
  if (perfil.trib_issqn === "1") {
    if (opSimp === "1") exigeAliquota = !cfg.convenio_ativo && cfg.regime_especial === "0";
    else if (opSimp === "3" && regAp === "1") exigeAliquota = op.issRetido;
    else if (opSimp === "3") exigeAliquota = !cfg.convenio_ativo;
  }
  if (exigeAliquota && aliqIss == null) {
    throw new ErroEmissao(`Informe a alíquota do ISS no serviço "${perfil.nome}" (Contabilidade e Tributação → Serviços).`);
  }
  const pAliq = exigeAliquota ? aliqIss : null;
  const iss = op.issRetido && aliqIss != null ? arred((valor * aliqIss) / 100) : 0;

  // Federais (só para quem está fora do Simples)
  const foraDoSimples = opSimp === "1";
  const aplicar = foraDoSimples && tomadorPJ && op.aplicarRetencoesFederais;
  const pct = (v: { toString(): string } | null) => (aplicar ? arred((valor * (num(v) ?? 0)) / 100) : 0);
  const irrfBruto = pct(perfil.ret_irrf);
  const irrf = irrfBruto > LIMITE_DISPENSA_RETENCAO ? irrfBruto : 0;
  let [pis, cofins, csll] = [pct(perfil.ret_pis), pct(perfil.ret_cofins), pct(perfil.ret_csll)];
  if (pis + cofins + csll <= LIMITE_DISPENSA_RETENCAO) [pis, cofins, csll] = [0, 0, 0];
  const inss = pct(perfil.ret_inss);

  let pisCofins: DadosDps["valores"]["pisCofins"] = null;
  if (foraDoSimples && perfil.cst_pis_cofins) {
    const aliqPis = num(perfil.aliquota_pis) ?? 0;
    const aliqCofins = num(perfil.aliquota_cofins) ?? 0;
    const tpRet = !pis && !cofins && !csll ? "0"
      : pis && cofins && csll ? "3"
      : pis && cofins ? "4"
      : pis && csll ? "9"
      : cofins && csll ? "7"
      : pis ? "5"
      : cofins ? "6"
      : "8";
    pisCofins = {
      cst: perfil.cst_pis_cofins,
      base: valor,
      aliqPis,
      aliqCofins,
      valorPis: arred((valor * aliqPis) / 100),
      valorCofins: arred((valor * aliqCofins) / 100),
      tpRet,
    };
  } else if (pis || cofins || csll) {
    throw new ErroEmissao(`Para reter PIS/COFINS/CSLL informe o CST de PIS/COFINS no serviço "${perfil.nome}".`);
  }

  // Total aproximado de tributos (Lei 12.741)
  let totalTributos: TotalTributos;
  if (opSimp === "1") {
    const federal = num(perfil.p_tot_trib_fed) ?? (cfg.regime_tributario === "LUCRO_PRESUMIDO"
      ? cargaFederalLP({
          ...PARAMETROS_LP_PADRAO,
          aliqPis: Number(cfg.lp_aliq_pis), aliqCofins: Number(cfg.lp_aliq_cofins),
          presuncaoIrpj: Number(cfg.lp_presuncao_irpj), presuncaoCsll: Number(cfg.lp_presuncao_csll),
          aliqIrpj: Number(cfg.lp_aliq_irpj), aliqCsll: Number(cfg.lp_aliq_csll),
        })
      : null);
    if (federal == null) throw new ErroEmissao(`Informe a carga tributária aproximada no serviço "${perfil.nome}".`);
    totalTributos = { tipo: "percentual", federal, estadual: num(perfil.p_tot_trib_est) ?? 0, municipal: num(perfil.p_tot_trib_mun) ?? aliqIss ?? 0 };
  } else if (opSimp === "3") {
    const p = num(cfg.aliquota_simples);
    if (p == null) throw new ErroEmissao("Informe a alíquota efetiva do Simples em Contabilidade e Tributação → Dados fiscais.");
    totalTributos = { tipo: "simples", percentual: p };
  } else {
    totalTributos = { tipo: "nao_informar" };
  }

  const totalRetido = iss + irrf + pis + cofins + csll + inss;
  if (totalRetido > valor) throw new ErroEmissao("As retenções superam o valor do serviço.");

  return {
    valores: {
      vServ: valor,
      tribISSQN: perfil.trib_issqn,
      tpRetISSQN,
      pAliq,
      pisCofins,
      retCP: inss || null,
      retIRRF: irrf || null,
      retCSLL: csll || null,
      totalTributos,
    },
    retencoes: { iss, irrf, pis, cofins, csll, inss },
    valorLiquido: arred(valor - totalRetido),
  };
}

// ─── Dados da nota ────────────────────────────────────────────────────────────

export async function prepararDps(notaId: string, empresaId: string, op: OpcoesEmissao) {
  const [nota, cfg, perfil, empresa] = await Promise.all([
    prisma.notaFiscal.findFirst({ where: { id: notaId, empresa_id: empresaId }, include: { cliente: true } }),
    prisma.configFiscal.findUnique({ where: { empresa_id: empresaId } }),
    prisma.perfilTributario.findFirst({ where: { id: op.perfilId, empresa_id: empresaId } }),
    prisma.empresa.findUnique({ where: { id: empresaId }, select: { cnpj: true } }),
  ]);
  if (!nota) throw new ErroEmissao("Nota não encontrada");
  if (nota.nfse_chave_acesso) throw new ErroEmissao("Esta nota já tem NFS-e emitida.");
  if (nota.status === "CANCELADA") throw new ErroEmissao("Nota cancelada.");
  if (!cfg?.municipio_ibge) throw new ErroEmissao("Preencha os dados fiscais da empresa em Contabilidade e Tributação.");
  if (!perfil || !perfil.ativo) throw new ErroEmissao("Selecione um serviço tributário ativo.");
  if (!perfil.ibscbs_cst || !perfil.ibscbs_class_trib || !perfil.ibscbs_ind_operacao) {
    throw new ErroEmissao(`Complete a classificação do IBS/CBS no serviço "${perfil.nome}".`);
  }
  const cnpjEmpresa = so(empresa?.cnpj);
  if (cnpjEmpresa.length !== 14) throw new ErroEmissao("Cadastre o CNPJ da empresa em Configurações.");

  const c = nota.cliente;
  const doc = so(c.cpf_cnpj);
  if (doc.length !== 14 && doc.length !== 11) throw new ErroEmissao(`O cliente "${c.nome}" está sem CPF/CNPJ válido no cadastro.`);
  const tomadorPJ = doc.length === 14;

  let endereco: EnderecoNacional | null = null;
  const faltando = [
    !so(c.cep) && "CEP", !c.logradouro?.trim() && "logradouro", !c.numero?.trim() && "número", !c.bairro?.trim() && "bairro",
  ].filter(Boolean) as string[];
  if (faltando.length) {
    throw new ErroEmissao(`Complete o endereço do cliente "${c.nome}": falta ${faltando.join(", ")}.`);
  }
  let cMun = c.municipio_ibge;
  if (!cMun) {
    cMun = await municipioPorCep(so(c.cep));
    if (!cMun) throw new ErroEmissao(`Não foi possível identificar o município pelo CEP ${c.cep} do cliente "${c.nome}". Confira o CEP.`);
    await prisma.cliente.update({ where: { id: c.id }, data: { municipio_ibge: cMun } });
  }
  endereco = { cMun, cep: so(c.cep), logradouro: c.logradouro!, numero: c.numero!, complemento: c.complemento, bairro: c.bairro! };

  const competencia = nota.competencia.toISOString().slice(0, 10);
  const hoje = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
  if (competencia > hoje) throw new ErroEmissao("A competência da nota não pode ser futura.");

  const descricao = (op.descricao || nota.descricao || perfil.descricao_servico || "").trim();
  if (!descricao) throw new ErroEmissao("Informe a descrição do serviço.");

  const tributos = calcularTributos(perfil, cfg, Number(nota.valor), tomadorPJ, op);
  const ambiente = cfg.ambiente as Ambiente;

  return {
    nota,
    cfg,
    perfil,
    ambiente,
    tributos,
    montar: (numero: number): DadosDps => ({
      ambiente,
      // Alguns segundos no passado evitam rejeição por relógio adiantado em relação à Sefin
      dhEmi: new Date(Date.now() - 60_000),
      serie: cfg.serie_dps,
      numero,
      competencia,
      municipioEmissor: cfg.municipio_ibge!,
      prestador: {
        cnpj: cnpjEmpresa,
        inscricaoMunicipal: cfg.inscricao_municipal,
        opSimpNac: cfg.op_simples_nacional as "1" | "2" | "3",
        regApTribSN: cfg.regime_apuracao_sn,
        regEspTrib: cfg.regime_especial,
      },
      tomador: { tipo: tomadorPJ ? "CNPJ" : "CPF", documento: doc, nome: c.nome, endereco, telefone: c.telefone, email: c.email },
      servico: {
        localPrestacao: cfg.municipio_ibge!,
        cTribNac: perfil.codigo_trib_nacional,
        cTribMun: perfil.codigo_trib_municipal,
        descricao,
        cNBS: perfil.codigo_nbs,
        informacoesComplementares: op.informacoesComplementares,
      },
      valores: tributos.valores,
      ibscbs: {
        indFinal: perfil.ibscbs_ind_final,
        cIndOp: perfil.ibscbs_ind_operacao!,
        tpOper: perfil.ibscbs_tp_oper,
        cst: perfil.ibscbs_cst!,
        cClassTrib: perfil.ibscbs_class_trib!,
      },
    }),
  };
}

// ─── Emissão ──────────────────────────────────────────────────────────────────

export type ResultadoEmissaoNota =
  | { ok: true; numero: string | null; chaveAcesso: string; alertas: ErroSefin[] }
  | { ok: false; erros: ErroSefin[]; pendente?: boolean };

const formatarErros = (erros: ErroSefin[]) =>
  erros.map((e) => `${e.codigo ? `${e.codigo}: ` : ""}${e.descricao}${e.complemento ? ` (${e.complemento})` : ""}`).join("\n");

export async function emitirNota(notaId: string, empresaId: string, op: OpcoesEmissao): Promise<ResultadoEmissaoNota> {
  const prep = await prepararDps(notaId, empresaId, op);
  const { nota, cfg, ambiente } = prep;
  const cert = await carregarCertificado(empresaId);
  const cred = { chavePem: cert.chavePem, cadeiaPem: cert.cadeiaPem };

  // Reaproveita o número quando a nota já foi enviada antes (rejeição ou falta de resposta)
  const reaproveita = nota.dps_numero != null && nota.nfse_ambiente === ambiente && nota.dps_serie === cfg.serie_dps;
  let numero: number;
  if (reaproveita) {
    numero = nota.dps_numero!;
    const chave = await consultarChavePorDps(ambiente, cred, idDps(cfg.municipio_ibge!, prep.montar(numero).prestador.cnpj, cfg.serie_dps, numero)).catch(() => null);
    if (chave) {
      const xml = await consultarNfse(ambiente, cred, chave).catch(() => null);
      return registrarSucesso(notaId, prep, chave, xml ?? "", []);
    }
  } else {
    const campo = ambiente === "PRODUCAO" ? "proximo_dps_producao" : "proximo_dps_homologacao";
    const atualizado = await prisma.configFiscal.update({
      where: { empresa_id: empresaId },
      data: { [campo]: { increment: 1 } },
      select: { proximo_dps_producao: true, proximo_dps_homologacao: true },
    });
    numero = atualizado[campo] - 1;
    await prisma.notaFiscal.update({
      where: { id: notaId },
      data: { dps_numero: numero, dps_serie: cfg.serie_dps, nfse_ambiente: ambiente, perfil_tributario_id: prep.perfil.id },
    });
  }

  const { id, infDps } = montarInfDps(prep.montar(numero));
  const dps = assinarDps(infDps, id, cert.chavePem, cert.certificadoBase64);

  try {
    const r = await enviarDps(ambiente, cred, dps);
    if (r.ok) return registrarSucesso(notaId, prep, r.chaveAcesso, r.nfseXml, r.alertas);
    await prisma.notaFiscal.update({
      where: { id: notaId },
      data: { nfse_rejeicao: formatarErros(r.erros), perfil_tributario_id: prep.perfil.id },
    });
    return { ok: false, erros: r.erros };
  } catch (e) {
    if (!(e instanceof FalhaComunicacaoSefin)) throw e;
    const msg = `${e.message}. Clique em emitir novamente: o sistema confere se a nota chegou a ser gerada antes de reenviar.`;
    await prisma.notaFiscal.update({ where: { id: notaId }, data: { nfse_rejeicao: msg } });
    return { ok: false, pendente: true, erros: [{ codigo: "", descricao: msg }] };
  }
}

async function registrarSucesso(
  notaId: string,
  prep: Awaited<ReturnType<typeof prepararDps>>,
  chave: string,
  xml: string,
  alertas: ErroSefin[],
): Promise<ResultadoEmissaoNota> {
  const numero = xml.match(/<nNFSe>(\d+)<\/nNFSe>/)?.[1] ?? null;
  await prisma.notaFiscal.update({
    where: { id: notaId },
    data: {
      status: prep.nota.status === "PAGA" ? "PAGA" : "EMITIDA",
      numero: prep.nota.numero ?? numero,
      numero_nfse: numero,
      nfse_chave_acesso: chave,
      nfse_xml: xml || null,
      nfse_provider: "nacional",
      nfse_rejeicao: null,
      data_emissao: new Date(),
      codigo_servico: prep.perfil.codigo_trib_nacional,
      aliquota_iss: prep.perfil.aliquota_iss,
      perfil_tributario_id: prep.perfil.id,
    },
  });
  return { ok: true, numero, chaveAcesso: chave, alertas };
}
