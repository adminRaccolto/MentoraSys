import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  exibirHorarioDemonstracao, horarioParaFormulario, linkWhatsappDemonstracao,
  nomesModalidadesDemonstracao,
} from "@/lib/arato/demonstracao";
import { percentualApresentacao } from "@/lib/arato/video-apresentacao";
import { idLeadArato } from "@/lib/arato/demonstracao-validacao";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { prisma } from "@/lib/prisma";
import { FormularioDemonstracao } from "./formulario";

export const metadata: Metadata = { title: "Agendamento de demonstração" };
const linkAcao = "inline-block rounded-lg border border-[#c8d8e6] px-3 py-2 text-sm font-medium text-[#194b76] hover:bg-[#edf4fb]";

export default async function DemonstracaoLead({ params }: { params: Promise<{ id: string }> }) {
  const empresa = await exigirAcessoArato();
  const { id } = await params;
  if (!idLeadArato.safeParse(id).success) notFound();
  const [lead, video] = await Promise.all([
    prisma.aratoOportunidade.findUnique({
      where: { empresa_id_id: { empresa_id: empresa.id, id } },
      select: {
        nome: true, fazenda: true, telefone: true, preferencia_demonstracao: true, demonstracao: true,
        acessos_video: { select: { id: true, email: true, segundos: true, ultimo_acesso: true }, orderBy: { email: "asc" } },
      },
    }),
    prisma.aratoVideoDemonstracao.findUnique({
      where: { empresa_id_topico: { empresa_id: empresa.id, topico: "geral" } },
      select: { url: true },
    }),
  ]);
  if (!lead) notFound();

  const agenda = lead.demonstracao;
  const inicio = agenda?.inicio;
  const horario = inicio ? exibirHorarioDemonstracao(inicio) : "";
  const saudacao = `Olá, ${lead.nome.split(/\s+/)[0]}! Aqui é a equipe do Arato.`;
  const primeiroContato = {
    HUMANA: "Recebemos seu pedido para falar com um consultor. Qual horário funciona melhor para você?",
    IA: "Recebemos seu pedido de demonstração em vídeo. Posso ajudar você a conhecer o Arato?",
  };
  const mensagem = lead.preferencia_demonstracao
    ? primeiroContato[lead.preferencia_demonstracao]
    : "Podemos combinar um horário para você conhecer o Arato em vídeo ou conversar com um consultor?";
  const contato = linkWhatsappDemonstracao(lead.telefone, `${saudacao} ${mensagem}`);
  const destino = agenda?.modalidade === "HUMANA" ? agenda.link_reuniao : video?.url;
  const nomeDestinatario = agenda?.modalidade === "HUMANA" ? "reunião" : "apresentação em vídeo";
  const basePublica = URL.parse(process.env.ARATO_GESTAO_PUBLIC_URL ?? "https://app.raccolto.com.br");
  const catalogo = agenda?.modalidade === "IA" && basePublica?.protocol === "https:"
    ? ` Vídeos por assunto: ${new URL("/arato-demonstracao", basePublica.origin)}` : "";
  const conviteLead = inicio && destino ? linkWhatsappDemonstracao(lead.telefone,
    `${saudacao} Sua ${nomeDestinatario} está agendada para ${horario} (horário de Cuiabá). Acesse: ${destino}${catalogo}`) : null;
  const conviteImplantador = inicio && agenda?.modalidade === "HUMANA" && destino
    ? linkWhatsappDemonstracao(agenda.telefone_implantador,
      `Olá! Demonstração Arato com ${lead.nome} em ${horario} (horário de Cuiabá). Link da reunião: ${destino}`)
    : null;
  const formulario = inicio ? horarioParaFormulario(inicio) : { data: "", hora: "" };

  return (
    <>
      <nav aria-label="Acessos da demonstração" className="flex flex-wrap gap-4 text-sm text-[#194b76]">
        <Link href="/arato/crm" className="underline">CRM</Link>
        <Link href="/arato/crm/agenda" className="underline">Agenda de demonstrações</Link>
        <Link href="/arato/crm/videos" className="underline">Catálogo de vídeos</Link>
      </nav>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight">Demonstração · {lead.nome}</h1>
      {lead.fazenda && <p className="mt-1 text-sm text-[#496278]">{lead.fazenda}</p>}

      <div className="mt-5 grid items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(17rem,1fr)]">
        <FormularioDemonstracao key={agenda?.atualizado_em.toISOString() ?? id} id={id} inicial={{
          versao: agenda?.atualizado_em.toISOString() ?? null, contato: Boolean(agenda?.contato_em),
          ...formulario, modalidade: agenda?.modalidade ?? lead.preferencia_demonstracao ?? "IA", duracao: agenda?.duracao_minutos ?? 30,
          implantador: agenda?.implantador ?? "", telefoneImplantador: agenda?.telefone_implantador ?? "",
          linkReuniao: agenda?.link_reuniao ?? "",
        }} />
        <aside className="space-y-4 rounded-xl border border-[#dce6ef] bg-[#f4f8fc] p-4">
          <div>
            <h2 className="font-semibold">WhatsApp do lead</h2>
            <p className="mt-1 text-sm text-[#496278]">{lead.telefone ?? "Sem telefone cadastrado."}</p>
            {contato && <a href={contato} target="_blank" rel="noopener noreferrer" className={`mt-2 ${linkAcao}`}>Abrir mensagem de primeiro contato</a>}
            {agenda?.contato_em && <p className="mt-2 text-sm text-[#496278]">Contato registrado em {exibirHorarioDemonstracao(agenda.contato_em)}.</p>}
          </div>
          {lead.acessos_video.length > 0 && (
            <div className="border-t border-[#dce6ef] pt-4">
              <h2 className="font-semibold">Visualização da apresentação</h2>
              <ul className="mt-2 space-y-2 text-sm text-[#496278]">
                {lead.acessos_video.map(acesso => {
                  const percentual = percentualApresentacao(acesso.segundos.length);
                  return (
                    <li key={acesso.id}>
                      <p className="break-all">{acesso.email}</p>
                      <p>{percentual === 100 ? "Concluída · 100%" : acesso.segundos.length ? `Assistindo · ${percentual}%` : "Aguardando reprodução"}</p>
                      {acesso.ultimo_acesso && <p>Última reprodução · {exibirHorarioDemonstracao(acesso.ultimo_acesso)} (Cuiabá)</p>}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          <div className="border-t border-[#dce6ef] pt-4">
            <h2 className="font-semibold">Convite</h2>
            {inicio && agenda.modalidade ? (
              <div className="mt-1 space-y-2 text-sm text-[#496278]">
                <p>{nomesModalidadesDemonstracao[agenda.modalidade]} · {horario} (Cuiabá)</p>
                {agenda.implantador && <p>Implantador · {agenda.implantador}</p>}
                {!destino && <p>{agenda.modalidade === "HUMANA" ? "Informe o link da reunião para preparar os convites pelo WhatsApp." : "O convite pelo WhatsApp fica disponível após cadastrar o vídeo geral."}</p>}
                {destino && !conviteLead && <p>Cadastre o telefone do lead no canal de origem para preparar o convite pelo WhatsApp.</p>}
                {agenda.modalidade === "HUMANA" && destino && !conviteImplantador && <p>Informe o WhatsApp do implantador para preparar o convite dele.</p>}
                <div className="flex flex-wrap gap-2">
                  <a href={`/api/arato/crm/demonstracao/${id}/agenda`} className={linkAcao}>Baixar convite de agenda</a>
                  {conviteLead && <a href={conviteLead} target="_blank" rel="noopener noreferrer" className={linkAcao}>Compartilhar com o lead</a>}
                  {conviteImplantador && <a href={conviteImplantador} target="_blank" rel="noopener noreferrer" className={linkAcao}>Compartilhar com o implantador</a>}
                </div>
              </div>
            ) : <p className="mt-1 text-sm text-[#496278]">Agende um horário para preparar o convite.</p>}
          </div>
        </aside>
      </div>
    </>
  );
}
