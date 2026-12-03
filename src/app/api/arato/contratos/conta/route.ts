import { revalidatePath } from "next/cache";
import { consultarClientesArato } from "@/lib/arato/catalogo";
import { esquemaVinculoContaArato } from "@/lib/arato/contratos";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { lerDadosArato } from "@/lib/arato/requisicao";
import { prisma } from "@/lib/prisma";

export async function PUT(request: Request) {
  const empresa = await exigirAcessoArato();
  const entrada = await lerDadosArato(request, 4096);
  if (entrada.erro) return entrada.erro;

  const resultado = esquemaVinculoContaArato.safeParse(entrada.dados);
  if (!resultado.success) return Response.json({ erro: "Confira a conta escolhida." }, { status: 422 });

  const { id, versao, conta_arato_id } = resultado.data;
  const escopo = { id, empresa_id: empresa.id };
  const contrato = await prisma.aratoContrato.findFirst({
    where: escopo,
    select: { assinado_em: true, conta_arato_id: true, atualizado_em: true, acesso_confirmado_em: true },
  });

  if (!contrato) return Response.json({ erro: "Contrato não encontrado." }, { status: 404 });
  if (!contrato.assinado_em) return Response.json({ erro: "Registre a assinatura do contrato para vincular uma conta." }, { status: 422 });
  if (contrato.conta_arato_id === conta_arato_id) return Response.json({ ok: true, id });
  if (contrato.acesso_confirmado_em) {
    return Response.json({ erro: "Este contrato já controla o acesso da conta vinculada." }, { status: 409 });
  }
  if (contrato.atualizado_em.getTime() !== new Date(versao).getTime()) {
    return Response.json({ erro: "O contrato mudou. Reabra o vínculo para carregar a versão atual." }, { status: 409 });
  }

  if (conta_arato_id) {
    const carteira = await consultarClientesArato();
    if (carteira.estado !== "ok") return Response.json({ erro: "A carteira do Arato está indisponível. Tente novamente." }, { status: 503 });
    if (!carteira.dados.contas.some(conta => conta.id === conta_arato_id)) {
      return Response.json({ erro: "Esta conta não está disponível na carteira do Arato." }, { status: 422 });
    }
  }

  const atualizados = await prisma.aratoContrato.updateMany({
    where: { ...escopo, atualizado_em: contrato.atualizado_em, assinado_em: { not: null }, acesso_confirmado_em: null },
    data: {
      conta_arato_id,
      conta_vinculada_em: conta_arato_id ? new Date() : null,
      conta_vinculada_por: conta_arato_id ? empresa.usuarioId : null,
      pacote_aplicado_em: null,
      pacote_aplicado_por: null,
    },
  });
  if (atualizados.count !== 1) {
    return Response.json({ erro: "O contrato mudou. Reabra o vínculo para carregar a versão atual." }, { status: 409 });
  }

  revalidatePath("/arato/contratos");
  return Response.json({ ok: true, id });
}
