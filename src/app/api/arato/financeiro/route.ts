import { revalidatePath } from "next/cache";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { esquemaTituloArato, hojeCuiaba } from "@/lib/arato/financeiro";
import { lerDadosArato } from "@/lib/arato/requisicao";
import { prisma } from "@/lib/prisma";

export async function PUT(request: Request) {
  const empresa = await exigirAcessoArato();
  const entrada = await lerDadosArato(request, 8192);
  if (entrada.erro) return entrada.erro;

  const resultado = esquemaTituloArato.safeParse(entrada.dados);
  if (!resultado.success) return Response.json({ erro: "Confira a descrição, o valor e as datas." }, { status: 422 });

  const titulo = resultado.data;
  if (titulo.baixado_em && titulo.baixado_em > hojeCuiaba()) {
    return Response.json({ erro: "A data da baixa não pode estar no futuro." }, { status: 422 });
  }

  const escopo = { id: titulo.id, empresa_id: empresa.id };
  const dados = {
    tipo: titulo.tipo,
    descricao: titulo.descricao,
    contraparte: titulo.contraparte,
    valor: titulo.valor,
    vencimento: new Date(`${titulo.vencimento}T00:00:00Z`),
    baixado_em: titulo.baixado_em ? new Date(`${titulo.baixado_em}T00:00:00Z`) : null,
    observacoes: titulo.observacoes || null,
  };

  if (titulo.versao) {
    const atual = await prisma.aratoTituloFinanceiro.findFirst({
      where: escopo,
      select: { contrato_id: true },
    });
    const alterados = await prisma.aratoTituloFinanceiro.updateMany({
      where: { ...escopo, atualizado_em: new Date(titulo.versao) },
      data: atual?.contrato_id
        ? { vencimento: dados.vencimento, baixado_em: dados.baixado_em, observacoes: dados.observacoes }
        : dados,
    });
    if (alterados.count !== 1) {
      return Response.json({ erro: "O lançamento mudou. Feche e reabra para editar a versão atual." }, { status: 409 });
    }
  } else {
    const inseridos = await prisma.aratoTituloFinanceiro.createMany({
      data: { ...escopo, ...dados },
      skipDuplicates: true,
    });
    if (inseridos.count === 0 && !(await prisma.aratoTituloFinanceiro.findFirst({ where: escopo, select: { id: true } }))) {
      return Response.json({ erro: "Este lançamento não pode ser salvo. Abra um novo lançamento." }, { status: 409 });
    }
  }

  revalidatePath("/arato/financeiro");
  revalidatePath("/arato/faturamento");
  return Response.json({ ok: true, id: titulo.id });
}
