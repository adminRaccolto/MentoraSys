import { z } from "zod";
import { alterarAgenteContaArato, consultarAgentesContaArato, esquemaAjusteAgente } from "@/lib/arato/catalogo";
import { exigirAcessoArato } from "@/lib/arato/empresa";

type Parametros = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Parametros) {
  await exigirAcessoArato();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return Response.json({ erro: "Cliente inválido." }, { status: 422 });
  const resultado = await consultarAgentesContaArato(id.data);
  if (resultado.estado !== "ok") return Response.json({ erro: "Não foi possível consultar os agentes deste cliente." }, { status: 503 });
  return Response.json(resultado.dados, { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(req: Request, { params }: Parametros) {
  const empresa = await exigirAcessoArato();
  const id = z.uuid().safeParse((await params).id);
  const dados = esquemaAjusteAgente.safeParse(await req.json().catch(() => null));
  if (!id.success || !dados.success) return Response.json({ erro: "Confira o cliente e o agente de IA." }, { status: 422 });
  const resultado = await alterarAgenteContaArato(id.data, dados.data, empresa.usuarioId);
  if (resultado.estado !== "ok") return Response.json({ erro: "O Arato não confirmou a alteração. Consulte os agentes novamente." }, { status: 503 });
  return Response.json(resultado.dados);
}
