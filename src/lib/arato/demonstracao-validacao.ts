import { z } from "zod";
import { modalidadesDemonstracao, numeroWhatsapp } from "./demonstracao";

export const idLeadArato = z.string().regex(/^[a-f0-9]{64}$/);

export const urlDemonstracao = z.string().trim().max(1000).refine(valor => {
  const url = URL.parse(valor);
  return Boolean(url && url.protocol === "https:" && !url.username && !url.password);
});

export const agendamentoDemonstracao = z.object({
  acao: z.literal("AGENDAR"),
  id: idLeadArato,
  versao: z.iso.datetime().nullable(),
  modalidade: z.enum(modalidadesDemonstracao),
  data: z.iso.date(),
  hora: z.string().regex(/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/),
  duracao: z.number().int().min(15).max(120),
  implantador: z.string().trim().max(150),
  telefoneImplantador: z.string().trim().max(32).refine(telefone => !telefone || Boolean(numeroWhatsapp(telefone))),
  linkReuniao: z.union([urlDemonstracao, z.literal("")]),
}).refine(dados => dados.modalidade !== "HUMANA" || dados.implantador.length > 0);

export const acaoDemonstracao = z.union([
  agendamentoDemonstracao,
  z.object({ acao: z.literal("CONTATO"), id: idLeadArato }),
  z.object({ acao: z.literal("CANCELAR"), id: idLeadArato, versao: z.iso.datetime() }),
]);
