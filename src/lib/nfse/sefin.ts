import "server-only";
import { request } from "node:https";
import { gunzipSync, gzipSync } from "node:zlib";
import type { Ambiente } from "./dps";

const HOSTS: Record<Ambiente, string> = {
  HOMOLOGACAO: "sefin.producaorestrita.nfse.gov.br",
  PRODUCAO: "sefin.nfse.gov.br",
};
// Os dois prefixos respondem no servidor; o segundo só é usado se o primeiro não tiver a rota
const BASES = ["/SefinNacional", "/API/SefinNacional"];
const TIMEOUT_MS = 45_000;

export interface CredencialMtls {
  chavePem: string;
  cadeiaPem: string;
}

export interface ErroSefin {
  codigo: string;
  descricao: string;
  complemento?: string;
}

export class FalhaComunicacaoSefin extends Error {}

interface Resposta {
  status: number;
  corpo: unknown;
  texto: string;
}

async function chamar(ambiente: Ambiente, cred: CredencialMtls, metodo: "GET" | "POST" | "HEAD", caminho: string, corpo?: unknown): Promise<Resposta> {
  let r: Resposta | null = null;
  for (const base of BASES) {
    r = await chamarEm(ambiente, cred, metodo, `${base}${caminho}`, corpo);
    if (!(r.status === 404 && r.corpo === null)) return r;
  }
  return r!;
}

function chamarEm(ambiente: Ambiente, cred: CredencialMtls, metodo: "GET" | "POST" | "HEAD", caminho: string, corpo?: unknown): Promise<Resposta> {
  const payload = corpo === undefined ? undefined : Buffer.from(JSON.stringify(corpo), "utf8");
  return new Promise((resolve, reject) => {
    const req = request(
      {
        host: HOSTS[ambiente],
        path: caminho,
        method: metodo,
        key: cred.chavePem,
        cert: cred.cadeiaPem,
        timeout: TIMEOUT_MS,
        headers: {
          Accept: "application/json",
          ...(payload ? { "Content-Type": "application/json", "Content-Length": payload.length } : {}),
        },
      },
      (res) => {
        const partes: Buffer[] = [];
        res.on("data", (c: Buffer) => partes.push(c));
        res.on("end", () => {
          const texto = Buffer.concat(partes).toString("utf8");
          let json: unknown = null;
          try {
            json = texto ? JSON.parse(texto) : null;
          } catch {
            json = null;
          }
          resolve({ status: res.statusCode ?? 0, corpo: json, texto });
        });
      },
    );
    req.on("timeout", () => req.destroy(new FalhaComunicacaoSefin("A Sefin Nacional não respondeu a tempo")));
    req.on("error", (e) =>
      reject(e instanceof FalhaComunicacaoSefin ? e : new FalhaComunicacaoSefin(`Falha de comunicação com a Sefin Nacional: ${e.message}`)),
    );
    if (payload) req.write(payload);
    req.end();
  });
}

// A API varia a capitalização dos campos (chaveAcesso / ChaveAcesso), então a leitura é tolerante
function campo(obj: unknown, nome: string): unknown {
  if (!obj || typeof obj !== "object") return undefined;
  const alvo = nome.toLowerCase();
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) if (k.toLowerCase() === alvo) return v;
  return undefined;
}

function lerErros(corpo: unknown, texto: string, status: number): ErroSefin[] {
  const lista = campo(corpo, "erros") ?? campo(corpo, "erro");
  const itens = Array.isArray(lista) ? lista : lista ? [lista] : [];
  const erros = itens.map((e) => ({
    codigo: String(campo(e, "codigo") ?? ""),
    descricao: String(campo(e, "descricao") ?? campo(e, "mensagem") ?? ""),
    complemento: campo(e, "complemento") ? String(campo(e, "complemento")) : undefined,
  }));
  if (erros.length) return erros;
  const msg = campo(corpo, "message") ?? campo(corpo, "title") ?? texto.slice(0, 300);
  return [{ codigo: `HTTP ${status}`, descricao: String(msg || "Resposta inesperada da Sefin Nacional") }];
}

const descompactar = (b64: string) => gunzipSync(Buffer.from(b64, "base64")).toString("utf8");

export type ResultadoEmissao =
  | { ok: true; chaveAcesso: string; nfseXml: string; alertas: ErroSefin[] }
  | { ok: false; erros: ErroSefin[] };

