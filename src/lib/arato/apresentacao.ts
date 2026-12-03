export const moedaArato = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function formatarDataArato(valor?: string | null) {
  if (!valor || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return "—";
  const [ano, mes, dia] = valor.split("-");
  return `${dia}/${mes}/${ano}`;
}

export const situacoesContaArato: Record<string, string> = {
  trial: "Em teste",
  ativo: "Ativo",
  inativo: "Inativo",
  inadimplente: "Inadimplente",
  pro_bono: "Pro bono",
  cancelado: "Cancelado",
};

export function formatarSituacaoContaArato(situacao?: string | null) {
  if (!situacao) return "—";
  return Object.hasOwn(situacoesContaArato, situacao) ? situacoesContaArato[situacao] : situacao;
}
