import { z } from "zod";

export const formasArato = ["PIX", "BOLETO", "TRANSFERENCIA", "DINHEIRO", "DEBITO", "CREDITO"] as const;
export const rotuloFormaArato: Record<string, string> = {
  PIX: "Pix", BOLETO: "Boleto", TRANSFERENCIA: "Transferência bancária", DINHEIRO: "Dinheiro",
  DEBITO: "Cartão de débito", CREDITO: "Cartão de crédito",
};
const idOpcional = z.union([z.uuid(), z.literal("")]).optional();

export const esquemaTituloArato = z.object({
  id: z.uuid(),
  versao: z.iso.datetime().nullable(),
  tipo: z.enum(["RECEBER", "PAGAR"]),
  descricao: z.string().trim().min(1).max(150),
  contraparte: z.string().trim().max(150),
  valor: z.number().positive().max(100_000_000).multipleOf(0.01),
  vencimento: z.iso.date(),
  observacoes: z.string().trim().max(2000),
  fornecedor_id: idOpcional,
  conta_financeira_id: idOpcional,
  forma_pagamento: z.union([z.enum(formasArato), z.literal("")]).optional(),
  parcelas: z.number().int().min(1).max(120).optional(),
  cartao_id: idOpcional,
}).superRefine((titulo, ctx) => {
  if (!titulo.contraparte && !(titulo.tipo === "PAGAR" && titulo.fornecedor_id)) {
    ctx.addIssue({ code: "custom", message: "Identifique o cliente ou fornecedor.", path: ["contraparte"] });
  }
  if ((titulo.parcelas ?? 1) > 1 && (titulo.versao || titulo.tipo !== "PAGAR" || Math.round(titulo.valor * 100) < (titulo.parcelas ?? 1))) {
    ctx.addIssue({ code: "custom", message: "Confira o valor e a quantidade de parcelas.", path: ["parcelas"] });
  }
  if (titulo.forma_pagamento === "CREDITO" && (titulo.tipo !== "PAGAR" || titulo.versao || !titulo.cartao_id)) {
    ctx.addIssue({ code: "custom", message: "Selecione um cartão para cadastrar a compra.", path: ["cartao_id"] });
  }
});

export type TituloArato = z.infer<typeof esquemaTituloArato>;

export const esquemaBaixaArato = z.object({
  id: z.uuid(), versao: z.iso.datetime(), data: z.iso.date(), conta_id: z.uuid(),
  forma: z.enum(["PIX", "BOLETO", "TRANSFERENCIA", "DINHEIRO", "DEBITO"]),
});

export function hojeCuiaba() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Cuiaba" }).format(new Date());
}

export function diaDoMesArato(ano: number, mes: number, dia: number) {
  const ultimo = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
  return new Date(Date.UTC(ano, mes, Math.min(dia, ultimo)));
}

export function parcelasArato(total: number, quantidade: number, inicio: string) {
  const [ano, mes, dia] = inicio.split("-").map(Number);
  const centavos = Math.round(total * 100);
  const unitario = Math.floor(centavos / quantidade);
  return Array.from({ length: quantidade }, (_, i) => ({
    valor: (i === quantidade - 1 ? centavos - unitario * i : unitario) / 100,
    vencimento: diaDoMesArato(ano, mes - 1 + i, dia),
  }));
}

// Regra do AgroField: compras após o fechamento passam ao próximo ciclo.
export function faturaCartaoArato(compra: string, fechamento: number, vencimento: number, parcela: number) {
  const [ano, mes, dia] = compra.split("-").map(Number);
  const competencia = mes - 1 + (dia > fechamento ? 1 : 0) + parcela;
  const fecha = diaDoMesArato(ano, competencia, fechamento);
  return {
    competencia: fecha.toISOString().slice(0, 7),
    fechamento: fecha,
    vencimento: diaDoMesArato(ano, competencia + 1, vencimento),
  };
}
