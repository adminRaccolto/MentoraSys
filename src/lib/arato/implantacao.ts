import { z } from "zod";

export const etapasImplantacaoArato = z.array(z.object({
  id: z.uuid(),
  nome: z.string().trim().min(1).max(120),
  responsavel: z.string().trim().max(120),
  prazo: z.iso.date().or(z.literal("")),
  concluida: z.boolean(),
})).max(40).refine(etapas => new Set(etapas.map(etapa => etapa.id)).size === etapas.length);

export const esquemaImplantacaoArato = z.object({
  id: z.uuid(),
  conta_arato_id: z.uuid(),
  versao: z.iso.datetime().nullable(),
  etapas: etapasImplantacaoArato,
  observacoes: z.string().trim().max(2000),
});

export type ImplantacaoArato = z.infer<typeof esquemaImplantacaoArato>;
