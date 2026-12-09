import { createHash } from "node:crypto";
import { z } from "zod";
import { modalidadesDemonstracao } from "./demonstracao";

const nome = z.string().trim().min(1).max(150);
const empresa = z.string().trim().max(150).optional().nullable();
const telefone = z.string().trim().max(32).transform(valor => valor.replace(/\D/g, ""));
const whatsapp = telefone
  .refine(valor => valor.length >= 10 && valor.length <= 15)
  .transform(valor => (
    [12, 13].includes(valor.length) && valor.startsWith("55") ? valor.slice(2) : valor
  ));
const email = z.string().trim().toLowerCase().max(254).email();

export const eventoOportunidade = z.discriminatedUnion("interesse", [
  z.object({
    interesse: z.literal("teste"),
    conta_id: z.string().uuid(),
    nome,
    empresa,
    email,
    telefone: telefone.optional().nullable(),
  }),
  z.object({
    interesse: z.literal("demonstracao"),
    nome,
    empresa,
    telefone: whatsapp,
    consentimento: z.literal(true),
    email: email.optional(),
    origem: z.string().max(80).optional(),
    preferencia_demonstracao: z.enum(modalidadesDemonstracao).optional(),
  }),
]);

type EventoOportunidade = z.infer<typeof eventoOportunidade>;

export function dadosOportunidade(evento: EventoOportunidade, empresaId: string) {
  const teste = evento.interesse === "teste";
  const referencia = teste ? evento.conta_id : evento.telefone;
  const canal = teste ? "" : evento.origem?.toLowerCase().trim();
  // O mesmo WhatsApp pode solicitar outra modalidade sem gerar outra oportunidade.
  const id = createHash("sha256").update(JSON.stringify([empresaId, evento.interesse, referencia])).digest("hex");

  return {
    id,
    empresa_id: empresaId,
    interesse: teste ? "TESTE" as const : "DEMONSTRACAO" as const,
    origem: canal === "instagram" ? "INSTAGRAM" as const : canal === "tiktok" ? "TIKTOK" as const : "SITE" as const,
    conta_arato_id: teste ? evento.conta_id : null,
    nome: evento.nome,
    fazenda: evento.empresa || null,
    email: evento.email ?? null,
    telefone: evento.telefone || null,
  };
}
