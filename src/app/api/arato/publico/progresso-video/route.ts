import { z } from "zod";
import { identificarAcesso } from "@/lib/arato/acesso-video";
import { totalSegundosApresentacao } from "@/lib/arato/video-apresentacao";
import { prisma } from "@/lib/prisma";

const progresso = z.object({
  token: z.string().max(80),
  segundos: z.array(z.number().int().min(0).max(totalSegundosApresentacao - 1)).min(1).max(totalSegundosApresentacao),
});

export async function HEAD(request: Request) {
  const autorizacao = request.headers.get("authorization") ?? "";
  const id = autorizacao.startsWith("Bearer ") ? identificarAcesso(autorizacao.slice(7)) : null;
  const acesso = id && await prisma.aratoVideoAcesso.findUnique({ where: { id }, select: { id: true } });
  return new Response(null, {
    status: acesso ? 204 : 404,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  const raw = await request.text();
  if (Buffer.byteLength(raw) > 8192) return new Response(null, { status: 413 });
  let corpo: unknown;
  try { corpo = JSON.parse(raw); } catch { return new Response(null, { status: 400 }); }
  const dados = progresso.safeParse(corpo);
  if (!dados.success) return new Response(null, { status: 400 });
  const id = identificarAcesso(dados.data.token);
  if (!id) return new Response(null, { status: 404 });

  const atualizados = await prisma.$executeRaw`
    UPDATE arato_acessos_video
    SET segundos = ARRAY(SELECT DISTINCT unnest(segundos || ${dados.data.segundos}::int[])),
        ultimo_acesso = CURRENT_TIMESTAMP
    WHERE id = ${id}
  `;
  return new Response(null, { status: atualizados ? 204 : 404 });
}
