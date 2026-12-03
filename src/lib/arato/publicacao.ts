import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { buscarEmpresaArato } from "@/lib/arato/empresa";

export function linkPublicoArato(id: string, nonce: string) {
  if (!/^[a-f0-9-]{36}$/.test(id) || !/^[a-f0-9-]{36}$/.test(nonce)) return null;
  const chave = process.env.ARATO_PROPOSTA_TOKEN_SECRET;
  const base = process.env.ARATO_GESTAO_PUBLIC_URL ?? "https://app.raccolto.com.br";
  const origem = URL.parse(base);
  if (!chave || chave.length < 32 || !origem || origem.protocol !== "https:") return null;
  const conteudo = `${id}.${nonce}`;
  const assinatura = createHmac("sha256", chave).update(conteudo).digest("base64url");
  return new URL(`/arato-proposta/${conteudo}.${assinatura}`, origem).toString();
}

export async function buscarPropostaPublica(token: string) {
  if (!/^[a-f0-9-]{36}\.[a-f0-9-]{36}\.[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const [id, nonce] = token.split(".");
  const link = linkPublicoArato(id, nonce);
  if (!link || !timingSafeEqual(Buffer.from(token), Buffer.from(link.split("/").at(-1)!))) return null;

  const empresa = await buscarEmpresaArato();
  if (!empresa) return null;

  return prisma.aratoProposta.findFirst({
    where: { id, empresa_id: empresa.id, publicacao_nonce: nonce, publica_ate: { gt: new Date() } },
    include: { oportunidade: { select: { nome: true, fazenda: true } }, contrato: { select: { id: true } } },
  });
}
