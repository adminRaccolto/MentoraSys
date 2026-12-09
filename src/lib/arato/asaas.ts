import "server-only";
import { z } from "zod";

export function asaasAratoConfigurado() {
  return Boolean(process.env.ARATO_ASAAS_API_KEY);
}
export function asaasAratoProducao() {
  return process.env.ARATO_ASAAS_PRODUCAO === "true";
}

async function pedir<S extends z.ZodType>(caminho: string, schema: S) {
  const chave = process.env.ARATO_ASAAS_API_KEY;
  if (!chave) throw new Error("Asaas não configurado");
  const base = asaasAratoProducao() ? "https://api.asaas.com/v3" : "https://api-sandbox.asaas.com/v3";
  const resposta = await fetch(base + caminho, {
    cache: "no-store",
    headers: { access_token: chave, "Content-Type": "application/json", "User-Agent": "Gestao-Arato" },
    signal: AbortSignal.timeout(8000), redirect: "error",
  });
  if (!resposta.ok) throw new Error(`Asaas HTTP ${resposta.status}`);
  return schema.parse(await resposta.json()) as z.output<S>;
}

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

export function lerCobrancaArato(id: string) {
  return pedir(`/payments/${encodeURIComponent(id)}`, pagamento);
}
