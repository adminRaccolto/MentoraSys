import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { publicarPropostaArato } from "@/lib/arato/fluxo-cliente";
import { enviarEmailArato } from "@/lib/arato/mensagens";
import { linkPublicoArato } from "@/lib/arato/publicacao";
import { lerDadosArato } from "@/lib/arato/requisicao";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

export async function POST(request: Request) {
  const empresa = await exigirAcessoArato();
  const entrada = await lerDadosArato(request, 4096);
  if (entrada.erro) return entrada.erro;
  const validacao = publicarPropostaArato.safeParse(entrada.dados);
  if (!validacao.success) return Response.json({ erro: "Confira o e-mail e a proposta." }, { status: 422 });
  const { id, versao, canal, email } = validacao.data;
  const escopo = { id, empresa_id: empresa.id, aceite_registrado_em: null };
  const proposta = await prisma.aratoProposta.findFirst({
    where: escopo, select: { publicacao_nonce: true, publica_ate: true, email_publicacao: true, convite_enviado_em: true },
  });
  if (!proposta) return Response.json({ erro: "A proposta já recebeu aceite ou está indisponível." }, { status: 409 });
  const emailEscolhido = email || null;
  const publicada = proposta.publicacao_nonce && proposta.publica_ate && proposta.publica_ate > new Date();
  if (publicada && proposta.email_publicacao !== emailEscolhido) {
    return Response.json({ erro: "Encerre o link atual antes de alterar o destinatário." }, { status: 409 });
  }

  const nonce = publicada ? proposta.publicacao_nonce! : randomUUID();
  const link = linkPublicoArato(id, nonce);
  if (!link) return Response.json({ erro: "A publicação de propostas precisa ser configurada." }, { status: 503 });

  if (!publicada) {
    const gravadas = await prisma.aratoProposta.updateMany({
      where: { ...escopo, atualizado_em: new Date(versao) },
      data: { publicada_em: new Date(), publicacao_nonce: nonce, publica_ate: new Date(Date.now() + 7 * 86400000),
        email_publicacao: emailEscolhido, convite_enviado_em: null },
    });
    if (gravadas.count !== 1) return Response.json({ erro: "A proposta mudou. Reabra a versão atual." }, { status: 409 });
  }

  let enviada = Boolean(publicada && proposta.convite_enviado_em);
  if (canal === "EMAIL" && !enviada) {
    enviada = await enviarEmailArato(email, "Sua proposta do Arato", `Consulte a proposta do Arato e, se estiver de acordo, registre seu aceite neste endereço: ${link}\n\nRaccolto • Gestão Arato`, `arato-proposta-${nonce}`);
    if (enviada) await prisma.aratoProposta.updateMany({
      where: { id, empresa_id: empresa.id, publicacao_nonce: nonce },
      data: { convite_enviado_em: new Date() },
    });
  }
  revalidatePath("/arato/propostas");
  return Response.json({ ok: true, link, enviada });
}

export async function DELETE(request: Request) {
  const empresa = await exigirAcessoArato();
  const entrada = await lerDadosArato(request, 4096);
  if (entrada.erro) return entrada.erro;
  const valido = z.object({ id: z.uuid(), versao: z.iso.datetime() }).safeParse(entrada.dados);
  if (!valido.success) return Response.json({ erro: "Proposta inválida." }, { status: 422 });

  const encerradas = await prisma.aratoProposta.updateMany({
    where: { id: valido.data.id, empresa_id: empresa.id, atualizado_em: new Date(valido.data.versao), aceite_registrado_em: null },
    data: { publicada_em: null, publicacao_nonce: null, publica_ate: null, email_publicacao: null, convite_enviado_em: null },
  });
  if (encerradas.count !== 1) return Response.json({ erro: "O link mudou ou a proposta já foi aceita." }, { status: 409 });

  revalidatePath("/arato/propostas");
  return Response.json({ ok: true });
}
