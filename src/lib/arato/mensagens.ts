import "server-only";
import { Resend } from "resend";

export async function enviarEmailArato(email: string, assunto: string, texto: string, chaveIdempotencia: string, usarRemetenteMentora = false) {
  const chaveArato = process.env.ARATO_RESEND_API_KEY;
  const remetenteArato = process.env.ARATO_RESEND_FROM;
  const usarArato = Boolean(chaveArato && remetenteArato) || !usarRemetenteMentora;
  const chave = usarArato ? chaveArato : process.env.RESEND_EMAIL_API_KEY;
  const remetente = usarArato ? remetenteArato : process.env.RESEND_EMAIL_FROM;
  if (!chave || !remetente) return false;
  const endereco = remetente.match(/<([^<>]+)>/)?.[1] ?? remetente;
  const from = usarArato ? remetente : `Equipe Arato <${endereco}>`;
  try {
    const { error } = await new Resend(chave).emails.send(
      { from, to: email, subject: assunto, text: texto },
      { idempotencyKey: chaveIdempotencia },
    );
    return !error;
  } catch {
    return false;
  }
}
