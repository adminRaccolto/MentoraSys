import { z } from "zod";

export const esquemaAceiteArato = z.object({
  proposta_id: z.uuid(),
  versao: z.iso.datetime(),
  data_aceite: z.iso.date(),
  referencia_aceite: z.string().trim().min(1).max(500),
});

export const esquemaMinutaArato = z.object({
  id: z.uuid(),
  versao: z.iso.datetime(),
  minuta: z.string().trim().max(15000),
});

export type AceiteArato = z.infer<typeof esquemaAceiteArato>;
export type MinutaArato = z.infer<typeof esquemaMinutaArato>;

export const esquemaAssinaturaArato = z.object({
  id: z.uuid(),
  versao: z.iso.datetime(),
  assinado_em: z.iso.date(),
  referencia_assinatura: z.string().trim().min(1).max(500),
});

export type AssinaturaArato = z.infer<typeof esquemaAssinaturaArato>;

export const esquemaVinculoContaArato = z.object({
  id: z.uuid(),
  versao: z.iso.datetime(),
  conta_arato_id: z.uuid().nullable(),
});

export type VinculoContaArato = z.infer<typeof esquemaVinculoContaArato>;

export const esquemaAplicarPacoteArato = z.object({
  id: z.uuid(),
  versao: z.iso.datetime(),
  conta_arato_id: z.uuid(),
});
