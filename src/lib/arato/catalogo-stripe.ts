import { z } from "zod";
import { adicionaisPropostaArato } from "./propostas";

export const mapaPrecosStripeArato = z.record(z.string().regex(/^[a-z0-9_]+$/), z.string().regex(/^price_[a-zA-Z0-9]+$/));

export class DivergenciaCatalogoStripeArato extends Error {}

type PropostaAssinada = {
  pacote_id: string;
  pacote_nome: string;
  mensalidade: number;
  adicionais: unknown;
  total_mensal: number;
};

export function itensAssinaturaStripeArato(proposta: PropostaAssinada, mapa: Record<string, string>) {
  const adicionais = adicionaisPropostaArato.parse(proposta.adicionais);
  const linhas = [
    { codigo: proposta.pacote_id, nome: proposta.pacote_nome, quantidade: 1, mensalidade: proposta.mensalidade },
    ...adicionais.map(item => ({ ...item, codigo: item.id, quantidade: item.quantidade ?? 1 })),
  ].filter(item => item.mensalidade !== 0);
  const usados = new Set<string>();
  const itens = linhas.map(item => {
    const id = Object.hasOwn(mapa, item.codigo) ? mapa[item.codigo] : undefined;
    if (!id) throw new DivergenciaCatalogoStripeArato(`Falta configurar o preço Stripe de ${item.nome}.`);
    if (usados.has(id)) throw new DivergenciaCatalogoStripeArato("Há preços Stripe duplicados na configuração do contrato.");
    usados.add(id);
    const valor = Math.round(item.mensalidade * 100);
    if (!Number.isSafeInteger(valor) || valor <= 0 || valor % item.quantidade !== 0) {
      throw new DivergenciaCatalogoStripeArato(`Confira o valor e a quantidade de ${item.nome} no contrato.`);
    }
    return { codigo: item.codigo, nome: item.nome, price: id, quantity: item.quantidade, unitAmount: valor / item.quantidade };
  });
  const total = itens.reduce((soma, item) => soma + item.unitAmount * item.quantity, 0);
  if (!Number.isSafeInteger(total) || total <= 0 || total !== Math.round(proposta.total_mensal * 100)) {
    throw new DivergenciaCatalogoStripeArato("Os itens devem somar o valor mensal do contrato assinado.");
  }
  return { itens, total };
}

export function conferirPrecoStripeArato(
  item: ReturnType<typeof itensAssinaturaStripeArato>["itens"][number],
  preco: { id: string; active: boolean; livemode: boolean; currency: string; unit_amount: number | null;
    recurring: { interval: string; interval_count: number; usage_type?: string } | null },
  producao: boolean,
) {
  if (preco.id !== item.price || !preco.active || preco.livemode !== producao || preco.currency !== "brl" ||
      preco.recurring?.interval !== "month" || preco.recurring.interval_count !== 1 ||
      preco.recurring.usage_type === "metered" || preco.unit_amount !== item.unitAmount) {
    throw new DivergenciaCatalogoStripeArato(`O preço Stripe de ${item.nome} diverge do valor mensal assinado ou está indisponível.`);
  }
}
