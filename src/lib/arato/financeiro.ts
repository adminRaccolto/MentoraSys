import { z } from "zod";

export const esquemaTituloArato = z.object({
  id: z.uuid(),
  versao: z.iso.datetime().nullable(),
  tipo: z.enum(["RECEBER", "PAGAR"]),
  descricao: z.string().trim().min(1).max(150),
  contraparte: z.string().trim().min(1).max(150),
  valor: z.number().positive().max(100_000_000).multipleOf(0.01),
  vencimento: z.iso.date(),
  baixado_em: z.iso.date().or(z.literal("")),
  observacoes: z.string().trim().max(2000),
});

export type TituloArato = z.infer<typeof esquemaTituloArato>;

export function hojeCuiaba() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Cuiaba" }).format(new Date());
}
