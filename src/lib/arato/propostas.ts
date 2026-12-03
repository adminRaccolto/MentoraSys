import { z } from "zod";

const valorMensal = z.number().nonnegative().max(1_000_000).multipleOf(0.01);
const idItem = z.string().trim().min(1).max(96);

export const esquemaPropostaArato = z.object({
  id: z.uuid(),
  oportunidade_id: z.string().regex(/^[a-f0-9]{64}$/),
  versao: z.iso.datetime().nullable(),
  pacote_id: idItem,
  mensalidade: valorMensal,
  adicionais: z.array(z.object({ id: idItem, mensalidade: valorMensal })).max(40),
  observacoes: z.string().trim().max(2000),
}).refine(
  proposta => new Set(proposta.adicionais.map(item => item.id)).size === proposta.adicionais.length,
  { message: "Selecione cada adicional uma única vez.", path: ["adicionais"] },
);

export const adicionaisPropostaArato = z.array(z.object({ id: idItem, nome: z.string(), mensalidade: valorMensal }));

export type PropostaArato = z.infer<typeof esquemaPropostaArato>;

export function totalMensalProposta(mensalidade: number, adicionais: { mensalidade: number }[]) {
  const centavos = adicionais.reduce((total, item) => total + Math.round(item.mensalidade * 100), Math.round(mensalidade * 100));
  return centavos / 100;
}
