import "server-only";

import { z } from "zod";
import { baseApiGestaoArato } from "./endereco.mjs";

const modulo = z.object({
  id: z.string().min(1),
  nome: z.string().min(1),
  grupo: z.string(),
});

const schemaCatalogo = z.object({
  ok: z.literal(true),
  versao: z.uuid().optional(),
  atualizado_em: z.string().nullable().optional(),
  recursos_editaveis: z.array(modulo).optional(),
  pacotes: z.array(z.object({
    id: z.string().min(1),
    nome: z.string().min(1),
    descricao: z.string(),
    preco_mensal: z.number().nonnegative(),
    trial_dias: z.number().int().nonnegative(),
    limite_usuarios: z.number().int().nonnegative().nullable(),
    modulos: z.array(modulo),
  })).min(1),
  add_ons: z.array(modulo.extend({
    em_breve: z.boolean(),
    incluido_em: z.array(z.string()),
    preco_mensal: z.number().nonnegative().optional(),
    por_quantidade: z.boolean().optional(),
    venda_suspensa: z.boolean().optional(),
    vendido_em: z.array(z.string()).optional(),
  })),
});

const schemaClientes = z.object({
  ok: z.literal(true),
  visao: z.literal("comercial"),
  contas: z.array(z.object({
    id: z.string().min(1),
    nome: z.string(),
    pacote: z.string().nullish(),
    status: z.string().nullish(),
    data_vencimento: z.string().nullish(),
    valor_mensalidade: z.number().nonnegative().nullish(),
    pro_bono: z.boolean().nullish(),
    add_ons: z.array(z.string()),
  })),
});

type RespostaArato<T> = { estado: "ok"; dados: T } | { estado: "sem_configuracao" | "indisponivel" | "recusado" | "nao_encontrado" };

async function consultarArato<S extends z.ZodType>(caminho: string, schema: S, corpo?: object, metodo: "PUT" | "POST" = "PUT"): Promise<RespostaArato<z.output<S>>> {
  const chave = process.env.GESTAO_ARATO_API_KEY?.trim();
  const base = baseApiGestaoArato(process.env.ARATO_GESTAO_API_URL);
  if (!chave || chave.length < 32 || !base) return { estado: "sem_configuracao" };

  try {
    const url = new URL(caminho, base);
    const resposta = await fetch(url, {
      cache: "no-store",
      method: corpo ? metodo : "GET",
      headers: {
        Accept: "application/json", "x-gestao-key": chave,
        ...(corpo ? { "Content-Type": "application/json" } : {}),
      },
      body: corpo ? JSON.stringify(corpo) : undefined,
      redirect: "error",
      signal: AbortSignal.timeout(7000),
    });
    if (!resposta.ok) {
      if (corpo && [400, 409, 422].includes(resposta.status)) return { estado: "recusado" };
      if (corpo && resposta.status === 404) {
        const erro = await resposta.json().catch(() => null);
        if (erro?.ok === false) return { estado: "nao_encontrado" };
      }
      return { estado: "indisponivel" };
    }

    const resultado = schema.safeParse(await resposta.json());
    return resultado.success ? { estado: "ok", dados: resultado.data } : { estado: "indisponivel" };
  } catch {
    return { estado: "indisponivel" };
  }
}

export function consultarCatalogoArato() {
  return consultarArato("catalogo", schemaCatalogo);
}

export const esquemaEdicaoPacotesArato = z.object({
  versao: z.uuid(),
  mudancas: z.array(z.object({ pacote: z.string().max(32), modulo: z.string().max(96), habilitado: z.boolean() })).min(1).max(250),
});

export function editarPacotesArato(dados: z.infer<typeof esquemaEdicaoPacotesArato>, operador: string) {
  return consultarArato("catalogo", z.object({ ok: z.literal(true), versao: z.uuid() }), { ...dados, operador });
}

const esquemaAgente = z.object({ modulo: z.string(), habilitado: z.boolean(), ajuste_individual: z.boolean(), alterado_em: z.string().nullable() });
export const esquemaAjusteAgente = z.object({ modulo: z.string().min(1).max(96), habilitado: z.boolean() });

export function consultarAgentesContaArato(id: string) {
  return consultarArato(`contas/${id}/agentes-ia`, z.object({ ok: z.literal(true), agentes: z.array(esquemaAgente) }));
}

export function alterarAgenteContaArato(id: string, dados: z.infer<typeof esquemaAjusteAgente>, operador: string) {
  return consultarArato(`contas/${id}/agentes-ia`, esquemaAgente.extend({ ok: z.literal(true) }), { ...dados, operador });
}

export function consultarClientesArato() {
  return consultarArato("contas/comercial", schemaClientes);
}

export type CatalogoArato = z.output<typeof schemaCatalogo>;
export type ContaComercialArato = z.output<typeof schemaClientes>["contas"][number];

const schemaAplicacaoPacote = z.object({ ok: z.literal(true), alterado: z.boolean() });

export function aplicarPacoteContratadoArato(contaId: string, pacote: string, adicionais: { add_ons: string[]; usuarios_adicionais: number }) {
  return consultarArato(`contas/${encodeURIComponent(contaId)}/pacote-contratado`, schemaAplicacaoPacote, {
    pacote, ...adicionais,
  });
}

const schemaNovaConta = z.object({ ok: z.literal(true), conta_id: z.string().uuid() });
const schemaAcesso = z.object({ ok: z.literal(true), status: z.string() });

export function provisionarContaArato(dados: {
  contrato: string; nome: string; email: string; documento: string; fazenda: string; pacote: string;
}) {
  return consultarArato("contas", schemaNovaConta, {
    provisionamento_id: dados.contrato,
    tipo: dados.documento.length === 14 ? "pj" : "pf",
    nome: dados.fazenda, cpf_cnpj: dados.documento, email_cliente: dados.email,
    fazenda_nome: dados.fazenda, user_nome: dados.nome, user_email: dados.email, pacote: dados.pacote,
  }, "POST");
}

export function alterarAcessoContratoArato(conta: string, dados: {
  contrato_id: string; acao: "ATIVAR" | "BLOQUEAR" | "REATIVAR";
  pacote?: string; add_ons?: string[]; usuarios_adicionais?: number; pro_bono?: boolean;
}) {
  return consultarArato(`contas/${encodeURIComponent(conta)}/acesso-contrato`, schemaAcesso, dados);
}
