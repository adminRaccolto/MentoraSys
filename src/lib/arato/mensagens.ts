import "server-only";
import { Resend } from "resend";

export async function enviarEmailArato(email: string, assunto: string, texto: string, chaveIdempotencia: string) {
  const chave = process.env.ARATO_RESEND_API_KEY;
  const remetente = process.env.ARATO_RESEND_FROM;
  if (!chave || !remetente) return false;
  try {
    const { error } = await new Resend(chave).emails.send(
      { from: remetente, to: email, subject: assunto, text: texto },
      { idempotencyKey: chaveIdempotencia },
    );
    return !error;
  } catch {
    return false;
  }
}
