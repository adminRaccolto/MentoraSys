export const moedaArato = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function formatarDataArato(valor?: string | null) {
  if (!valor || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return "—";
  const [ano, mes, dia] = valor.split("-");
  return `${dia}/${mes}/${ano}`;
}
