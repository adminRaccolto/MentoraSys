import { revalidatePath } from "next/cache";
import { avancarFaseCrm } from "@/lib/arato/avancar-crm";
import { horarioDemonstracao, numeroWhatsapp } from "@/lib/arato/demonstracao";
import { acaoDemonstracao } from "@/lib/arato/demonstracao-validacao";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { lerDadosArato } from "@/lib/arato/requisicao";
import { prisma } from "@/lib/prisma";

export async function PATCH(request: Request) {
  const empresa = await exigirAcessoArato();
  const entrada = await lerDadosArato(request, 4096);
  if (entrada.erro) return entrada.erro;
  const analisada = acaoDemonstracao.safeParse(entrada.dados);
  if (!analisada.success) return Response.json({ erro: "Confira os dados da demonstração." }, { status: 422 });

  const acao = analisada.data;
  const chave = { empresa_id: empresa.id, oportunidade_id: acao.id };
  const inicio = acao.acao === "AGENDAR" ? horarioDemonstracao(acao.data, acao.hora) : null;
  if (inicio && inicio < new Date()) {
    return Response.json({ erro: "Escolha um horário futuro no fuso de Cuiabá." }, { status: 422 });
  }

  const resultado = await prisma.$transaction(async tx => {
    const oportunidade = await tx.aratoOportunidade.findUnique({
      where: { empresa_id_id: { empresa_id: empresa.id, id: acao.id } }, select: { id: true },
    });
    if (!oportunidade) return 404;

    if (acao.acao === "CONTATO") {
      const contato_em = new Date();
      await tx.aratoDemonstracao.createMany({ data: { ...chave, contato_em }, skipDuplicates: true });
      await tx.aratoDemonstracao.updateMany({ where: { ...chave, contato_em: null }, data: { contato_em } });
      return 200;
    }

    const humana = acao.acao === "AGENDAR" && acao.modalidade === "HUMANA";
    const dados = {
      inicio,
      modalidade: acao.acao === "AGENDAR" ? acao.modalidade : null,
      duracao_minutos: acao.acao === "AGENDAR" ? acao.duracao : null,
      implantador: humana ? acao.implantador : null,
      telefone_implantador: humana ? numeroWhatsapp(acao.telefoneImplantador) : null,
      link_reuniao: humana ? acao.linkReuniao || null : null,
    };
    const { count } = acao.versao
      ? await tx.aratoDemonstracao.updateMany({
        where: { ...chave, atualizado_em: new Date(acao.versao) }, data: dados,
      })
      : await tx.aratoDemonstracao.createMany({ data: { ...chave, ...dados }, skipDuplicates: true });
    if (!count) return 409;
    if (acao.acao === "AGENDAR") {
      await avancarFaseCrm(tx, { empresa_id: empresa.id, id: acao.id }, "DEMONSTRACAO");
    }
    return 200;
  });
  if (resultado === 404) return Response.json({ erro: "Oportunidade não encontrada." }, { status: 404 });
  if (resultado === 409) return Response.json({ erro: "O agendamento mudou. Confira a versão atual." }, { status: 409 });

  revalidatePath("/arato/crm");
  revalidatePath("/arato/crm/agenda");
  revalidatePath(`/arato/crm/demonstracao/${acao.id}`);
  return Response.json({ ok: true });
}
