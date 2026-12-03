import { z } from "zod";

const identificador = z.uuid();
const nome = z.string().trim().min(2).max(150);
export const emailCliente = z.string().trim().toLowerCase().max(254).email();

export function documentoValido(valor: string) {
  if (!/^\d{11}$|^\d{14}$/.test(valor) || /^(\d)\1+$/.test(valor)) return false;
  const digito = (base: string, pesos: number[]) => {
    const resto = [...base].reduce((soma, n, i) => soma + Number(n) * pesos[i], 0) % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  const base = valor.slice(0, -2);
  const cpf = valor.length === 11;
  const primeiro = cpf ? [10,9,8,7,6,5,4,3,2] : [5,4,3,2,9,8,7,6,5,4,3,2];
  const segundo = cpf ? [11,...primeiro] : [6,...primeiro];
  const d1 = digito(base, primeiro);
  const d2 = digito(base + d1, segundo);
  return valor.endsWith(`${d1}${d2}`);
}

const documento = z.string().trim().max(22).transform(valor => valor.replace(/\D/g, "")).refine(documentoValido);
export const cadastroContratante = z.object({
  cliente_nome: nome,
  cliente_email: emailCliente,
  cliente_documento: documento,
  fazenda_nome: nome,
});

export const aceitePublicoArato = cadastroContratante.extend({
  token: z.string().max(200),
  aceite: z.literal(true),
});

export const publicarPropostaArato = z.object({
  id: identificador,
  versao: z.iso.datetime(),
  canal: z.enum(["LINK", "EMAIL"]),
  email: emailCliente.or(z.literal("")),
}).refine(dados => dados.canal !== "EMAIL" || dados.email !== "");

export const ajustesContratoArato = cadastroContratante.extend({
  id: identificador,
  versao: z.iso.datetime(),
  cobranca_recorrente: z.boolean(),
  primeira_competencia: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  dia_vencimento: z.number().int().min(1).max(31),
  acesso_automatico: z.boolean(),
  bpo_nome: z.string().trim().max(150),
  bpo_percentual: z.number().min(0).max(100).multipleOf(0.01),
}).refine(dados => dados.bpo_percentual === 0 || Boolean(dados.bpo_nome));

export const acaoOperacionalArato = z.object({
  id: identificador,
  acao: z.enum(["ASSINAR", "SINCRONIZAR_ASSINATURA", "ATIVAR", "BLOQUEAR"]),
});
