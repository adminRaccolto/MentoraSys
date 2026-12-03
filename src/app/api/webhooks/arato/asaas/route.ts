import { timingSafeEqual } from "node:crypto";
import { buscarEmpresaArato } from "@/lib/arato/empresa";
import { conciliarMensalidadeArato } from "@/lib/arato/recorrencia";

export async function POST(request: Request) {
  const chave = process.env.ARATO_ASAAS_WEBHOOK_TOKEN;
  if (!chave || chave.length < 32) return Response.json({ ok: false }, { status: 503 });
  const esperado = Buffer.from(chave);
  const recebido = Buffer.from(request.headers.get("asaas-access-token") ?? "");
  if (recebido.length !== esperado.length || !timingSafeEqual(recebido, esperado)) return Response.json({ ok: false }, { status: 401 });
  let dado;
  try {
    const texto = await request.text();
    if (Buffer.byteLength(texto) > 64000) return Response.json({ ok: false }, { status: 413 });
    dado = JSON.parse(texto);
  } catch { return Response.json({ ok: false }, { status: 400 }); }
  const id = dado?.payment?.id;
  if (typeof id !== "string" || !/^pay_[A-Za-z0-9_]+$/.test(id)) return Response.json({ ok: true });
  const empresa = await buscarEmpresaArato();
  if (!empresa) return Response.json({ ok: false }, { status: 503 });
  try {
    await conciliarMensalidadeArato(empresa.id, id);
    return Response.json({ ok: true });
  } catch { return Response.json({ ok: false }, { status: 503 }); }
}
