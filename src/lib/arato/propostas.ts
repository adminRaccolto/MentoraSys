import { z } from "zod";

const valorMensal = z.number().nonnegative().max(1_000_000).multipleOf(0.01);
const idItem = z.string().trim().min(1).max(96);

const quantidadeAdicional = z.number().int().min(1).max(10000);

export const esquemaPropostaArato = z.object({
  id: z.uuid(),
  oportunidade_id: z.string().regex(/^[a-f0-9]{64}$/),
  versao: z.iso.datetime().nullable(),
  pacote_id: idItem,
  mensalidade: valorMensal,
  adicionais: z.array(z.object({ id: idItem, mensalidade: valorMensal, quantidade: quantidadeAdicional.optional() })).max(40),
  observacoes: z.string().trim().max(2000),
}).refine(
  proposta => new Set(proposta.adicionais.map(item => item.id)).size === proposta.adicionais.length,
  { message: "Selecione cada adicional uma única vez.", path: ["adicionais"] },
);

export const adicionaisPropostaArato = z.array(z.object({ id: idItem, nome: z.string(), mensalidade: valorMensal, quantidade: quantidadeAdicional.optional(), valor_unitario: valorMensal.optional() }));

export type PropostaArato = z.infer<typeof esquemaPropostaArato>;

export function totalMensalProposta(mensalidade: number, adicionais: { mensalidade: number }[]) {
  const centavos = adicionais.reduce((total, item) => total + Math.round(item.mensalidade * 100), Math.round(mensalidade * 100));
  return centavos / 100;
}

export function beneficiosContratados(adicionais: z.infer<typeof adicionaisPropostaArato>) {
  return {
    add_ons: adicionais.filter(item => item.id !== "usuarios_adicionais").map(item => item.id),
    usuarios_adicionais: adicionais.find(item => item.id === "usuarios_adicionais")?.quantidade ?? 0,
  };
}

export function nomeAdicionalContratado(item: { nome: string; quantidade?: number }) {
  return item.quantidade !== undefined && item.quantidade > 1 ? `${item.quantidade} × ${item.nome}` : item.nome;
}

export function adicionalVendavelArato(item: {
  em_breve: boolean; venda_suspensa?: boolean; incluido_em: string[]; vendido_em?: string[];
}, pacote: string) {
  return !item.em_breve && !item.venda_suspensa && !item.incluido_em.includes(pacote)
    && (!item.vendido_em || item.vendido_em.includes(pacote));
}
