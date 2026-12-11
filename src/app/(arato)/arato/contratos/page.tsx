import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { consultarCatalogoArato, consultarClientesArato } from "@/lib/arato/catalogo";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { formatarDataArato, moedaArato } from "@/lib/arato/apresentacao";
import { adicionaisPropostaArato } from "@/lib/arato/propostas";
import { prisma } from "@/lib/prisma";
import EditorMinuta from "./editor-minuta";
import RegistrarAssinatura from "./registrar-assinatura";
import VincularContaArato from "./vincular-conta";
import PainelOperacao from "./painel-operacao";
import { hojeCuiaba } from "@/lib/arato/financeiro";

export const metadata: Metadata = { title: "Contratos" };

const incluirProposta = {
  proposta: { include: { oportunidade: { select: { nome: true, fazenda: true, conta_arato_id: true, email: true } } } },
} as const;

const dataHoraCuiaba = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short", timeStyle: "short", timeZone: "America/Cuiaba",
});

const dataFormatada = (data: Date) => formatarDataArato(data.toISOString().slice(0, 10));

export default async function ContratosArato({ searchParams }: {
  searchParams: Promise<{ rascunho?: string; assinar?: string; vinculo?: string; conta?: string; operacao?: string }>;
}) {
  const empresa = await exigirAcessoArato();
  const params = await searchParams;
  const id = z.uuid().safeParse(params.operacao ?? params.vinculo ?? params.assinar ?? params.rascunho);
  const contaFiltro = z.uuid().safeParse(params.conta);
  if (params.conta && !contaFiltro.success) notFound();

  const [contratos, rascunho] = await Promise.all([
    prisma.aratoContrato.findMany({
      where: { empresa_id: empresa.id, ...(contaFiltro.success ? { conta_arato_id: contaFiltro.data } : {}) },
      include: incluirProposta,
      orderBy: { atualizado_em: "desc" },
    }),
    id.success ? prisma.aratoContrato.findFirst({
      where: { id: id.data, empresa_id: empresa.id },
      include: incluirProposta,
    }) : null,
  ]);
  if ((params.rascunho || params.assinar || params.vinculo || params.operacao) && !rascunho) notFound();
  if (!params.operacao && !params.vinculo && params.assinar && rascunho?.assinado_em) redirect(`/arato/contratos?rascunho=${rascunho.id}`);
  if (!params.operacao && params.vinculo && !rascunho?.assinado_em) notFound();
  const operacao = Boolean(params.operacao && rascunho);
  const vincular = Boolean(!operacao && params.vinculo && rascunho);
  const registrar = Boolean(!operacao && !vincular && params.assinar && rascunho);
  const [carteira, catalogo] = vincular
    ? await Promise.all([consultarClientesArato(), consultarCatalogoArato()])
    : [null, null];
  const contas = carteira?.estado === "ok"
    ? carteira.dados.contas.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
    : null;
  const sugestao = rascunho?.proposta.oportunidade.conta_arato_id;
  const sugestaoDisponivel = sugestao && contas?.some(conta => conta.id === sugestao) ? sugestao : null;
  const hoje = hojeCuiaba();

  const adicionais = adicionaisPropostaArato.safeParse(rascunho?.proposta.adicionais);

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Contratos</h1>
          <p className="mt-2 text-[#435b52]">Prepare minutas e registre a assinatura dos contratos do Arato.</p>
        </div>
        <Link href={contaFiltro.success ? "/arato/contratos" : "/arato/propostas"}
          className="rounded-md border border-[#cedbd1] bg-white px-4 py-2 text-sm font-medium">
          {contaFiltro.success ? "Todos os contratos" : "Ver propostas"}
        </Link>
      </div>
      {contratos.length === 0 ? (
        <p className="mt-6 rounded-xl border border-[#dbe5de] bg-white p-6 text-[#435b52]">{contaFiltro.success ? "Nenhum contrato vinculado a esta conta." : "Nenhum contrato cadastrado."}</p>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-xl border border-[#dbe5de] bg-white" tabIndex={0} role="region" aria-label="Contratos do Arato">
          <table className="w-full min-w-[34rem] text-left text-sm">
            <thead className="bg-[#eaf1eb]">
              <tr>{["Cliente", "Pacote", "Valor mensal", "Data do aceite", "Situação", "Conta do Arato", "Operação"].map(titulo => (
                <th scope="col" key={titulo} className="px-4 py-3 font-semibold">{titulo}</th>
              ))}</tr>
            </thead>
            <tbody className="divide-y divide-[#dbe5de]">
              {contratos.map(({ id, proposta, data_aceite, assinado_em, conta_arato_id }) => (
                <tr key={id}>
                  <th scope="row" className="px-4 py-3 font-semibold">
                    <Link href={`/arato/contratos?rascunho=${id}`} className="underline">{proposta.oportunidade.fazenda || proposta.oportunidade.nome}</Link>
                  </th>
                  <td className="px-4 py-3">{proposta.pacote_nome}</td>
                  <td className="whitespace-nowrap px-4 py-3">{moedaArato.format(Number(proposta.total_mensal))}</td>
                  <td className="whitespace-nowrap px-4 py-3">{dataFormatada(data_aceite)}</td>
                  <td className="px-4 py-3">
                    {assinado_em ? <span>Assinado em {dataFormatada(assinado_em)}</span> : (
                      <div className="flex flex-wrap items-center gap-x-3">
                        <span>Rascunho</span><Link href={`/arato/contratos?assinar=${id}`} className="underline">Registrar assinatura</Link>
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {assinado_em ? (
                      <Link href={`/arato/contratos?vinculo=${id}`} className="underline">
                        {conta_arato_id ? "Revisar vínculo" : "Vincular conta"}
                      </Link>
                    ) : "—"}
                  </td>
                  <td className="px-4 py-3"><Link href={`/arato/contratos?operacao=${id}`} className="underline">Configurar</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rascunho && registrar && (
        <RegistrarAssinatura key={rascunho.id} cliente={rascunho.proposta.oportunidade.fazenda || rascunho.proposta.oportunidade.nome}
          hoje={hoje} inicial={{
            id: rascunho.id, versao: rascunho.atualizado_em.toISOString(), assinado_em: hoje, referencia_assinatura: "",
          }}
        />
      )}
      {rascunho && vincular && (
        <VincularContaArato key={rascunho.atualizado_em.toISOString()} cliente={rascunho.proposta.oportunidade.fazenda || rascunho.proposta.oportunidade.nome}
          inicial={{
            id: rascunho.id, versao: rascunho.atualizado_em.toISOString(),
            conta_arato_id: rascunho.conta_arato_id ?? sugestaoDisponivel,
          }}
          contaVinculada={rascunho.conta_arato_id} sugestao={sugestaoDisponivel} contas={contas}
          catalogo={catalogo?.estado === "ok" ? catalogo.dados : null}
          pacote={{ id: rascunho.proposta.pacote_id, nome: rascunho.proposta.pacote_nome }}
          adicionais={adicionais.success ? adicionais.data : null}
          acessoAtivo={Boolean(rascunho.acesso_confirmado_em)}
          aplicadoEm={rascunho.pacote_aplicado_em ? dataHoraCuiaba.format(rascunho.pacote_aplicado_em) : null}
        />
      )}
      {rascunho && operacao && (
        <PainelOperacao
          inicial={{
            id: rascunho.id, versao: rascunho.atualizado_em.toISOString(),
            cliente_nome: rascunho.cliente_nome ?? rascunho.proposta.oportunidade.nome,
            cliente_email: rascunho.cliente_email ?? rascunho.proposta.oportunidade.email ?? "",
            cliente_documento: rascunho.cliente_documento ?? "",
            fazenda_nome: rascunho.fazenda_nome ?? rascunho.proposta.oportunidade.fazenda ?? "",
            cobranca_recorrente: rascunho.cobranca_recorrente, acesso_automatico: rascunho.acesso_automatico,
            primeira_competencia: rascunho.primeira_competencia ?? hoje.slice(0, 7), dia_vencimento: rascunho.dia_vencimento ?? 10,
            bpo_nome: rascunho.bpo_nome ?? "", bpo_percentual: Number(rascunho.bpo_percentual ?? 0),
          }}
          stripeTesteStatus={rascunho.stripe_assinatura_teste_status}
          assinado={Boolean(rascunho.assinado_em)} assinatura={Boolean(rascunho.assinatura_externa_id)}
          testeConcluido={Boolean(rascunho.assinatura_teste_concluida_em)} ativa={Boolean(rascunho.acesso_confirmado_em)}
          bloqueada={Boolean(rascunho.acesso_bloqueado_em)}
          documento={rascunho.arquivo_assinado_url?.startsWith("https://") ? rascunho.arquivo_assinado_url : null}
          enviadoSemId={Boolean(rascunho.assinatura_solicitada_em && !rascunho.assinatura_externa_id && !rascunho.assinado_em)}
          substituida={Boolean(rascunho.acesso_substituido_em)}
          atualizarSandbox={Boolean(rascunho.assinatura_externa_id && rascunho.assinatura_sandbox && process.env.ARATO_AUTHENTIQUE_PRODUCAO === "true")}
        />
      )}
      {rascunho && !registrar && !vincular && !operacao && (
        <EditorMinuta key={rascunho.id}
          inicial={{ id: rascunho.id, versao: rascunho.atualizado_em.toISOString(), minuta: rascunho.minuta ?? "" }}
          cliente={rascunho.proposta.oportunidade.fazenda || rascunho.proposta.oportunidade.nome}
          resumo={`${rascunho.proposta.pacote_nome} · ${moedaArato.format(Number(rascunho.proposta.total_mensal))} / mês`}
          data={dataFormatada(rascunho.data_aceite)} referencia={rascunho.referencia_aceite}
          adicionais={adicionais.success ? adicionais.data.map(item => `${item.nome} (${moedaArato.format(item.mensalidade)})`) : []}
          observacoes={rascunho.proposta.observacoes}
          assinatura={rascunho.assinado_em && rascunho.referencia_assinatura
            ? { data: dataFormatada(rascunho.assinado_em), referencia: rascunho.referencia_assinatura }
            : undefined}
          podeFaturar={rascunho.proposta.total_mensal.gt(0)}
          temContaVinculada={Boolean(rascunho.conta_arato_id)}
          emAssinatura={Boolean(rascunho.assinatura_solicitada_em && !rascunho.assinatura_sandbox)}
        />
      )}
    </>
  );
}
