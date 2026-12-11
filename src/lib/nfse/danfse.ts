import "server-only";
import QRCode from "qrcode";
import { prisma } from "@/lib/prisma";
import type { jsPDF as JsPDF } from "jspdf";
import { lerNfse, type Endereco, type NfseLida } from "./leitor-nfse";

export const urlConsultaPublica = (chave: string) => `https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=${chave}`;

const AZUL: [number, number, number] = [27, 79, 114];
const TEXTO: [number, number, number] = [30, 41, 59];
const ROTULO: [number, number, number] = [100, 116, 139];
const BORDA: [number, number, number] = [203, 213, 225];
const FUNDO: [number, number, number] = [241, 245, 249];

const M = 8; // margem
const L = 210 - 2 * M; // largura útil

const moeda = (v: number | null | undefined) => (v == null ? "-" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
const pct = (v: number | null | undefined) => (v == null ? "-" : `${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`);
const dataBR = (v: string | null) => (v ? v.slice(0, 10).split("-").reverse().join("/") : "-");
const dataHoraBR = (v: string | null) => (v ? `${dataBR(v)} ${v.slice(11, 19)}` : "-");

function documento(v: string | null) {
  if (!v) return "-";
  if (/^\d{14}$/.test(v)) return v.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
  if (/^\d{11}$/.test(v)) return v.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
  return v;
}
const cep = (v: string | null) => (v && /^\d{8}$/.test(v) ? `${v.slice(0, 5)}-${v.slice(5)}` : v ?? "-");
const enderecoTexto = (e: Endereco) =>
  [e.logradouro, e.numero, e.complemento, e.bairro].filter(Boolean).join(", ") || "-";

const SIMPLES: Record<string, string> = { "1": "Não optante", "2": "Optante - MEI", "3": "Optante - ME/EPP" };
const APURACAO: Record<string, string> = {
  "1": "Federais e municipal pelo SN",
  "2": "Federais pelo SN e ISSQN fora do SN",
  "3": "Federais e municipal fora do SN",
};
const TRIB_ISS: Record<string, string> = { "1": "Operação tributável", "2": "Imunidade", "3": "Exportação de serviço", "4": "Não incidência" };
const RET_ISS: Record<string, string> = { "1": "Não retido", "2": "Retido pelo tomador", "3": "Retido pelo intermediário" };
const RET_PISCOFINS: Record<string, string> = {
  "0": "Não retidos", "1": "PIS/COFINS retidos", "2": "PIS/COFINS não retidos", "3": "PIS/COFINS/CSLL retidos",
  "4": "PIS/COFINS retidos, CSLL não", "5": "PIS retido", "6": "COFINS retida", "7": "COFINS/CSLL retidos",
  "8": "CSLL retida", "9": "PIS/CSLL retidos",
};

interface Coluna {
  w: number; // fração da largura
  rotulo: string;
  valor: string;
}

class Pagina {
  y = M;
  constructor(private doc: JsPDF) {}

  titulo(t: string) {
    this.quebra(6);
    const d = this.doc;
    d.setFillColor(...FUNDO);
    d.setDrawColor(...BORDA);
    d.rect(M, this.y, L, 5, "FD");
    d.setFont("helvetica", "bold");
    d.setFontSize(7.5);
    d.setTextColor(...AZUL);
    d.text(t, M + 1.5, this.y + 3.5);
    this.y += 5;
  }

  linha(cols: Coluna[], minAltura = 8) {
    const d = this.doc;
    d.setFontSize(8);
    const larguras = cols.map((c) => c.w * L);
    const textos = cols.map((c, i) => d.splitTextToSize(c.valor || "-", larguras[i] - 3) as string[]);
    const altura = Math.max(minAltura, ...textos.map((t) => 5 + t.length * 3.4));
    this.quebra(altura);
    let x = M;
    cols.forEach((c, i) => {
      d.setDrawColor(...BORDA);
      d.rect(x, this.y, larguras[i], altura);
      d.setFont("helvetica", "normal");
      d.setFontSize(5.8);
      d.setTextColor(...ROTULO);
      d.text(c.rotulo.toUpperCase(), x + 1.5, this.y + 2.6);
      d.setFontSize(8);
      d.setTextColor(...TEXTO);
      d.text(textos[i], x + 1.5, this.y + 5.9);
      x += larguras[i];
    });
    this.y += altura;
  }

  espaco(h = 2) {
    this.y += h;
  }

  private quebra(h: number) {
    if (this.y + h > 297 - M - 8) {
      this.doc.addPage();
      this.y = M;
    }
  }
}

async function imagemLogo(url: string | null | undefined): Promise<{ dados: string; formato: "PNG" | "JPEG" } | null> {
  if (!url) return null;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) return null;
    const tipo = r.headers.get("content-type") ?? "";
    const formato = tipo.includes("png") ? "PNG" : tipo.includes("jpeg") || tipo.includes("jpg") ? "JPEG" : null;
    if (!formato) return null;
    return { dados: `data:${tipo};base64,${Buffer.from(await r.arrayBuffer()).toString("base64")}`, formato };
  } catch {
    return null;
  }
}

