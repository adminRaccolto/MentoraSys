import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { exigirAcessoArato } from "@/lib/arato/empresa";
import { consultarCatalogoArato } from "@/lib/arato/catalogo";
import { adicionaisPropostaArato } from "@/lib/arato/propostas";
import { moedaArato } from "@/lib/arato/apresentacao";
import { prisma } from "@/lib/prisma";
import { hojeCuiaba } from "@/lib/arato/financeiro";
import EditorProposta from "./editor-proposta";
import RegistrarAceite from "./registrar-aceite";
import PublicarProposta from "./publicar-proposta";
import { linkPublicoArato } from "@/lib/arato/publicacao";

export const metadata: Metadata = { title: "Propostas" };

export default async function PropostasArato({ searchParams }: {
  searchParams: Promise<{ nova?: string; rascunho?: string; aceite?: string; publicar?: string }>;
}) {
  const empresa = await exigirAcessoArato();
  const params = await searchParams;
  const idRascunho = z.uuid().safeParse(params.publicar ?? params.aceite ?? params.rascunho);
  const idOportunidade = z.string().regex(/^[a-f0-9]{64}$/).safeParse(params.nova);
  const [propostas, rascunho, oportunidade] = await Promise.all([
    prisma.aratoProposta.findMany({
      where: { empresa_id: empresa.id },
      orderBy: { atualizado_em: "desc" },
      include: { oportunidade: { select: { nome: true, fazenda: true, email: true } }, contrato: { select: { id: true } } },
    }),
    idRascunho.success ? prisma.aratoProposta.findFirst({
      where: { id: idRascunho.data, empresa_id: empresa.id },
      include: { oportunidade: { select: { nome: true, fazenda: true, email: true } }, contrato: { select: { id: true } } },
    }) : null,
    idOportunidade.success ? prisma.aratoOportunidade.findFirst({
      where: { id: idOportunidade.data, empresa_id: empresa.id },
      select: { id: true, nome: true, fazenda: true, email: true },
    }) : null,
  ]);

  if (((params.rascunho || params.aceite || params.publicar) && !rascunho) || (params.nova && !oportunidade)) notFound();
  if (rascunho?.contrato) redirect(`/arato/contratos?rascunho=${rascunho.contrato.id}`);
  if (rascunho?.aceite_registrado_em) notFound();
  if (params.rascunho && !params.publicar && !params.aceite && rascunho?.publicada_em) redirect(`/arato/propostas?publicar=${rascunho.id}`);

  const publicar = Boolean(params.publicar && rascunho);
  const mostrarAceite = Boolean(!publicar && params.aceite && rascunho);
  const resposta = !publicar && !mostrarAceite && (rascunho || oportunidade) ? await consultarCatalogoArato() : null;
  const catalogo = resposta?.estado === "ok" ? resposta.dados : null;
  const primeiroPacote = catalogo?.pacotes[0];
  const extrasAnteriores = adicionaisPropostaArato.safeParse(rascunho?.adicionais);

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Propostas</h1>
          <p className="mt-2 text-[#435b52]">Prepare propostas a partir do CRM e registre os aceites recebidos.</p>
        </div>
        <Link href="/arato/crm" className="rounded-md bg-[#234d43] px-4 py-2 text-sm font-medium text-white">Selecionar oportunidade</Link>
      </div>
      {propostas.length === 0 ? (
        <p className="mt-6 rounded-xl border border-[#dbe5de] bg-white p-6 text-[#435b52]">Nenhuma proposta cadastrada.</p>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-xl border border-[#dbe5de] bg-white" tabIndex={0} role="region" aria-label="Propostas do Arato">
          <table className="w-full min-w-[32rem] text-left text-sm">
            <thead className="bg-[#eaf1eb]">
              <tr>
                {["Oportunidade", "Pacote", "Total mensal", "Situação", "Proposta"].map(titulo => (
                  <th scope="col" key={titulo} className="px-4 py-3 font-semibold">{titulo}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dbe5de]">
              {propostas.map(proposta => (
                <tr key={proposta.id}>
                  <th scope="row" className="px-4 py-3 font-semibold">
                    {proposta.oportunidade.nome}
                    {proposta.oportunidade.fazenda && <span className="block font-normal text-[#435b52]">{proposta.oportunidade.fazenda}</span>}
                  </th>
                  <td className="px-4 py-3">{proposta.pacote_nome}</td>
                  <td className="whitespace-nowrap px-4 py-3">{moedaArato.format(Number(proposta.total_mensal))}</td>
                  <td className="whitespace-nowrap px-4 py-3">{proposta.aceite_registrado_em ? "Aceita" : proposta.publicada_em ? "Publicada" : "Rascunho"}</td>
                  <td className="px-4 py-3">
                    {proposta.contrato ? (
                      <Link href={`/arato/contratos?rascunho=${proposta.contrato.id}`} className="underline">Ver contrato</Link>
                    ) : !proposta.aceite_registrado_em && (
                      <div className="flex flex-wrap gap-x-3 gap-y-1">
                        {!proposta.publicada_em && <Link href={`/arato/propostas?rascunho=${proposta.id}`} className="underline">Abrir rascunho</Link>}
                        <Link href={`/arato/propostas?publicar=${proposta.id}`} className="underline">{proposta.publicada_em ? "Gerenciar link" : "Publicar"}</Link>
                        <Link href={`/arato/propostas?aceite=${proposta.id}`} className="underline">Registrar aceite</Link>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rascunho && publicar && (
        <PublicarProposta id={rascunho.id} versao={rascunho.atualizado_em.toISOString()} publicada={Boolean(rascunho.publicada_em)}
          destinatario={rascunho.oportunidade.fazenda || rascunho.oportunidade.nome}
          emailInicial={rascunho.publicada_em ? rascunho.email_publicacao ?? "" : rascunho.oportunidade.email ?? ""}
          linkSalvo={rascunho.publicacao_nonce && rascunho.publica_ate && rascunho.publica_ate > new Date()
            ? linkPublicoArato(rascunho.id, rascunho.publicacao_nonce)
            : null}
        />
      )}
      {rascunho && mostrarAceite && (
        <RegistrarAceite key={rascunho.id} cliente={rascunho.oportunidade.fazenda || rascunho.oportunidade.nome}
          resumo={`${rascunho.pacote_nome} · ${moedaArato.format(Number(rascunho.total_mensal))} / mês`}
          hoje={hojeCuiaba()}
          inicial={{
            proposta_id: rascunho.id, versao: rascunho.atualizado_em.toISOString(),
            data_aceite: hojeCuiaba(), referencia_aceite: "",
          }}
        />
      )}
      {rascunho && !mostrarAceite && !publicar && (
        <EditorProposta key={rascunho.id} lead={rascunho.oportunidade.fazenda ?? rascunho.oportunidade.nome} catalogo={catalogo}
          editando pacoteSalvo={rascunho.pacote_nome}
          nomesAdicionais={extrasAnteriores.success ? Object.fromEntries(extrasAnteriores.data.map(item => [item.id, item.nome])) : undefined}
          inicial={{
            id: rascunho.id, oportunidade_id: rascunho.oportunidade_id, pacote_id: rascunho.pacote_id,
            versao: rascunho.atualizado_em.toISOString(),
            mensalidade: Number(rascunho.mensalidade), adicionais: extrasAnteriores.success ? extrasAnteriores.data : [],
            observacoes: rascunho.observacoes ?? "",
          }}
        />
      )}
      {!rascunho && oportunidade && (
        <EditorProposta key={oportunidade.id} lead={oportunidade.fazenda ?? oportunidade.nome} catalogo={catalogo} editando={false}
          inicial={{
            id: randomUUID(), oportunidade_id: oportunidade.id, pacote_id: primeiroPacote?.id ?? "", versao: null,
            mensalidade: primeiroPacote?.preco_mensal ?? 0, adicionais: [], observacoes: "",
          }}
        />
      )}
    </>
  );
}