export async function enviarDps(ambiente: Ambiente, cred: CredencialMtls, dpsXml: string): Promise<ResultadoEmissao> {
  const dpsXmlGZipB64 = gzipSync(Buffer.from(dpsXml, "utf8")).toString("base64");
  const r = await chamar(ambiente, cred, "POST", "/nfse", { dpsXmlGZipB64 });
  const chave = campo(r.corpo, "chaveAcesso");
  const xml = campo(r.corpo, "nfseXmlGZipB64");
  if (r.status >= 200 && r.status < 300 && typeof chave === "string" && typeof xml === "string") {
    const alertas = campo(r.corpo, "alertas");
    return {
      ok: true,
      chaveAcesso: chave,
      nfseXml: descompactar(xml),
      alertas: Array.isArray(alertas) ? lerErros({ erros: alertas }, "", r.status) : [],
    };
  }
  if (r.status >= 500) throw new FalhaComunicacaoSefin(`Sefin Nacional indisponível (HTTP ${r.status}). Tente novamente em instantes.`);
  return { ok: false, erros: lerErros(r.corpo, r.texto, r.status) };
}

// Chave de acesso da NFS-e gerada a partir de uma DPS (usada para conciliar quando o envio não teve resposta)
export async function consultarChavePorDps(ambiente: Ambiente, cred: CredencialMtls, idDps: string): Promise<string | null> {
  const r = await chamar(ambiente, cred, "GET", `/dps/${idDps}`);
  if (r.status === 404) return null;
  const chave = campo(r.corpo, "chaveAcesso");
  if (r.status >= 200 && r.status < 300 && typeof chave === "string") return chave;
  if (r.status >= 500) throw new FalhaComunicacaoSefin(`Sefin Nacional indisponível (HTTP ${r.status})`);
  return null;
}

export async function consultarNfse(ambiente: Ambiente, cred: CredencialMtls, chaveAcesso: string): Promise<string | null> {
  const r = await chamar(ambiente, cred, "GET", `/nfse/${chaveAcesso}`);
  const xml = campo(r.corpo, "nfseXmlGZipB64");
  if (r.status >= 200 && r.status < 300 && typeof xml === "string") return descompactar(xml);
  if (r.status >= 500) throw new FalhaComunicacaoSefin(`Sefin Nacional indisponível (HTTP ${r.status})`);
  return null;
}

export type ResultadoEvento = { ok: true; eventoXml: string } | { ok: false; erros: ErroSefin[] };

export async function registrarEvento(ambiente: Ambiente, cred: CredencialMtls, chaveAcesso: string, pedidoXml: string): Promise<ResultadoEvento> {
  const pedidoRegistroEventoXmlGZipB64 = gzipSync(Buffer.from(pedidoXml, "utf8")).toString("base64");
  const r = await chamar(ambiente, cred, "POST", `/nfse/${chaveAcesso}/eventos`, { pedidoRegistroEventoXmlGZipB64 });
  const xml = campo(r.corpo, "eventoXmlGZipB64");
  if (r.status >= 200 && r.status < 300 && typeof xml === "string") return { ok: true, eventoXml: descompactar(xml) };
  if (r.status >= 500 && !lerErros(r.corpo, "", r.status).some((e) => e.codigo && !e.codigo.startsWith("HTTP"))) {
    throw new FalhaComunicacaoSefin(`Sefin Nacional indisponível (HTTP ${r.status}). Tente novamente em instantes.`);
  }
  return { ok: false, erros: lerErros(r.corpo, r.texto, r.status) };
}

// XMLs dos eventos já vinculados à NFS-e (ex.: cancelamento feito pelo portal do Emissor Nacional)
export async function consultarEventos(ambiente: Ambiente, cred: CredencialMtls, chaveAcesso: string): Promise<string[]> {
  const r = await chamar(ambiente, cred, "GET", `/nfse/${chaveAcesso}/eventos`);
  if (r.status === 404) return [];
  if (r.status >= 500) throw new FalhaComunicacaoSefin(`Sefin Nacional indisponível (HTTP ${r.status})`);
  const lista = Array.isArray(r.corpo) ? r.corpo : (campo(r.corpo, "eventos") ?? campo(r.corpo, "listaEventos"));
  const itens = Array.isArray(lista) ? lista : lista ? [lista] : r.corpo ? [r.corpo] : [];
  return itens
    .map((e) => campo(e, "eventoXmlGZipB64") ?? campo(e, "arquivoXml"))
    .filter((x): x is string => typeof x === "string")
    .map((x) => {
      try {
        return descompactar(x);
      } catch {
        return Buffer.from(x, "base64").toString("utf8");
      }
    });
}
