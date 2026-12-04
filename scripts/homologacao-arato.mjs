import { readFile } from "node:fs/promises";
import { parseEnv, parseArgs } from "node:util";
import { baseApiGestaoArato } from "../src/lib/arato/endereco.mjs";

const { values } = parseArgs({
  options: {
    site: { type: "string", default: "https://www.arato.agr.br" },
    mentora: { type: "string", default: process.env.ARATO_GESTAO_PUBLIC_URL ?? "https://app.raccolto.com.br" },
    "env-agrofield": { type: "string" },
    "env-site": { type: "string" },
    "banco-mentora": { type: "boolean" },
  },
});

function origemHttps(valor, nome) {
  const url = URL.parse(valor);
  if (!url || url.protocol !== "https:" || url.username || url.password || url.search || url.hash) {
    throw new Error(`Informe um endereço HTTPS válido para ${nome}.`);
  }
  return url.origin;
}

const site = origemHttps(values.site, "o site");
const mentora = origemHttps(values.mentora, "o MentoraSys");
const arato = baseApiGestaoArato(process.env.ARATO_GESTAO_API_URL);
if (!arato) throw new Error("Informe um endereço HTTPS válido em ARATO_GESTAO_API_URL.");

const linhas = [];
function registrar(verificacao, resultado, detalhe = "") {
  linhas.push({ verificacao, resultado, detalhe });
}

async function obter(url, opcoes = {}) {
  return fetch(url, { ...opcoes, redirect: "manual", signal: AbortSignal.timeout(7000) });
}

async function verificar(rotulo, fn) {
  try { await fn(); }
  catch { registrar(rotulo, "pendente", "Falha de rede ou configuração indisponível."); }
}

function configuracao(rotulo, ambiente, nomes) {
  const ausentes = nomes.filter(nome => !ambiente[nome]?.trim());
  registrar(rotulo, ausentes.length ? "pendente" : "ok", ausentes.length ? `Ausentes no ambiente conferido: ${ausentes.join(", ")}.` : "Variáveis presentes.");
}

async function lerAmbiente(arquivo) {
  try { return parseEnv(await readFile(arquivo, "utf8")); }
  catch { throw new Error("Não foi possível ler o arquivo de ambiente informado."); }
}

const gruposMentora = [
  ["CRM e propostas no MentoraSys", ["ARATO_CRM_WEBHOOK_TOKEN", "ARATO_PROPOSTA_TOKEN_SECRET", "ARATO_RESEND_API_KEY", "ARATO_RESEND_FROM"]],
  ["Autentique no MentoraSys", ["AUTHENTIQUE_API_KEY", "ARATO_SIGNATARIO_AGB_EMAIL", "ARATO_SIGNATARIO_AGB_NOME", "ARATO_AUTHENTIQUE_WEBHOOK_SECRET"]],
  ["Asaas e rotina no MentoraSys", ["ARATO_ASAAS_API_KEY", "ARATO_ASAAS_WEBHOOK_TOKEN", "CRON_SECRET"]],
];
for (const [rotulo, nomes] of gruposMentora) configuracao(rotulo, process.env, nomes);

const ambienteAgro = values["env-agrofield"] ? await lerAmbiente(values["env-agrofield"]) : null;
if (ambienteAgro) configuracao("Envio de cadastros no AgroField", ambienteAgro, ["ARATO_CRM_WEBHOOK_URL", "ARATO_CRM_WEBHOOK_TOKEN", "CRON_SECRET"]);
if (values["env-site"]) configuracao("Formulário do site", await lerAmbiente(values["env-site"]), ["CRM_WEBHOOK_URL", "CRM_WEBHOOK_TOKEN"]);

const chave = process.env.GESTAO_ARATO_API_KEY?.trim();
for (const [rotulo, rota, confere] of [
  ["Catálogo", "catalogo", dados => dados?.ok === true && Array.isArray(dados.pacotes)],
  ["Carteira", "contas/comercial", dados => dados?.ok === true && dados.visao === "comercial"],
]) {
  await verificar(rotulo, async () => {
    if (!chave) return registrar(rotulo, "pendente", "Chave de gestão ausente no ambiente conferido.");
    const resposta = await obter(new URL(rota, arato), { headers: { "x-gestao-key": chave } });
    const dados = resposta.ok ? await resposta.json() : null;
    registrar(rotulo, resposta.ok && confere(dados) ? "ok" : "pendente", `HTTP ${resposta.status}.`);
  });
}

