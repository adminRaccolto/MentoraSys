import { z } from "zod";

export const esquemaMensalidadeArato = z.object({
  contrato_id: z.uuid(),
  competencia: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  vencimento: z.iso.date(),
});

export type MensalidadeArato = z.infer<typeof esquemaMensalidadeArato>;

export function formatarCompetenciaArato(competencia: string) {
  const [ano, mes] = competencia.split("-");
  return `${mes}/${ano}`;
}
