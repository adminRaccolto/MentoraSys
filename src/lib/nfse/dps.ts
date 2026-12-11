// Montagem da DPS (Declaração de Prestação de Serviço) no leiaute 1.01 do Sistema Nacional NFS-e.
// O XML é gerado já na forma canônica (sem espaços entre tags, elementos vazios com fechamento
// explícito) para que o digest calculado sobre esta string seja o mesmo que a Sefin recalcula.

export const NS_NFSE = "http://www.sped.fazenda.gov.br/nfse";
export const VERSAO_DPS = "1.01";
export const VERSAO_APLICATIVO = "MentoraSys-1.0";

export type Ambiente = "PRODUCAO" | "HOMOLOGACAO";

export interface EnderecoNacional {
  cMun: string;
  cep: string;
  logradouro: string;
  numero: string;
  complemento?: string | null;
  bairro: string;
}

export type TotalTributos =
  | { tipo: "percentual"; federal: number; estadual: number; municipal: number }
  | { tipo: "simples"; percentual: number }
  | { tipo: "nao_informar" };

export interface DadosDps {
  ambiente: Ambiente;
  dhEmi: Date;
  serie: string;
  numero: number;
  competencia: string; // AAAA-MM-DD
  municipioEmissor: string;
  prestador: {
    cnpj: string;
    inscricaoMunicipal?: string | null;
    opSimpNac: "1" | "2" | "3";
    regApTribSN?: string | null;
    regEspTrib: string;
  };
  tomador: {
    tipo: "CNPJ" | "CPF";
    documento: string;
    nome: string;
    endereco?: EnderecoNacional | null;
    telefone?: string | null;
    email?: string | null;
  };
  servico: {
    localPrestacao: string;
    cTribNac: string;
    cTribMun?: string | null;
    descricao: string;
    cNBS?: string | null;
    informacoesComplementares?: string | null;
  };
  valores: {
    vServ: number;
    tribISSQN: string;
    tpRetISSQN: string;
    pAliq?: number | null;
    pisCofins?: {
      cst: string;
      base: number;
      aliqPis: number;
      aliqCofins: number;
      valorPis: number;
      valorCofins: number;
      tpRet: string;
    } | null;
    retCP?: number | null;
    retIRRF?: number | null;
    retCSLL?: number | null;
    totalTributos: TotalTributos;
  };
  ibscbs: {
    indFinal: string;
    cIndOp: string;
    tpOper?: string | null;
    cst: string;
    cClassTrib: string;
  };
}

const escapar = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\r/g, "&#xD;");

const SUBSTITUICOES: Record<string, string> = {
  "–": "-", "—": "-", "‘": "'", "’": "'", "“": '"', "”": '"', "•": "-", "…": "...", " ": " ",
};