await verificar("Rota de ativação", async () => {
  const destino = new URL("contas/00000000-0000-4000-8000-000000000000/acesso-contrato", arato);
  const resposta = await obter(destino, { method: "OPTIONS" });
  registrar("Rota de ativação", resposta.ok && resposta.headers.get("allow")?.includes("PUT") ? "ok" : "pendente", `OPTIONS HTTP ${resposta.status}.`);
});

for (const [rotulo, url, esperados, opcoes] of [
  ["Demonstração no site", `${site}/demonstracao`, [200], {}],
  ["Vídeo da demonstração", `${site}/demonstracao/arato.mp4`, [200], { method: "HEAD" }],
  ["Redirecionamento para login do MentoraSys", `${mentora}/arato`, [307, 308], {}],
  ["Proteção do webhook de CRM", `${mentora}/api/webhooks/arato`, [401], {
    method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
  }],
]) {
  await verificar(rotulo, async () => {
    const resposta = await obter(url, opcoes);
    registrar(rotulo, esperados.includes(resposta.status) ? "ok" : "pendente", `HTTP ${resposta.status}.`);
  });
}

if (ambienteAgro) {
  for (const coluna of ["id", "crm_mentorasys_enviado_em", "gestao_provisionamento_pronto_em", "gestao_contrato_atual_id"]) {
    const rotulo = `Estrutura Arato · ${coluna}`;
    await verificar(rotulo, async () => {
      const origem = origemHttps(ambienteAgro.NEXT_PUBLIC_SUPABASE_URL ?? "", "o Supabase do Arato");
      const chaveAgro = ambienteAgro.SUPABASE_SERVICE_ROLE_KEY;
      if (!chaveAgro) return registrar(rotulo, "pendente", "Credencial ausente no ambiente conferido.");
      const url = new URL("/rest/v1/contas", origem);
      url.searchParams.set("select", coluna);
      url.searchParams.set("limit", "0");
      const resposta = await obter(url, { headers: { apikey: chaveAgro, Authorization: `Bearer ${chaveAgro}` } });
      const erro = resposta.ok ? null : await resposta.json().catch(() => null);
      const codigo = typeof erro?.code === "string" && /^[A-Z0-9]{5,10}$/.test(erro.code) ? erro.code : null;
      registrar(rotulo, resposta.ok ? "ok" : "pendente", `HTTP ${resposta.status}${codigo ? ` (${codigo})` : ""}.`);
    });
  }
}

if (values["banco-mentora"]) {
  await verificar("Estrutura MentoraSys", async () => {
    if (!process.env.DATABASE_URL) return registrar("Estrutura MentoraSys", "pendente", "Conexão ausente no ambiente conferido.");
    const { default: pg } = await import("pg");
    const db = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 6000, query_timeout: 6000 });
    const esperadas = ["arato_propostas.publicacao_nonce", "arato_contratos.assinatura_externa_id", "arato_contratos.acesso_confirmado_em", "arato_titulos_financeiros.asaas_pagamento_id"];
    try {
      await db.connect();
      await db.query("BEGIN READ ONLY");
      const resposta = await db.query(`
        SELECT table_name || '.' || column_name AS coluna
        FROM information_schema.columns
        WHERE table_schema = 'public' AND (table_name || '.' || column_name) = ANY($1::text[])
      `, [esperadas]);
      const presentes = new Set(resposta.rows.map(item => item.coluna));
      for (const coluna of esperadas) registrar(`Estrutura MentoraSys · ${coluna}`, presentes.has(coluna) ? "ok" : "pendente",
        presentes.has(coluna) ? "Presente." : "Coluna indisponível para a conexão conferida.");
    } finally {
      await db.end();
    }
  });
}

console.table(linhas);
if (linhas.some(item => item.resultado === "pendente")) process.exitCode = 1;
