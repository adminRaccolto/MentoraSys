import { revalidatePath } from "next/cache";
import { aceitePublicoArato } from "@/lib/arato/fluxo-cliente";
import { hojeCuiaba } from "@/lib/arato/financeiro";
import { buscarPropostaPublica } from "@/lib/arato/publicacao";
import { lerDadosArato } from "@/lib/arato/requisicao";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  const entrada = await lerDadosArato(request, 4096);
  if (entrada.erro) return entrada.erro;
  const valido = aceitePublicoArato.safeParse(entrada.dados);
  if (!valido.success) return Response.json({ erro: "Confira os dados, o CPF ou CNPJ e a confirmação do aceite." }, { status: 422 });

  const { token, aceite: _aceite, ...dados } = valido.data;
  const proposta = await buscarPropostaPublica(token);
  if (!proposta) return Response.json({ erro: "Este link não está disponível." }, { status: 404 });
  if (proposta.contrato) return Response.json({ ok: true });
  if (proposta.email_publicacao && proposta.email_publicacao !== dados.cliente_email) {
    return Response.json({ erro: "Use o e-mail que recebeu esta proposta." }, { status: 422 });
  }

  const registrado = await prisma.$transaction(async tx => {
    const atualizadas = await tx.aratoProposta.updateMany({
      where: { id: proposta.id, empresa_id: proposta.empresa_id, publicacao_nonce: proposta.publicacao_nonce,
        publica_ate: { gt: new Date() }, aceite_registrado_em: null },
      data: { aceite_registrado_em: new Date() },
    });
    if (!atualizadas.count) return Boolean(await tx.aratoContrato.findFirst({
      where: { empresa_id: proposta.empresa_id, proposta_id: proposta.id }, select: { id: true },
    }));
    await tx.aratoContrato.create({ data: {
      ...dados, empresa_id: proposta.empresa_id, proposta_id: proposta.id,
      data_aceite: new Date(`${hojeCuiaba()}T00:00:00Z`), referencia_aceite: "Aceite do cliente pelo link da proposta",
      registrado_por: "cliente-link",
    } });
    return true;
  });
  if (!registrado) return Response.json({ erro: "O link foi encerrado. Peça a proposta atualizada." }, { status: 409 });

  revalidatePath("/arato/propostas");
  revalidatePath("/arato/contratos");
  return Response.json({ ok: true });
}
