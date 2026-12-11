import { revalidatePath } from "next/cache";
import { aplicarPacoteContratadoArato } from "@/lib/arato/catalogo";
import { esquemaAplicarPacoteArato } from "@/lib/arato/contratos";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { adicionaisPropostaArato, beneficiosContratados } from "@/lib/arato/propostas";
import { lerDadosArato } from "@/lib/arato/requisicao";
import { prisma } from "@/lib/prisma";

class FalhaAplicacao extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function POST(request: Request) {
  const empresa = await exigirAcessoArato();
  const entrada = await lerDadosArato(request, 4096);
  if (entrada.erro) return entrada.erro;

  const resultado = esquemaAplicarPacoteArato.safeParse(entrada.dados);
  if (!resultado.success) return Response.json({ erro: "Confira o contrato e a conta vinculada." }, { status: 422 });

  const { id, versao, conta_arato_id } = resultado.data;
  const escopo = { id, empresa_id: empresa.id };

  try {
    const aplicacao = await prisma.$transaction(async tx => {
      const contrato = await tx.aratoContrato.findFirst({
        where: escopo,
        select: {
          assinado_em: true,
          conta_arato_id: true,
          atualizado_em: true,
          proposta: { select: { pacote_id: true, adicionais: true } },
        },
      });
      if (!contrato) throw new FalhaAplicacao("Contrato não encontrado.", 404);

      if (!contrato.assinado_em || contrato.conta_arato_id !== conta_arato_id
        || contrato.atualizado_em.getTime() !== new Date(versao).getTime()) {
        throw new FalhaAplicacao("O contrato ou o vínculo mudou. Reabra e confira a conta atual.", 409);
      }

      const adicionais = adicionaisPropostaArato.safeParse(contrato.proposta.adicionais);
      if (!adicionais.success) throw new FalhaAplicacao("Revise os adicionais da proposta aceita.", 422);

      // A atualização mantém o vínculo bloqueado até a confirmação do Arato.
      const travado = await tx.aratoContrato.updateMany({
        where: { ...escopo, conta_arato_id, atualizado_em: contrato.atualizado_em, assinado_em: { not: null } },
        data: { atualizado_em: new Date() },
      });
      if (travado.count !== 1) throw new FalhaAplicacao("O vínculo mudou. Reabra e confira a conta atual.", 409);

      const aplicado = await aplicarPacoteContratadoArato(
        conta_arato_id, contrato.proposta.pacote_id, beneficiosContratados(adicionais.data),
      );
      if (aplicado.estado === "recusado") throw new FalhaAplicacao("O pacote ou os adicionais do contrato precisam ser revistos no catálogo atual.", 422);
      if (aplicado.estado === "nao_encontrado") throw new FalhaAplicacao("A conta vinculada não está disponível no Arato.", 404);
      if (aplicado.estado !== "ok") throw new FalhaAplicacao("O Arato não confirmou a aplicação. Tente novamente.", 503);

      await tx.aratoContrato.update({
        where: escopo,
        data: { pacote_aplicado_em: new Date(), pacote_aplicado_por: empresa.usuarioId },
      });

      return aplicado.dados;
    }, { timeout: 15000 });

    revalidatePath("/arato/contratos");
    revalidatePath("/arato/clientes");
    return Response.json({ ok: true, alterado: aplicacao.alterado });
  } catch (erro) {
    if (erro instanceof FalhaAplicacao) return Response.json({ erro: erro.message }, { status: erro.status });
    console.error("[arato/contratos/pacote] Falha ao registrar a confirmação.");
    return Response.json({ erro: "A aplicação ainda não foi confirmada. Reabra o vínculo e tente novamente." }, { status: 503 });
  }
}
