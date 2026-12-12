import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { hojeCuiaba } from "@/lib/arato/financeiro";
import { lerDadosArato } from "@/lib/arato/requisicao";
import { prisma } from "@/lib/prisma";

export async function POST(req: Request) {
  const empresa = await exigirAcessoArato();
  const entrada = await lerDadosArato(req, 2048);
  if (entrada.erro) return entrada.erro;
  const dados = z.object({ id: z.uuid() }).safeParse(entrada.dados);
  if (!dados.success) return Response.json({ erro: "Selecione uma fatura." }, { status: 422 });
  const id = dados.data.id;
  try {
    const retorno = await prisma.$transaction(async tx => {
      const fatura = await tx.aratoFaturaCartao.findFirst({
        where: { id, empresa_id: empresa.id }, include: { cartao: true },
      });
      if (!fatura) return { erro: "Fatura não encontrada." };
      if (fatura.titulo_id) return { id: fatura.titulo_id };
      if (fatura.fechamento.toISOString().slice(0, 10) > hojeCuiaba()) return { erro: "Aguarde a data de fechamento desta fatura." };
      const soma = await tx.aratoTituloFinanceiro.aggregate({
        where: { empresa_id: empresa.id, fatura_cartao_id: fatura.id }, _sum: { valor: true },
      });
      if (!soma._sum.valor?.gt(0)) return { erro: "A fatura precisa ter compras para ser fechada." };
      const titulo = await tx.aratoTituloFinanceiro.create({
        data: {
          id: fatura.id, empresa_id: empresa.id, tipo: "PAGAR", descricao: `Fatura ${fatura.cartao.nome} · ${fatura.competencia}`,
          contraparte: fatura.cartao.nome, valor: soma._sum.valor, vencimento: fatura.vencimento,
          conta_financeira_id: fatura.cartao.conta_financeira_id, competencia: fatura.competencia,
        },
      });
      await tx.aratoFaturaCartao.update({ where: { id: fatura.id }, data: { titulo_id: titulo.id } });
      return { id: titulo.id };
    }, { isolationLevel: "Serializable" });
    if (retorno.erro) return Response.json({ erro: retorno.erro }, { status: 409 });
    revalidatePath("/arato/financeiro");
    revalidatePath("/arato/financeiro/cadastros");
    return Response.json({ ok: true, titulo_id: retorno.id });
  } catch {
    return Response.json({ erro: "A fatura mudou. Reabra o cartão e confira antes de repetir." }, { status: 409 });
  }
}
