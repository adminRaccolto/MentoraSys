import { revalidatePath } from "next/cache";
import { avancarFaseCrm } from "@/lib/arato/avancar-crm";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { esquemaAssinaturaArato } from "@/lib/arato/contratos";
import { hojeCuiaba } from "@/lib/arato/financeiro";
import { lerDadosArato } from "@/lib/arato/requisicao";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  const empresa = await exigirAcessoArato();
  const entrada = await lerDadosArato(request, 4096);
  if (entrada.erro) return entrada.erro;

  const resultado = esquemaAssinaturaArato.safeParse(entrada.dados);
  if (!resultado.success || resultado.data.assinado_em > hojeCuiaba()) {
    return Response.json({ erro: "Confira a data e a referência da assinatura." }, { status: 422 });
  }

  const { id, versao, assinado_em, referencia_assinatura } = resultado.data;
  const escopo = { id, empresa_id: empresa.id };
  const [atualizados] = await prisma.$transaction([prisma.aratoContrato.updateMany({
    where: { ...escopo, atualizado_em: new Date(versao), assinado_em: null },
    data: {
      assinado_em: new Date(`${assinado_em}T00:00:00Z`),
      referencia_assinatura,
      assinatura_registrada_por: empresa.usuarioId,
    },
  }), avancarFaseCrm(prisma, {
    empresa_id: empresa.id,
    propostas: { some: { contrato: { id, assinado_em: { not: null } } } },
  }, "CONTRATO")]);

  if (atualizados.count === 0) {
    const contrato = await prisma.aratoContrato.findFirst({
      where: escopo,
      select: { assinado_em: true, referencia_assinatura: true },
    });
    if (!contrato) return Response.json({ erro: "Contrato não encontrado." }, { status: 404 });
    if (contrato.assinado_em?.toISOString().slice(0, 10) !== assinado_em || contrato.referencia_assinatura !== referencia_assinatura) {
      return Response.json({ erro: "O contrato mudou. Reabra a versão atual antes de registrar a assinatura." }, { status: 409 });
    }
  }

  revalidatePath("/arato/contratos");
  revalidatePath("/arato/crm");
  revalidatePath("/arato/faturamento");
  return Response.json({ ok: true, id });
}
