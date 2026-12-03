import "server-only";
import { z } from "zod";

export function asaasAratoConfigurado() {
  return Boolean(process.env.ARATO_ASAAS_API_KEY);
}
export function asaasAratoProducao() {
  return process.env.ARATO_ASAAS_PRODUCAO === "true";
}

async function pedir<S extends z.ZodType>(caminho: string, schema: S, corpo?: object) {
  const chave = process.env.ARATO_ASAAS_API_KEY;
  if (!chave) throw new Error("Asaas não configurado");
  const base = asaasAratoProducao() ? "https://api.asaas.com/v3" : "https://api-sandbox.asaas.com/v3";
  const resposta = await fetch(base + caminho, {
    cache: "no-store", method: corpo ? "POST" : "GET",
    headers: { access_token: chave, "Content-Type": "application/json", "User-Agent": "Gestao-Arato" },
    body: corpo ? JSON.stringify(corpo) : undefined, signal: AbortSignal.timeout(8000), redirect: "error",
  });
  if (!resposta.ok) throw new Error(`Asaas HTTP ${resposta.status}`);
  return schema.parse(await resposta.json()) as z.output<S>;
}

const cliente = z.object({ id: z.string().min(1) });
const pagamento = z.object({
  id: z.string().regex(/^pay_[A-Za-z0-9_]+$/),
  status: z.string(),
  value: z.number(),
  dueDate: z.iso.date(),
  invoiceUrl: z.string().url().nullish(),
  paymentDate: z.string().nullish(),
  clientPaymentDate: z.string().nullish(),
  externalReference: z.string().nullish(),
});
export type PagamentoArato = z.output<typeof pagamento>;

export async function buscarCobrancaArato(referencia: string) {
  const lista = await pedir(`/payments?externalReference=${encodeURIComponent(referencia)}&limit=2`, z.object({ data: z.array(pagamento) }));
  if (lista.data.length > 1) throw new Error("Mais de uma cobrança para a referência");
  return lista.data[0] ?? null;
}

export async function criarCobrancaArato(dados: { nome: string; documento: string; email: string; valor: number; vencimento: string; ref: string; descricao: string }) {
  const qs = new URLSearchParams({ cpfCnpj: dados.documento, limit: "1" });
  const lista = await pedir(`/customers?${qs}`, z.object({ data: z.array(cliente) }));
  const pessoa = lista.data[0] ?? await pedir("/customers", cliente, {
    name: dados.nome, cpfCnpj: dados.documento, email: dados.email,
  });
  return pedir("/payments", pagamento, {
    customer: pessoa.id, billingType: "PIX", value: dados.valor, dueDate: dados.vencimento,
    externalReference: dados.ref, description: dados.descricao,
  });
}

export function lerCobrancaArato(id: string) {
  return pedir(`/payments/${encodeURIComponent(id)}`, pagamento);
}
