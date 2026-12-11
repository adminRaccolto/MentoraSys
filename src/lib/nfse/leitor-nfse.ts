// Leitura dos campos da NFS-e autorizada (XML devolvido pela Sefin) para o DANFSe e conferências.
// O XML é gerado pela Sefin num formato estável; uma leitura por seções evita depender de um parser.

const desescapar = (v: string) =>
  v.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#xD;/gi, "\r").replace(/&amp;/g, "&");

function secao(xml: string | null, tag: string): string | null {
  if (!xml) return null;
  const m = xml.match(new RegExp(`<(?:\\w+:)?${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${tag}>`));
  return m ? m[1] : null;
}

function valor(xml: string | null, tag: string): string | null {
  const s = secao(xml, tag);
  return s == null ? null : desescapar(s.trim());
}

const numero = (xml: string | null, tag: string) => {
  const v = valor(xml, tag);
  return v == null || v === "" ? null : Number(v);
};

export interface Endereco {
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  municipio: string | null;
  uf: string | null;
  cep: string | null;
}

export interface NfseLida {
  chaveAcesso: string | null;
  numero: string | null;
  numeroDps: string | null;
  serieDps: string | null;
  competencia: string | null;
  dhEmissao: string | null;
  dhProcessamento: string | null;
  ambiente: "PRODUCAO" | "HOMOLOGACAO";
  municipioEmissao: string | null;
  localPrestacao: string | null;
  localIncidencia: string | null;
  emitente: { documento: string | null; im: string | null; nome: string | null; fantasia: string | null; endereco: Endereco; fone: string | null; email: string | null };
  tomador: { documento: string | null; im: string | null; nome: string | null; endereco: Endereco; fone: string | null; email: string | null };
  regime: { opSimpNac: string | null; regApTribSN: string | null; regEspTrib: string | null };
  servico: { cTribNac: string | null; xTribNac: string | null; cTribMun: string | null; xTribMun: string | null; cNBS: string | null; xNBS: string | null; descricao: string | null; informacoes: string | null };
  iss: { tributacao: string | null; retencao: string | null; base: number | null; aliquota: number | null; valor: number | null };
  federais: { cst: string | null; base: number | null; aliqPis: number | null; aliqCofins: number | null; pis: number | null; cofins: number | null; tpRet: string | null; irrf: number | null; cp: number | null; csll: number | null };
  ibscbs: {
    cst: string | null; cClassTrib: string | null; localidade: string | null; base: number | null;
    pIbsUf: number | null; pIbsMun: number | null; pCbs: number | null;
    vIbsUf: number | null; vIbsMun: number | null; vIbs: number | null; vCbs: number | null;
  } | null;
  totais: { servico: number | null; descontoIncond: number | null; descontoCond: number | null; retencoes: number | null; liquido: number | null };
  tributosAproximados: { federal: number | null; estadual: number | null; municipal: number | null; simples: number | null; valores: boolean };
  outrasInformacoes: string | null;
}

function endereco(bloco: string | null): Endereco {
  return {
    logradouro: valor(bloco, "xLgr"),
    numero: valor(bloco, "nro"),
    complemento: valor(bloco, "xCpl"),
    bairro: valor(bloco, "xBairro"),
    municipio: valor(bloco, "xCidade") ?? valor(bloco, "cMun"),
    uf: valor(bloco, "UF"),
    cep: valor(bloco, "CEP"),
  };
}