export interface OpcoesDanfse {
  logoUrl?: string | null;
  municipioTomador?: string | null;
  cancelada?: boolean;
}

export async function gerarDanfse(xml: string, op: OpcoesDanfse = {}): Promise<{ pdf: Buffer; nfse: NfseLida }> {
  const n = lerNfse(xml);
  const { jsPDF, GState } = await import("jspdf");
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const p = new Pagina(doc);

  // Cabeçalho: logo · título · QR code
  const logo = await imagemLogo(op.logoUrl);
  const alturaCab = 26;
  doc.setDrawColor(...BORDA);
  doc.rect(M, M, L, alturaCab);
  if (logo) {
    try {
      const props = doc.getImageProperties(logo.dados);
      const h = 18;
      const w = Math.min(45, (props.width / props.height) * h);
      doc.addImage(logo.dados, logo.formato, M + 3, M + (alturaCab - h) / 2, w, h);
    } catch {
      /* logo inválida: segue sem */
    }
  }
  doc.setTextColor(...AZUL);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("DANFSe v1.0", 105, M + 9, { align: "center" });
  doc.setFontSize(8.5);
  doc.setFont("helvetica", "normal");
  doc.text("Documento Auxiliar da NFS-e", 105, M + 14, { align: "center" });
  doc.setTextColor(...TEXTO);
  doc.setFontSize(7);
  doc.text(n.ambiente === "PRODUCAO" ? "Ambiente de produção" : "Ambiente de homologação — sem valor fiscal", 105, M + 19, { align: "center" });
  if (n.chaveAcesso) {
    const qr = await QRCode.toDataURL(urlConsultaPublica(n.chaveAcesso), { margin: 0, width: 240, errorCorrectionLevel: "M" });
    doc.addImage(qr, "PNG", M + L - 24, M + 2, 22, 22);
  }
  p.y = M + alturaCab;

  p.linha([{ w: 1, rotulo: "Chave de acesso da NFS-e", valor: (n.chaveAcesso ?? "-").replace(/(\d{4})(?=\d)/g, "$1 ") }]);
  p.linha([
    { w: 0.16, rotulo: "Número da NFS-e", valor: n.numero ?? "-" },
    { w: 0.16, rotulo: "Competência", valor: dataBR(n.competencia) },
    { w: 0.24, rotulo: "Data e hora da emissão da NFS-e", valor: dataHoraBR(n.dhProcessamento) },
    { w: 0.12, rotulo: "Número da DPS", valor: n.numeroDps ?? "-" },
    { w: 0.08, rotulo: "Série", valor: n.serieDps ?? "-" },
    { w: 0.24, rotulo: "Data e hora da emissão da DPS", valor: dataHoraBR(n.dhEmissao) },
  ]);
  p.espaco();

  const e = n.emitente;
  p.titulo("EMITENTE DA NFS-e — PRESTADOR DO SERVIÇO");
  p.linha([
    { w: 0.25, rotulo: "CNPJ / CPF", valor: documento(e.documento) },
    { w: 0.2, rotulo: "Inscrição municipal", valor: e.im ?? "-" },
    { w: 0.2, rotulo: "Telefone", valor: e.fone ?? "-" },
    { w: 0.35, rotulo: "E-mail", valor: e.email ?? "-" },
  ]);
  p.linha([{ w: 1, rotulo: "Nome / nome empresarial", valor: [e.nome, e.fantasia && `(${e.fantasia})`].filter(Boolean).join(" ") }]);
  p.linha([
    { w: 0.55, rotulo: "Endereço", valor: enderecoTexto(e.endereco) },
    { w: 0.3, rotulo: "Município", valor: [n.municipioEmissao, e.endereco.uf].filter(Boolean).join(" - ") || "-" },
    { w: 0.15, rotulo: "CEP", valor: cep(e.endereco.cep) },
  ]);
  p.linha([
    { w: 0.35, rotulo: "Simples Nacional na data de competência", valor: SIMPLES[n.regime.opSimpNac ?? ""] ?? "-" },
    { w: 0.65, rotulo: "Regime de apuração tributária pelo SN", valor: n.regime.opSimpNac === "3" ? APURACAO[n.regime.regApTribSN ?? ""] ?? "-" : "-" },
  ]);
  p.espaco();

  const t = n.tomador;
  p.titulo("TOMADOR DO SERVIÇO");
  p.linha([
    { w: 0.25, rotulo: "CNPJ / CPF / NIF", valor: documento(t.documento) },
    { w: 0.2, rotulo: "Inscrição municipal", valor: t.im ?? "-" },
    { w: 0.2, rotulo: "Telefone", valor: t.fone ?? "-" },
    { w: 0.35, rotulo: "E-mail", valor: t.email ?? "-" },
  ]);
  p.linha([{ w: 1, rotulo: "Nome / nome empresarial", valor: t.nome ?? "-" }]);
  p.linha([
    { w: 0.55, rotulo: "Endereço", valor: enderecoTexto(t.endereco) },
    { w: 0.3, rotulo: "Município", valor: op.municipioTomador ?? t.endereco.municipio ?? "-" },
    { w: 0.15, rotulo: "CEP", valor: cep(t.endereco.cep) },
  ]);
  p.espaco();

  const s = n.servico;
  p.titulo("SERVIÇO PRESTADO");
  p.linha([
    { w: 0.6, rotulo: "Código de tributação nacional", valor: [s.cTribNac, s.xTribNac].filter(Boolean).join(" - ") },
    { w: 0.2, rotulo: "Código de tributação municipal", valor: [s.cTribMun, s.xTribMun].filter(Boolean).join(" - ") || "-" },
    { w: 0.2, rotulo: "Local da prestação", valor: n.localPrestacao ?? "-" },
  ]);
  if (s.cNBS) p.linha([{ w: 1, rotulo: "Código NBS", valor: [s.cNBS, s.xNBS].filter(Boolean).join(" - ") }]);
  p.linha([{ w: 1, rotulo: "Descrição do serviço", valor: s.descricao ?? "-" }], 10);
  p.espaco();

  const i = n.iss;
  p.titulo("TRIBUTAÇÃO MUNICIPAL (ISSQN)");
  p.linha([
    { w: 0.22, rotulo: "Tributação do ISSQN", valor: TRIB_ISS[i.tributacao ?? ""] ?? "-" },
    { w: 0.22, rotulo: "Município de incidência", valor: n.localIncidencia ?? "-" },
    { w: 0.17, rotulo: "Retenção do ISSQN", valor: RET_ISS[i.retencao ?? ""] ?? "-" },
    { w: 0.15, rotulo: "Base de cálculo", valor: moeda(i.base) },
    { w: 0.1, rotulo: "Alíquota", valor: pct(i.aliquota) },
    { w: 0.14, rotulo: "ISSQN apurado", valor: moeda(i.valor) },
  ]);
  p.espaco();

  const f = n.federais;
  p.titulo("TRIBUTAÇÃO FEDERAL");
  p.linha([
    { w: 0.14, rotulo: "IRRF retido", valor: moeda(f.irrf) },
    { w: 0.14, rotulo: "INSS retido", valor: moeda(f.cp) },
    { w: 0.14, rotulo: "CSLL retida", valor: moeda(f.csll) },
    { w: 0.16, rotulo: `PIS ${f.aliqPis != null ? `(${pct(f.aliqPis)})` : ""}`, valor: moeda(f.pis) },
    { w: 0.16, rotulo: `COFINS ${f.aliqCofins != null ? `(${pct(f.aliqCofins)})` : ""}`, valor: moeda(f.cofins) },
    { w: 0.26, rotulo: "Retenção PIS/COFINS/CSLL", valor: f.tpRet ? RET_PISCOFINS[f.tpRet] ?? f.tpRet : "-" },
  ]);
  p.espaco();

  if (n.ibscbs) {
    const b = n.ibscbs;
    p.titulo("IBS E CBS (REFORMA TRIBUTÁRIA)");
    p.linha([
      { w: 0.2, rotulo: "CST / Classif. trib.", valor: [b.cst, b.cClassTrib].filter(Boolean).join(" / ") || "-" },
      { w: 0.25, rotulo: "Localidade de incidência", valor: b.localidade ?? "-" },
      { w: 0.15, rotulo: "Base de cálculo", valor: moeda(b.base) },
      { w: 0.14, rotulo: `IBS UF ${b.pIbsUf != null ? `(${pct(b.pIbsUf)})` : ""}`, valor: moeda(b.vIbsUf) },
      { w: 0.13, rotulo: `IBS Mun. ${b.pIbsMun != null ? `(${pct(b.pIbsMun)})` : ""}`, valor: moeda(b.vIbsMun) },
      { w: 0.13, rotulo: `CBS ${b.pCbs != null ? `(${pct(b.pCbs)})` : ""}`, valor: moeda(b.vCbs) },
    ]);
    p.espaco();
  }

  const tot = n.totais;
  p.titulo("VALOR TOTAL DA NFS-e");
  p.linha([
    { w: 0.2, rotulo: "Valor do serviço", valor: moeda(tot.servico) },
    { w: 0.2, rotulo: "Desconto incondicionado", valor: moeda(tot.descontoIncond) },
    { w: 0.2, rotulo: "Desconto condicionado", valor: moeda(tot.descontoCond) },
    { w: 0.2, rotulo: "Total das retenções", valor: moeda(tot.retencoes) },
    { w: 0.2, rotulo: "Valor líquido", valor: moeda(tot.liquido) },
  ]);
  p.espaco();

  const ta = n.tributosAproximados;
  p.titulo("TOTAIS APROXIMADOS DOS TRIBUTOS (LEI 12.741/2012)");
  if (ta.simples != null) {
    p.linha([{ w: 1, rotulo: "Alíquota aproximada do Simples Nacional", valor: pct(ta.simples) }]);
  } else if (ta.federal != null || ta.estadual != null || ta.municipal != null) {
    const fmt = ta.valores ? moeda : pct;
    p.linha([
      { w: 1 / 3, rotulo: "Federais", valor: fmt(ta.federal) },
      { w: 1 / 3, rotulo: "Estaduais", valor: fmt(ta.estadual) },
      { w: 1 / 3, rotulo: "Municipais", valor: fmt(ta.municipal) },
    ]);
  } else {
    p.linha([{ w: 1, rotulo: "Tributos", valor: "Não informados" }]);
  }
  p.espaco();

  const info = [s.informacoes, n.outrasInformacoes].filter(Boolean).join("\n");
  p.titulo("INFORMAÇÕES COMPLEMENTARES");
  p.linha([{ w: 1, rotulo: "", valor: info || "-" }], 10);

  // Rodapé e marcas d'água em todas as páginas
  const paginas = doc.getNumberOfPages();
  for (let pg = 1; pg <= paginas; pg++) {
    doc.setPage(pg);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.5);
    doc.setTextColor(...ROTULO);
    doc.text(
      `Consulte a autenticidade em www.nfse.gov.br/ConsultaPublica informando a chave de acesso.   Página ${pg}/${paginas}`,
      105, 297 - M, { align: "center" },
    );
    const marcas = [op.cancelada && "CANCELADA", n.ambiente !== "PRODUCAO" && "SEM VALOR FISCAL"].filter(Boolean) as string[];
    if (marcas.length) {
      doc.saveGraphicsState();
      doc.setGState(new GState({ opacity: 0.13 }));
      doc.setFont("helvetica", "bold");
      doc.setFontSize(54);
      doc.setTextColor(op.cancelada ? 200 : 100, op.cancelada ? 30 : 116, op.cancelada ? 30 : 139);
      marcas.forEach((m, k) => doc.text(m, 105, 160 + k * 30, { align: "center", angle: 35 }));
      doc.restoreGraphicsState();
    }
  }

  return { pdf: Buffer.from(doc.output("arraybuffer")), nfse: n };
}

export async function danfseDaNota(notaId: string, empresaId: string) {
  const [nota, empresa] = await Promise.all([
    prisma.notaFiscal.findFirst({
      where: { id: notaId, empresa_id: empresaId },
      select: { nfse_xml: true, status: true, cliente: { select: { cidade: true, estado: true } } },
    }),
    prisma.empresa.findUnique({ where: { id: empresaId }, select: { logo_url: true } }),
  ]);
  if (!nota?.nfse_xml) return null;
  const { cidade, estado } = nota.cliente;
  return gerarDanfse(nota.nfse_xml, {
    logoUrl: empresa?.logo_url,
    municipioTomador: cidade ? `${cidade}${estado ? ` - ${estado}` : ""}` : null,
    cancelada: nota.status === "CANCELADA",
  });
}
