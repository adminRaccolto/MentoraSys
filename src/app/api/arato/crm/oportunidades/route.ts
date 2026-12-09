import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { idLeadArato } from "@/lib/arato/demonstracao-validacao";
import { lerDadosArato } from "@/lib/arato/requisicao";
import { prisma } from "@/lib/prisma";

const pedidoExclusao = z.object({ id: idLeadArato });

export async function DELETE(request: Request) {
  const empresa = await exigirAcessoArato();
  const entrada = await lerDadosArato(request, 1024);
  if (entrada.erro) return entrada.erro;

  const pedido = pedidoExclusao.safeParse(entrada.dados);
  if (!pedido.success) return Response.json({ erro: "Oportunidade inválida." }, { status: 422 });

  try {
    const resultado = await prisma.aratoOportunidade.deleteMany({
      where: { empresa_id: empresa.id, id: pedido.data.id },
    });
    if (!resultado.count) return Response.json({ erro: "Oportunidade não encontrada." }, { status: 404 });
  } catch (erro) {
    if (typeof erro === "object" && erro !== null && "code" in erro && erro.code === "P2003") {
      return Response.json({ erro: "Esta oportunidade tem uma proposta vinculada e precisa ser preservada." }, { status: 409 });
    }
    throw erro;
  }

  revalidatePath("/arato");
  revalidatePath("/arato/crm");
  revalidatePath("/arato/crm/agenda");
  return new Response(null, { status: 204 });
}