export function lerNfse(xml: string): NfseLida {
  const inf = secao(xml, "infNFSe") ?? xml;
  const emit = secao(inf, "emit");
  const dps = secao(inf, "infDPS");
  const toma = secao(dps, "toma");
  const serv = secao(dps, "serv");
  const valDps = secao(dps, "valores");
  const tribMun = secao(valDps, "tribMun");
  const tribFed = secao(valDps, "tribFed");
  const totTrib = secao(valDps, "totTrib");
  // Os valores calculados pela Sefin ficam no grupo <valores> do infNFSe, fora da DPS
  const infSemDps = inf.replace(/<(?:\w+:)?DPS[\s>][\s\S]*<\/(?:\w+:)?DPS>/, "");
  const valNfse = secao(infSemDps, "valores");
  const ibsNfse = secao(infSemDps, "IBSCBS");
  const ibsDps = secao(dps, "IBSCBS");
  const idNfse = xml.match(/Id="NFS(\d{50})"/)?.[1] ?? null;

  return {
    chaveAcesso: idNfse,
    numero: valor(infSemDps, "nNFSe"),
    numeroDps: valor(dps, "nDPS"),
    serieDps: valor(dps, "serie"),
    competencia: valor(dps, "dCompet"),
    dhEmissao: valor(dps, "dhEmi"),
    dhProcessamento: valor(infSemDps, "dhProc"),
    ambiente: valor(dps, "tpAmb") === "1" ? "PRODUCAO" : "HOMOLOGACAO",
    municipioEmissao: valor(infSemDps, "xLocEmi"),
    localPrestacao: valor(infSemDps, "xLocPrestacao"),
    localIncidencia: valor(infSemDps, "xLocIncid"),
    emitente: {
      documento: valor(emit, "CNPJ") ?? valor(emit, "CPF"),
      im: valor(emit, "IM"),
      nome: valor(emit, "xNome"),
      fantasia: valor(emit, "xFant"),
      endereco: endereco(secao(emit, "enderNac")),
      fone: valor(emit, "fone"),
      email: valor(emit, "email"),
    },
    tomador: {
      documento: valor(toma, "CNPJ") ?? valor(toma, "CPF") ?? valor(toma, "NIF"),
      im: valor(toma, "IM"),
      nome: valor(toma, "xNome"),
      endereco: endereco(secao(toma, "end")),
      fone: valor(toma, "fone"),
      email: valor(toma, "email"),
    },
    regime: {
      opSimpNac: valor(secao(dps, "regTrib"), "opSimpNac"),
      regApTribSN: valor(secao(dps, "regTrib"), "regApTribSN"),
      regEspTrib: valor(secao(dps, "regTrib"), "regEspTrib"),
    },
    servico: {
      cTribNac: valor(serv, "cTribNac"),
      xTribNac: valor(infSemDps, "xTribNac"),
      cTribMun: valor(serv, "cTribMun"),
      xTribMun: valor(infSemDps, "xTribMun"),
      cNBS: valor(serv, "cNBS"),
      xNBS: valor(infSemDps, "xNBS"),
      descricao: valor(serv, "xDescServ"),
      informacoes: valor(serv, "xInfComp"),
    },
    iss: {
      tributacao: valor(tribMun, "tribISSQN"),
      retencao: valor(tribMun, "tpRetISSQN"),
      base: numero(valNfse, "vBC"),
      aliquota: numero(valNfse, "pAliqAplic"),
      valor: numero(valNfse, "vISSQN"),
    },
    federais: {
      cst: valor(secao(tribFed, "piscofins"), "CST"),
      base: numero(tribFed, "vBCPisCofins"),
      aliqPis: numero(tribFed, "pAliqPis"),
      aliqCofins: numero(tribFed, "pAliqCofins"),
      pis: numero(tribFed, "vPis"),
      cofins: numero(tribFed, "vCofins"),
      tpRet: valor(tribFed, "tpRetPisCofins"),
      irrf: numero(tribFed, "vRetIRRF"),
      cp: numero(tribFed, "vRetCP"),
      csll: numero(tribFed, "vRetCSLL"),
    },
    ibscbs: ibsNfse || ibsDps
      ? {
          cst: valor(ibsDps, "CST"),
          cClassTrib: valor(ibsDps, "cClassTrib"),
          localidade: valor(ibsNfse, "xLocalidadeIncid"),
          base: numero(secao(ibsNfse, "valores"), "vBC"),
          pIbsUf: numero(ibsNfse, "pAliqEfetUF") ?? numero(ibsNfse, "pIBSUF"),
          pIbsMun: numero(ibsNfse, "pAliqEfetMun") ?? numero(ibsNfse, "pIBSMun"),
          pCbs: numero(ibsNfse, "pAliqEfetCBS") ?? numero(ibsNfse, "pCBS"),
          vIbsUf: numero(secao(ibsNfse, "gIBSUFTot"), "vIBSUF"),
          vIbsMun: numero(secao(ibsNfse, "gIBSMunTot"), "vIBSMun"),
          vIbs: numero(ibsNfse, "vIBSTot"),
          vCbs: numero(secao(ibsNfse, "gCBS"), "vCBS"),
        }
      : null,
    totais: {
      servico: numero(secao(valDps, "vServPrest"), "vServ"),
      descontoIncond: numero(valDps, "vDescIncond"),
      descontoCond: numero(valDps, "vDescCond"),
      retencoes: numero(valNfse, "vTotalRet"),
      liquido: numero(valNfse, "vLiq"),
    },
    tributosAproximados: {
      federal: numero(totTrib, "pTotTribFed") ?? numero(totTrib, "vTotTribFed"),
      estadual: numero(totTrib, "pTotTribEst") ?? numero(totTrib, "vTotTribEst"),
      municipal: numero(totTrib, "pTotTribMun") ?? numero(totTrib, "vTotTribMun"),
      simples: numero(totTrib, "pTotTribSN"),
      valores: !!secao(totTrib, "vTotTrib"),
    },
    outrasInformacoes: valor(infSemDps, "xOutInf"),
  };
}
