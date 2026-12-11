import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { formatarDataArato, moedaArato } from "@/lib/arato/apresentacao";
import { formatarCompetenciaArato } from "@/lib/arato/faturamento";
import { hojeCuiaba } from "@/lib/arato/financeiro";
import { prisma } from "@/lib/prisma";
import { stripeTesteArato } from "@/lib/arato/stripe-teste";
import { stripeCobrancasArato } from "@/lib/arato/stripe-cobrancas";
import CobrancaStripe from "./cobranca-stripe";
import FaturaStripeTeste from "./fatura-stripe-teste";
import EditorMensalidade from "./editor-mensalidade";

export const metadata: Metadata = { title: "Faturamento" };

const dia = (data: Date) => data.toISOString().slice(0, 10);

export default async function FaturamentoArato({ searchParams }: {
  searchParams: Promise<{ contrato?: string; competencia?: string }>;
}) {
  const empresa = await exigirAcessoArato();
  const stripeProducao = Boolean(stripeCobrancasArato());
  const stripeDisponivel = Boolean(stripeTesteArato());
  const params = await searchParams;
  const id = z.uuid().safeParse(params.contrato);
  const hoje = hojeCuiaba();
  const mes = typeof params.competencia === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(params.competencia)
    ? params.competencia : hoje.slice(0, 7);

  const [contratos, mensalidades] = await Promise.all([
    prisma.aratoContrato.findMany({
      where: { empresa_id: empresa.id, assinado_em: { not: null }, proposta: { total_mensal: { gt: 0 } } },
      orderBy: { assinado_em: "desc" },
      select: {
        id: true,
        proposta: { select: { pacote_nome: true, total_mensal: true, oportunidade: { select: { nome: true, fazenda: true } } } },
      },
    }),
    prisma.aratoTituloFinanceiro.findMany({
      where: { empresa_id: empresa.id, contrato_id: { not: null }, competencia: mes },
      orderBy: [{ vencimento: "asc" }, { id: "asc" }],
      select: { id: true, contrato_id: true, contraparte: true, vencimento: true, valor: true, baixado_em: true, asaas_link: true, asaas_pagamento_id: true, asaas_solicitado_em: true, stripe_solicitado_em: true, stripe_enviado_em: true, stripe_link: true, stripe_status: true, stripe_teste: { select: { link: true, status: true } } },
    }),
  ]);

  const selecionado = id.success ? contratos.find(contrato => contrato.id === id.data) : null;
  if (params.contrato && !selecionado) notFound();
  const lancadas = new Set(mensalidades.map(mensalidade => mensalidade.contrato_id));

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Faturamento</h1>
          <p className="mt-2 text-[#435b52]">Lance mensalidades de contratos assinados por competência e registre os recebimentos no Financeiro.</p>
        </div>
        <Link href="/arato/contratos" className="rounded-md border border-[#cedbd1] bg-white px-4 py-2 text-sm font-medium">Ver contratos</Link>
      </div>
      <form className="mt-6 flex flex-wrap items-end gap-3" action="/arato/faturamento">
        <label className="grid gap-1 text-sm font-medium">
          Competência
          <input type="month" name="competencia" defaultValue={mes} required
            placeholder="AAAA-MM" pattern="[0-9]{4}-(0[1-9]|1[0-2])" className="min-h-10 rounded-md border border-[#cedbd1] bg-white px-3" />
        </label>
        <button type="submit" className="min-h-10 rounded-md bg-[#234d43] px-4 text-sm font-medium text-white">Filtrar</button>
      </form>

      <section className="mt-7" aria-labelledby="mensalidades-arato">
        <h2 id="mensalidades-arato" className="text-lg font-semibold">Mensalidades de {formatarCompetenciaArato(mes)}</h2>
        {mensalidades.length === 0 ? (
          <p className="mt-3 rounded-xl border border-[#dbe5de] bg-white p-5 text-[#435b52]">Nenhuma mensalidade lançada nesta competência.</p>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-xl border border-[#dbe5de] bg-white" tabIndex={0} role="region" aria-label="Mensalidades da competência">
            <table className="w-full min-w-[32rem] text-left text-sm">
              <thead className="bg-[#eaf1eb]">
                <tr>{["Cliente", "Vencimento", "Valor", "Situação", "Cobrança"].map(nome => (
                  <th key={nome} scope="col" className="px-4 py-3 font-semibold">{nome}</th>
                ))}</tr>
              </thead>
              <tbody className="divide-y divide-[#dbe5de]">
                {mensalidades.map(item => (
                  <tr key={item.id}>
                    <th scope="row" className="px-4 py-3 font-semibold">
                      <Link href={`/arato/financeiro?editar=${item.id}`} className="underline">{item.contraparte}</Link>
                    </th>
                    <td className="whitespace-nowrap px-4 py-3">{formatarDataArato(dia(item.vencimento))}</td>
                    <td className="whitespace-nowrap px-4 py-3">{moedaArato.format(Number(item.valor))}</td>
                    <td className="px-4 py-3">{item.baixado_em ? "Recebida" : dia(item.vencimento) < hoje ? "Vencida" : "Em aberto"}</td>
                    <td className="px-4 py-3">
                      {item.asaas_link?.startsWith("https://") ? (
                        <a href={item.asaas_link} target="_blank" rel="noreferrer" className="underline">Ver cobrança emitida</a>
                      ) : item.asaas_pagamento_id || item.asaas_solicitado_em ? "Cobrança legada" : item.stripe_solicitado_em || (stripeProducao && !item.baixado_em) ? (
                        <CobrancaStripe titulo={item.id} link={item.stripe_link} status={item.stripe_status}
                          enviado={Boolean(item.stripe_enviado_em)} emitir={stripeProducao && !item.baixado_em} />
                      ) : item.stripe_teste || (stripeDisponivel && !item.baixado_em) ? (
                        <FaturaStripeTeste tituloId={item.id} fatura={item.stripe_teste} emitir={stripeDisponivel && !item.baixado_em} />
                      ) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="mt-7" aria-labelledby="contratos-faturamento">
        <h2 id="contratos-faturamento" className="text-lg font-semibold">Contratos com mensalidade</h2>
        {contratos.length === 0 ? (
          <p className="mt-3 rounded-xl border border-[#dbe5de] bg-white p-5 text-[#435b52]">Nenhum contrato assinado com mensalidade acima de zero.</p>
        ) : (
          <ul className="mt-3 divide-y divide-[#dbe5de] rounded-xl border border-[#dbe5de] bg-white">
            {contratos.map(({ id, proposta }) => (
              <li key={id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <div>
                  <Link href={`/arato/contratos?rascunho=${id}`} className="font-medium underline">{proposta.oportunidade.fazenda || proposta.oportunidade.nome}</Link>
                  <p className="text-[#435b52]">{proposta.pacote_nome} · {moedaArato.format(Number(proposta.total_mensal))} / mês</p>
                </div>
                {lancadas.has(id) ? <span className="text-[#435b52]">Lançada em {formatarCompetenciaArato(mes)}</span> : (
                  <Link href={`/arato/faturamento?competencia=${mes}&contrato=${id}`} className="rounded-md border px-3 py-2 font-medium hover:bg-[#eaf1eb]">Lançar mensalidade</Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      {selecionado && (
        <EditorMensalidade key={selecionado.id} cliente={selecionado.proposta.oportunidade.fazenda || selecionado.proposta.oportunidade.nome}
          valor={moedaArato.format(Number(selecionado.proposta.total_mensal))}
          inicial={{ contrato_id: selecionado.id, competencia: mes, vencimento: "" }} />
      )}
    </>
  );
}
