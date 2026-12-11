import { adicionaisPropostaArato, nomeAdicionalContratado } from "./propostas";

export function itensFaturaArato(proposta: { pacote_nome: string; mensalidade: number; adicionais: unknown }, valorTitulo: number) {
  const adicionais = adicionaisPropostaArato.parse(proposta.adicionais);
  const itens = [
    { description: proposta.pacote_nome, amount: Math.round(proposta.mensalidade * 100) },
    ...adicionais.map(item => ({ description: nomeAdicionalContratado(item), amount: Math.round(item.mensalidade * 100) })),
  ].filter(item => item.amount > 0);

  const total = itens.reduce((soma, item) => soma + item.amount, 0);
  if (!Number.isSafeInteger(total) || total <= 0 || total !== Math.round(valorTitulo * 100)) {
    throw new Error("O total do título precisa corresponder ao contrato assinado.");
  }
  return { itens, total };
}
