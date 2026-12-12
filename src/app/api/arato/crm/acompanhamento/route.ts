import { revalidatePath } from "next/cache";
import { acompanhamentoArato } from "@/lib/arato/acompanhamento";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { lerDadosArato } from "@/lib/arato/requisicao";
import { prisma } from "@/lib/prisma";

export async function PUT(req: Request) {
  const empresa = await exigirAcessoArato();
  const entrada = await lerDadosArato(req, 12000);
  if (entrada.erro) return entrada.erro;
  const dados = acompanhamentoArato.safeParse(entrada.dados);
  if (!dados.success) return Response.json({ erro: dados.error.issues[0].code === "custom" ? dados.error.issues[0].message : "Confira o responsável, a próxima ação e a data." }, { status: 422 });

  const d = dados.data;
  const responsavel = d.responsavel_id
    ? await prisma.membroEmpresa.findFirst({ where: { empresa_id: empresa.id, usuario_id: d.responsavel_id, ativo: true }, select: { id: true } }) : null;
  if (d.responsavel_id && !responsavel) return Response.json({ erro: "Escolha um usuário ativo na empresa." }, { status: 422 });

  const anterior = d.versao ? new Date(d.versao) : null;
  const atual = new Date(Math.max(Date.now(), anterior ? anterior.getTime() + 1 : 0));
  const alterados = await prisma.aratoOportunidade.updateMany({
    where: { id: d.id, empresa_id: empresa.id, acompanhamento_em: anterior },
    data: {
      responsavel_id: d.responsavel_id || null, proxima_acao: d.proxima_acao || null,
      proxima_acao_em: d.proxima_acao_em ? new Date(`${d.proxima_acao_em}T00:00:00Z`) : null,
      notas_comerciais: d.notas_comerciais || null, acompanhamento_em: atual,
    },
  });
  if (!alterados.count) return Response.json({ erro: "O acompanhamento mudou. Reabra a ficha antes de tentar novamente." }, { status: 409 });
  revalidatePath("/arato/crm");
  return Response.json({ ok: true, versao: atual.toISOString() });
}
