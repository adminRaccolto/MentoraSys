import { revalidatePath } from "next/cache";
import { esquemaAceiteArato, esquemaMinutaArato } from "@/lib/arato/contratos";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { hojeCuiaba } from "@/lib/arato/financeiro";
import { lerDadosArato } from "@/lib/arato/requisicao";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  const empresa = await exigirAcessoArato();
  const entrada = await lerDadosArato(request, 4096);
  if (entrada.erro) return entrada.erro;

  const resultado = esquemaAceiteArato.safeParse(entrada.dados);
  if (!resultado.success || resultado.data.data_aceite > hojeCuiaba()) {
    return Response.json({ erro: "Confira a data e a referência do aceite recebido." }, { status: 422 });
  }

  const aceite = resultado.data;
  const escopo = { empresa_id: empresa.id, proposta_id: aceite.proposta_id };

  const operacao = await prisma.$transaction(async tx => {
    const existente = await tx.aratoContrato.findFirst({ where: escopo, select: { id: true } });
    if (existente) return { id: existente.id };

    const atualizadas = await tx.aratoProposta.updateMany({
      where: {
        empresa_id: empresa.id,
        id: aceite.proposta_id,
        atualizado_em: new Date(aceite.versao),
        aceite_registrado_em: null,
      },
      data: { aceite_registrado_em: new Date() },
    });

    if (atualizadas.count === 0) {
      const contrato = await tx.aratoContrato.findFirst({ where: escopo, select: { id: true } });
      if (contrato) return { id: contrato.id };

      const proposta = await tx.aratoProposta.findFirst({
        where: { empresa_id: empresa.id, id: aceite.proposta_id },
        select: { id: true },
      });
      return proposta
        ? { erro: "A proposta mudou. Reabra a versão atual para registrar o aceite.", status: 409 }
        : { erro: "Proposta não encontrada.", status: 404 };
    }

    return tx.aratoContrato.create({
      data: {
        ...escopo,
        data_aceite: new Date(`${aceite.data_aceite}T00:00:00Z`),
        referencia_aceite: aceite.referencia_aceite,
        registrado_por: empresa.usuarioId,
      },
      select: { id: true },
    });
  });

  if ("erro" in operacao) return Response.json({ erro: operacao.erro }, { status: operacao.status });
  revalidatePath("/arato/propostas");
  revalidatePath("/arato/contratos");
  return Response.json({ ok: true, id: operacao.id });
}

export async function PATCH(request: Request) {
  const empresa = await exigirAcessoArato();
  const entrada = await lerDadosArato(request, 65536);
  if (entrada.erro) return entrada.erro;

  const resultado = esquemaMinutaArato.safeParse(entrada.dados);
  if (!resultado.success) return Response.json({ erro: "Confira o texto da minuta." }, { status: 422 });

  const { id, versao, minuta } = resultado.data;
  const alterados = await prisma.aratoContrato.updateMany({
    where: { id, empresa_id: empresa.id, atualizado_em: new Date(versao), assinado_em: null,
      OR: [{ assinatura_solicitada_em: null }, { assinatura_sandbox: true }],
    },
    data: { minuta: minuta || null },
  });

  if (alterados.count !== 1) {
    return Response.json({ erro: "O contrato mudou ou a assinatura já foi registrada. Reabra para consultar a versão atual." }, { status: 409 });
  }

  revalidatePath("/arato/contratos");
  return Response.json({ ok: true, id });
}
