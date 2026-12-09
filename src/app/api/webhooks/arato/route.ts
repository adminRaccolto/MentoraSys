import { timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { prepararAcessoVideo } from "@/lib/arato/acesso-video";
import { buscarEmpresaArato } from "@/lib/arato/empresa";
import { dadosOportunidade, eventoOportunidade } from "@/lib/arato/oportunidades";

export async function POST(request: Request) {
  const token = process.env.ARATO_CRM_WEBHOOK_TOKEN;
  if (!token || token.length < 32) {
    return Response.json({ erro: "Integração comercial indisponível." }, { status: 503 });
  }

  const esperado = Buffer.from(`Bearer ${token}`);
  const recebido = Buffer.from(request.headers.get("authorization") ?? "");
  if (recebido.length !== esperado.length || !timingSafeEqual(recebido, esperado)) {
    return Response.json({ erro: "Não autorizado." }, { status: 401 });
  }

  let payload: unknown;
  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw) > 4096) return Response.json({ erro: "Dados muito longos." }, { status: 413 });
    payload = JSON.parse(raw);
  } catch {
    return Response.json({ erro: "Dados inválidos." }, { status: 400 });
  }

  const resultado = eventoOportunidade.safeParse(payload);
  if (!resultado.success) return Response.json({ erro: "Confira os dados da oportunidade." }, { status: 422 });

  const empresa = await buscarEmpresaArato();
  if (!empresa) return Response.json({ erro: "Empresa da Gestão Arato indisponível." }, { status: 503 });

  const data = dadosOportunidade(resultado.data, empresa.id);
  const preferencia = resultado.data.interesse === "demonstracao"
    ? resultado.data.preferencia_demonstracao : undefined;
  let status = 200;
  if (preferencia) {
    await prisma.aratoOportunidade.upsert({
      where: { id: data.id },
      create: { ...data, preferencia_demonstracao: preferencia },
      update: { preferencia_demonstracao: preferencia, ...(data.email ? { email: data.email } : {}) },
    });
  } else {
    const insercao = await prisma.aratoOportunidade.createMany({ data, skipDuplicates: true });
    if (insercao.count) status = 201;
  }

  const video = preferencia === "IA" && data.email
    ? await prepararAcessoVideo(empresa.id, data.id, data.email) : undefined;
  revalidatePath("/arato");
  revalidatePath("/arato/crm");
  return Response.json({ ok: true, oportunidade_id: data.id, preferencia_demonstracao: preferencia, video }, { status });
}
