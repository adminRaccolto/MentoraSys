import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { formatarDataArato, moedaArato } from "@/lib/arato/apresentacao";
import { adicionaisPropostaArato } from "@/lib/arato/propostas";
import { prisma } from "@/lib/prisma";
import EditorMinuta from "./editor-minuta";
import RegistrarAssinatura from "./registrar-assinatura";
import { hojeCuiaba } from "@/lib/arato/financeiro";

export const metadata: Metadata = { title: "Contratos" };

const incluirProposta = {
  proposta: { include: { oportunidade: { select: { nome: true, fazenda: true } } } },
} as const;

const dataFormatada = (data: Date) => formatarDataArato(data.toISOString().slice(0, 10));

export default async function ContratosArato({ searchParams }: {
  searchParams: Promise<{ rascunho?: string; assinar?: string }>;
}) {
  const empresa = await exigirAcessoArato();
  const params = await searchParams;
  const id = z.uuid().safeParse(params.assinar ?? params.rascunho);
  const [contratos, rascunho] = await Promise.all([
    prisma.aratoContrato.findMany({
      where: { empresa_id: empresa.id },
      include: incluirProposta,
      orderBy: { atualizado_em: "desc" },
    }),
    id.success ? prisma.aratoContrato.findFirst({
      where: { id: id.data, empresa_id: empresa.id },
      include: incluirProposta,
    }) : null,
  ]);
  if ((params.rascunho || params.assinar) && !rascunho) notFound();
  if (params.assinar && rascunho?.assinado_em) redirect(`/arato/contratos?rascunho=${rascunho.id}`);
  const registrar = Boolean(params.assinar && rascunho);
  const hoje = hojeCuiaba();

  const adicionais = adicionaisPropostaArato.safeParse(rascunho?.proposta.adicionais);

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Contratos</h1>
          <p className="mt-2 text-[#435b52]">Prepare minutas e registre a assinatura dos contratos do Arato.</p>
        </div>
        <Link href="/arato/propostas" className="rounded-md border border-[#cedbd1] bg-white px-4 py-2 text-sm font-medium">Ver propostas</Link>
      </div>
      {contratos.length === 0 ? (
        <p className="mt-6 rounded-xl border border-[#dbe5de] bg-white p-6 text-[#435b52]">Nenhum rascunho de contrato.</p>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-xl border border-[#dbe5de] bg-white" tabIndex={0} role="region" aria-label="Contratos do Arato">
          <table className="w-full min-w-[34rem] text-left text-sm">
            <thead className="bg-[#eaf1eb]">
              <tr>{["Cliente", "Pacote", "Valor mensal", "Data do aceite", "Situação"].map(titulo => (
                <th scope="col" key={titulo} className="px-4 py-3 font-semibold">{titulo}</th>
              ))}</tr>
            </thead>
            <tbody className="divide-y divide-[#dbe5de]">
              {contratos.map(({ id, proposta, data_aceite, assinado_em }) => (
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
      {rascunho && !registrar && (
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
        />
      )}
    </>
  );
}
