import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { consultarClientesArato } from "@/lib/arato/catalogo";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { etapasImplantacaoArato } from "@/lib/arato/implantacao";
import { formatarDataArato } from "@/lib/arato/apresentacao";
import { prisma } from "@/lib/prisma";
import EditorImplantacao from "./editor-implantacao";

export const metadata: Metadata = { title: "Implantação" };

function etapasValidas(dados: unknown) {
  const resultado = etapasImplantacaoArato.safeParse(dados);
  return resultado.success ? resultado.data : [];
}

export default async function ImplantacaoArato({ searchParams }: {
  searchParams: Promise<{ conta?: string; editar?: string }>;
}) {
  const empresa = await exigirAcessoArato();
  const { conta, editar } = await searchParams;
  const idConta = z.uuid().safeParse(conta);
  const idEdicao = z.uuid().safeParse(editar);
  if ((conta && !idConta.success) || (editar && !idEdicao.success)) notFound();

  const [implantacoes, registro] = await Promise.all([
    prisma.aratoImplantacao.findMany({
      where: { empresa_id: empresa.id },
      orderBy: { atualizado_em: "desc" },
    }),
    idEdicao.success ? prisma.aratoImplantacao.findFirst({
      where: { id: idEdicao.data, empresa_id: empresa.id },
    }) : null,
  ]);
  if (editar && !registro) notFound();

  const existente = idConta.success ? implantacoes.find(item => item.conta_arato_id === idConta.data) : null;
  if (existente && !registro) redirect(`/arato/implantacao?editar=${existente.id}`);

  const carteira = idConta.success && !registro ? await consultarClientesArato() : null;
  const novaConta = carteira?.estado === "ok" ? carteira.dados.contas.find(item => item.id === idConta.data) : null;
  if (carteira?.estado === "ok" && !novaConta) notFound();

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Implantação</h1>
          <p className="mt-2 text-[#435b52]">Acompanhe as etapas, os responsáveis e os prazos de cada cliente.</p>
        </div>
        <Link href="/arato/clientes" className="rounded-md bg-[#234d43] px-4 py-2 text-sm font-medium text-white">Selecionar cliente</Link>
      </div>

      {carteira && carteira.estado !== "ok" && (
        <p role="status" className="mt-5 rounded-xl border border-[#dbe5de] bg-white p-6 text-[#435b52]">
          A carteira de clientes está indisponível. Recarregue a página para iniciar a implantação.
        </p>
      )}

      {implantacoes.length === 0 ? (
        <p className="mt-6 rounded-xl border border-[#dbe5de] bg-white p-6 text-[#435b52]">Nenhuma implantação cadastrada.</p>
      ) : (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {implantacoes.map(implantacao => {
            const etapas = etapasValidas(implantacao.etapas);
            const concluidas = etapas.filter(etapa => etapa.concluida).length;
            const proximoPrazo = etapas.filter(etapa => !etapa.concluida && etapa.prazo).map(etapa => etapa.prazo).sort()[0];
            return (
              <li key={implantacao.id} className="rounded-xl border border-[#dbe5de] bg-white p-5">
                <h2 className="text-lg font-semibold">
                  <Link href={`/arato/implantacao?editar=${implantacao.id}`} className="hover:underline">{implantacao.conta_nome}</Link>
                </h2>
                <p className="mt-2 text-sm text-[#435b52]">
                  {etapas.length ? `${concluidas} de ${etapas.length} etapas concluídas` : "Sem etapas cadastradas"}
                </p>
                {proximoPrazo && <p className="mt-1 text-sm text-[#435b52]">Próximo prazo: {formatarDataArato(proximoPrazo)}</p>}
              </li>
            );
          })}
        </ul>
      )}

      {registro && (
        <EditorImplantacao key={registro.id} conta={registro.conta_nome} inicial={{
          id: registro.id,
          conta_arato_id: registro.conta_arato_id,
          versao: registro.atualizado_em.toISOString(),
          etapas: etapasValidas(registro.etapas),
          observacoes: registro.observacoes ?? "",
        }} />
      )}
      {novaConta && (
        <EditorImplantacao key={novaConta.id} conta={novaConta.nome} inicial={{
          id: randomUUID(), conta_arato_id: novaConta.id, versao: null, observacoes: "",
          etapas: [
            "Confirmar acesso da equipe",
            "Configurar fazenda e cadastros",
            "Conferir estoque e saldos iniciais",
            "Revisar configuração fiscal, se aplicável",
            "Treinar a equipe na rotina prioritária",
            "Acompanhar a primeira operação",
          ].map(nome => ({ id: randomUUID(), nome, responsavel: "", prazo: "", concluida: false })),
        }} />
      )}
    </>
  );
}
