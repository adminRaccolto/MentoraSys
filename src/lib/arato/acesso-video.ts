import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { enviarEmailArato } from "./mensagens";

function assinarAcesso(id: string) {
  const chave = process.env.ARATO_CRM_WEBHOOK_TOKEN;
  return chave && chave.length >= 32
    ? createHmac("sha256", chave).update(`arato:apresentacao-v1:${id}`).digest("base64url")
    : null;
}

export function identificarAcesso(token: string) {
  if (!/^[a-f0-9-]{36}\.[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const [id, assinatura] = token.split(".");
  const esperado = assinarAcesso(id);
  return esperado && timingSafeEqual(Buffer.from(assinatura), Buffer.from(esperado)) ? id : null;
}

export async function prepararAcessoVideo(empresaId: string, oportunidadeId: string, email: string) {
  const origem = URL.parse(process.env.ARATO_GESTAO_PUBLIC_URL ?? "https://app.raccolto.com.br");
  if (origem?.protocol !== "https:") return undefined;

  const chave = { empresa_id: empresaId, oportunidade_id: oportunidadeId, email };
  const acesso = await prisma.aratoVideoAcesso.upsert({
    where: { empresa_id_oportunidade_id_email: chave },
    create: chave,
    update: { email },
    select: { id: true },
  });
  const assinatura = assinarAcesso(acesso.id);
  if (!assinatura) return undefined;

  const link = new URL(`/arato-assistir/${acesso.id}.${assinatura}`, origem).href;
  const mensagem = [
    "Conheça o Arato, o sistema de gestão da sua fazenda.",
    "Veja como o Arato conecta notas fiscais, estoque, financeiro e custo da safra:",
    link,
    "Guarde este e-mail para assistir à apresentação novamente quando quiser.",
    "Quer experimentar na prática? Comece seu teste de 14 dias: https://web.arato.agr.br/cadastro?fluxo=teste",
    "Equipe Arato",
  ].join("\n\n");
  const dia = new Date().toISOString().slice(0, 10);
  const emailEnviado = await enviarEmailArato(email, "Conheça o Arato | Sua demonstração em vídeo", mensagem, `arato-demo-${acesso.id}-${dia}`, true);
  return { link, emailEnviado };
}
