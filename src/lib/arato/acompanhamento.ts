import { z } from "zod";
import { idLeadArato } from "./demonstracao-validacao";

export const acompanhamentoArato = z.object({
  id: idLeadArato,
  versao: z.iso.datetime().nullable(),
  responsavel_id: z.string().max(100),
  proxima_acao: z.string().trim().max(160),
  proxima_acao_em: z.iso.date().or(z.literal("")),
  notas_comerciais: z.string().trim().max(2000),
}).refine(dados => Boolean(dados.proxima_acao) === Boolean(dados.proxima_acao_em),
  { message: "Preencha a próxima ação e a data juntas, ou limpe os dois campos." },
);

export type AcompanhamentoArato = z.infer<typeof acompanhamentoArato>;
