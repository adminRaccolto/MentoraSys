import "server-only";

import { z } from "zod";

const modulo = z.object({
  id: z.string().min(1),
  nome: z.string().min(1),
  grupo: z.string(),
});

const schemaCatalogo = z.object({
  ok: z.literal(true),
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

type RespostaArato<T> = { estado: "ok"; dados: T } | { estado: "sem_configuracao" | "indisponivel" };

async function consultarArato<S extends z.ZodType>(caminho: string, schema: S): Promise<RespostaArato<z.output<S>>> {
  const chave = process.env.GESTAO_ARATO_API_KEY?.trim();
  if (!chave || chave.length < 32) return { estado: "sem_configuracao" };

  try {
    const url = new URL(caminho, "https://web.arato.agr.br/api/gestao/v1/");
    const resposta = await fetch(url, {
      cache: "no-store",
      headers: { Accept: "application/json", "x-gestao-key": chave },
      redirect: "error",
      signal: AbortSignal.timeout(7000),
    });
    if (!resposta.ok) return { estado: "indisponivel" };

    const resultado = schema.safeParse(await resposta.json());
    return resultado.success ? { estado: "ok", dados: resultado.data } : { estado: "indisponivel" };
  } catch {
    return { estado: "indisponivel" };
  }
}

export function consultarCatalogoArato() {
  return consultarArato("catalogo", schemaCatalogo);
}

export function consultarClientesArato() {
  return consultarArato("contas/comercial", schemaClientes);
}

export type CatalogoArato = z.output<typeof schemaCatalogo>;
export type ContaComercialArato = z.output<typeof schemaClientes>["contas"][number];
