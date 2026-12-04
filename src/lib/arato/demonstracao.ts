export const temasDemonstracao = [
  { id: "geral", nome: "Apresentação geral" },
  { id: "automacoes", nome: "Automações" },
  { id: "campo", nome: "App Campo" },
  { id: "custos", nome: "Custos e resultados" },
  { id: "auditoria", nome: "Auditoria" },
  { id: "classificacao", nome: "Classificação automática" },
  { id: "financeiro", nome: "Financeiro e fiscal" },
] as const;

export type TemaDemonstracao = (typeof temasDemonstracao)[number]["id"];

export const modalidadesDemonstracao = ["IA", "HUMANA"] as const;
export type ModalidadeDemonstracao = (typeof modalidadesDemonstracao)[number];

export const nomesModalidadesDemonstracao: Record<ModalidadeDemonstracao, string> = {
  IA: "Apresentação em vídeo",
  HUMANA: "Reunião com implantador",
};

export function horarioDemonstracao(data: string, hora: string) {
  return new Date(`${data}T${hora}:00-04:00`);
}

const formatoDataHora = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short", timeStyle: "short", timeZone: "America/Cuiaba",
});
const formatoData = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Cuiaba" });
const formatoHora = new Intl.DateTimeFormat("en-GB", {
  timeZone: "America/Cuiaba", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

export function exibirHorarioDemonstracao(inicio: Date) {
  return formatoDataHora.format(inicio);
}

export function horarioParaFormulario(inicio: Date) {
  return { data: formatoData.format(inicio), hora: formatoHora.format(inicio) };
}

export function numeroWhatsapp(telefone: string | null | undefined) {
  const digitos = telefone?.replace(/\D/g, "") ?? "";
  if (/^[1-9]\d{9,10}$/.test(digitos)) return "55" + digitos;
  return /^[1-9]\d{11,14}$/.test(digitos) ? digitos : null;
}

export function linkWhatsappDemonstracao(telefone: string | null | undefined, mensagem: string) {
  const numero = numeroWhatsapp(telefone);
  return numero ? `https://wa.me/${numero}?text=${encodeURIComponent(mensagem)}` : null;
}