// TSString aceita apenas caracteres de U+0020 a U+00FF, sem espaço no início/fim
export function textoSimples(v: string, max: number): string {
  const s = v
    .replace(/[–—‘’“”•… ]/g, (c) => SUBSTITUICOES[c])
    .replace(/[^ -ÿ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return s.slice(0, max).trim();
}

// TSStringComQuebraDeLinha: mantém quebras de linha
export function textoComQuebras(v: string, max: number): string {
  const s = v
    .replace(/\r\n?/g, "\n")
    .replace(/[–—‘’“”•… ]/g, (c) => SUBSTITUICOES[c])
    .replace(/[^\n -ÿ]/g, " ")
    .split("\n").map((l) => l.replace(/ +/g, " ").trim()).join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return s.slice(0, max).trim();
}

const so = (v: string) => v.replace(/\D/g, "");
export const dec2 = (v: number) => (Math.round(v * 100) / 100).toFixed(2);

function el(nome: string, conteudo: string | null | undefined): string {
  if (conteudo == null || conteudo === "") return "";
  return `<${nome}>${conteudo}</${nome}>`;
}
const txt = (nome: string, v: string | null | undefined) => (v == null || v === "" ? "" : el(nome, escapar(v)));

// Data/hora no fuso de Brasília (UTC-03:00, sem horário de verão desde 2019)
export function dataHoraBrasilia(d: Date): string {
  const local = new Date(d.getTime() - 3 * 3600_000);
  return `${local.toISOString().slice(0, 19)}-03:00`;
}

// Id = "DPS" + município emissor (7) + tipo de inscrição (1=CPF, 2=CNPJ) + inscrição (14) + série (5) + número (15)
export function idDps(municipio: string, cnpj: string, serie: string, numero: number): string {
  return `DPS${municipio}2${so(cnpj).padStart(14, "0")}${serie.padStart(5, "0")}${String(numero).padStart(15, "0")}`;
}

function endereco(e: EnderecoNacional): string {
  return (
    "<end>" +
    `<endNac>${el("cMun", e.cMun)}${el("CEP", so(e.cep))}</endNac>` +
    txt("xLgr", textoSimples(e.logradouro, 255)) +
    txt("nro", textoSimples(e.numero, 60)) +
    txt("xCpl", e.complemento ? textoSimples(e.complemento, 156) : null) +
    txt("xBairro", textoSimples(e.bairro, 60)) +
    "</end>"
  );
}

function totalTributos(t: TotalTributos): string {
  if (t.tipo === "percentual") {
    return `<totTrib><pTotTrib>${el("pTotTribFed", dec2(t.federal))}${el("pTotTribEst", dec2(t.estadual))}${el("pTotTribMun", dec2(t.municipal))}</pTotTrib></totTrib>`;
  }
  if (t.tipo === "simples") return `<totTrib>${el("pTotTribSN", dec2(t.percentual))}</totTrib>`;
  return "<totTrib><indTotTrib>0</indTotTrib></totTrib>";
}

// Retorna o elemento <infDPS> (com o namespace herdado já declarado, como na forma canônica exclusiva)
export function montarInfDps(d: DadosDps): { id: string; infDps: string } {
  const id = idDps(d.municipioEmissor, d.prestador.cnpj, d.serie, d.numero);
  const p = d.prestador;
  const t = d.tomador;
  const v = d.valores;
  const pc = v.pisCofins;

  const prest =
    "<prest>" +
    el("CNPJ", so(p.cnpj)) +
    txt("IM", p.inscricaoMunicipal ? textoSimples(p.inscricaoMunicipal, 15) : null) +
    "<regTrib>" +
    el("opSimpNac", p.opSimpNac) +
    (p.opSimpNac === "3" && p.regApTribSN ? el("regApTribSN", p.regApTribSN) : "") +
    el("regEspTrib", p.regEspTrib) +
    "</regTrib>" +
    "</prest>";

  const fone = t.telefone ? so(t.telefone) : "";
  const toma =
    "<toma>" +
    el(t.tipo, so(t.documento)) +
    txt("xNome", textoSimples(t.nome, 300)) +
    (t.endereco ? endereco(t.endereco) : "") +
    (fone.length >= 6 && fone.length <= 20 ? el("fone", fone) : "") +
    txt("email", t.email ? textoSimples(t.email, 80) : null) +
    "</toma>";

  const infoCompl = d.servico.informacoesComplementares
    ? `<infoCompl>${txt("xInfComp", textoSimples(d.servico.informacoesComplementares, 2000))}</infoCompl>`
    : "";

  const serv =
    "<serv>" +
    `<locPrest>${el("cLocPrestacao", d.servico.localPrestacao)}</locPrest>` +
    "<cServ>" +
    el("cTribNac", d.servico.cTribNac) +
    el("cTribMun", d.servico.cTribMun) +
    txt("xDescServ", textoComQuebras(d.servico.descricao, 2000)) +
    el("cNBS", d.servico.cNBS) +
    "</cServ>" +
    infoCompl +
    "</serv>";

  const tribFed =
    pc || v.retCP || v.retIRRF || v.retCSLL
      ? "<tribFed>" +
        (pc
          ? "<piscofins>" +
            el("CST", pc.cst) +
            el("vBCPisCofins", dec2(pc.base)) +
            el("pAliqPis", dec2(pc.aliqPis)) +
            el("pAliqCofins", dec2(pc.aliqCofins)) +
            el("vPis", dec2(pc.valorPis)) +
            el("vCofins", dec2(pc.valorCofins)) +
            el("tpRetPisCofins", pc.tpRet) +
            "</piscofins>"
          : "") +
        (v.retCP ? el("vRetCP", dec2(v.retCP)) : "") +
        (v.retIRRF ? el("vRetIRRF", dec2(v.retIRRF)) : "") +
        (v.retCSLL ? el("vRetCSLL", dec2(v.retCSLL)) : "") +
        "</tribFed>"
      : "";

  const valores =
    "<valores>" +
    `<vServPrest>${el("vServ", dec2(v.vServ))}</vServPrest>` +
    "<trib>" +
    "<tribMun>" +
    el("tribISSQN", v.tribISSQN) +
    el("tpRetISSQN", v.tpRetISSQN) +
    (v.pAliq != null ? el("pAliq", dec2(v.pAliq)) : "") +
    "</tribMun>" +
    tribFed +
    totalTributos(v.totalTributos) +
    "</trib>" +
    "</valores>";

  const ibscbs =
    "<IBSCBS>" +
    el("finNFSe", "0") +
    el("indFinal", d.ibscbs.indFinal) +
    el("cIndOp", d.ibscbs.cIndOp) +
    el("tpOper", d.ibscbs.tpOper) +
    el("indDest", "0") +
    "<valores><trib><gIBSCBS>" +
    el("CST", d.ibscbs.cst) +
    el("cClassTrib", d.ibscbs.cClassTrib) +
    "</gIBSCBS></trib></valores>" +
    "</IBSCBS>";

  const infDps =
    `<infDPS xmlns="${NS_NFSE}" Id="${id}">` +
    el("tpAmb", d.ambiente === "PRODUCAO" ? "1" : "2") +
    el("dhEmi", dataHoraBrasilia(d.dhEmi)) +
    el("verAplic", VERSAO_APLICATIVO) +
    el("serie", d.serie) +
    el("nDPS", String(d.numero)) +
    el("dCompet", d.competencia) +
    el("tpEmit", "1") +
    el("cLocEmi", d.municipioEmissor) +
    prest +
    toma +
    serv +
    valores +
    ibscbs +
    "</infDPS>";

  return { id, infDps };
}
