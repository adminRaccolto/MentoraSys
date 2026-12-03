import { createHmac, timingSafeEqual } from "node:crypto";
import { buscarEmpresaArato } from "@/lib/arato/empresa";
import { sincronizarAssinaturaArato } from "@/lib/arato/operacao";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  const segredo = process.env.ARATO_AUTHENTIQUE_WEBHOOK_SECRET;
  if (!segredo) return Response.json({ ok: false }, { status: 503 });
  const recebido = request.headers.get("x-autentique-signature") ?? "";
  if (!/^[a-f0-9]{64}$/i.test(recebido)) return Response.json({ ok: false }, { status: 401 });
  const corpo = await request.text();
  if (Buffer.byteLength(corpo) > 128000) return Response.json({ ok: false }, { status: 413 });
  const esperado = createHmac("sha256", segredo).update(corpo).digest();
  if (!timingSafeEqual(esperado, Buffer.from(recebido, "hex"))) return Response.json({ ok: false }, { status: 401 });

  let evento;
  try { evento = JSON.parse(corpo)?.event; }
  catch { return Response.json({ ok: false }, { status: 400 }); }

  const dados = evento?.data;
  const id = dados?.object === "document" ? dados.id : dados?.document;
  if (typeof id !== "string" || !/^[a-zA-Z0-9_-]{16,150}$/.test(id)) return Response.json({ ok: true });
  const empresa = await buscarEmpresaArato();
  if (!empresa) return Response.json({ ok: false }, { status: 503 });
  const contrato = await prisma.aratoContrato.findFirst({
    where: { empresa_id: empresa.id, assinatura_externa_id: id, assinado_em: null, assinatura_teste_concluida_em: null },
    select: { id: true },
  });
  if (contrato) try {
    await sincronizarAssinaturaArato(empresa.id, contrato.id);
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
  return Response.json({ ok: true });
}
