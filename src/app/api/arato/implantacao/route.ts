import { revalidatePath } from "next/cache";
import { avancarFaseCrm } from "@/lib/arato/avancar-crm";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { consultarClientesArato } from "@/lib/arato/catalogo";
import { esquemaImplantacaoArato } from "@/lib/arato/implantacao";
import { lerDadosArato } from "@/lib/arato/requisicao";
import { prisma } from "@/lib/prisma";

export async function PUT(request: Request) {
  const empresa = await exigirAcessoArato();
  const entrada = await lerDadosArato(request, 24000);
  if (entrada.erro) return entrada.erro;

  const resultado = esquemaImplantacaoArato.safeParse(entrada.dados);
  if (!resultado.success) return Response.json({ erro: "Confira os dados e os prazos das etapas." }, { status: 422 });
  const implantacao = resultado.data;

  const escopo = { empresa_id: empresa.id, conta_arato_id: implantacao.conta_arato_id };
  const dados = { etapas: implantacao.etapas, observacoes: implantacao.observacoes || null };
  if (implantacao.versao) {
    const alteradas = await prisma.aratoImplantacao.updateMany({
      where: { ...escopo, id: implantacao.id, atualizado_em: new Date(implantacao.versao) },
      data: dados,
    });
    if (alteradas.count !== 1) {
      return Response.json({ erro: "A implantação mudou. Feche e reabra para editar a versão atual." }, { status: 409 });
    }
  } else {
    const existente = await prisma.aratoImplantacao.findFirst({ where: escopo, select: { id: true } });
    if (existente) {
      return existente.id === implantacao.id
        ? Response.json({ ok: true, id: existente.id })
        : Response.json({ erro: "Esta conta já tem uma implantação. Abra a implantação existente." }, { status: 409 });
    }

    const carteira = await consultarClientesArato();
    if (carteira.estado !== "ok") {
      return Response.json({ erro: "A carteira de clientes está indisponível. Tente novamente." }, { status: 503 });
    }
    const cliente = carteira.dados.contas.find(item => item.id === implantacao.conta_arato_id);
    if (!cliente) return Response.json({ erro: "Conta do Arato não encontrada." }, { status: 404 });

    const inseridas = await prisma.$transaction(async tx => {
      const criadas = await tx.aratoImplantacao.createMany({
        data: { ...escopo, ...dados, id: implantacao.id, conta_nome: cliente.nome },
        skipDuplicates: true,
      });
      if (criadas.count) await avancarFaseCrm(tx, {
        empresa_id: empresa.id,
        OR: [
          { conta_arato_id: cliente.id },
          { propostas: { some: { contrato: { conta_arato_id: cliente.id } } } },
        ],
      }, "IMPLANTACAO");
      return criadas;
    });
    if (inseridas.count === 0 && !(await prisma.aratoImplantacao.findFirst({ where: { ...escopo, id: implantacao.id } }))) {
      return Response.json({ erro: "Esta conta já tem uma implantação. Abra a implantação existente." }, { status: 409 });
    }
  }

  revalidatePath("/arato/implantacao");
  revalidatePath("/arato/crm");
  return Response.json({ ok: true, id: implantacao.id });
}
