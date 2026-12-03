import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { exigirAcessoArato } from "@/lib/arato/empresa";
import { hojeCuiaba } from "@/lib/arato/financeiro";
import { formatarDataArato, moedaArato } from "@/lib/arato/apresentacao";
import { prisma } from "@/lib/prisma";
import EditorTitulo from "./editor-titulo";

export const metadata: Metadata = { title: "Financeiro" };

const opcoes = [
  { valor: "RECEBER", nome: "Contas a receber" },
  { valor: "PAGAR", nome: "Contas a pagar" },
] as const;

const dia = (data: Date) => data.toISOString().slice(0, 10);

export default async function FinanceiroArato({ searchParams }: {
  searchParams: Promise<{ tipo?: string; novo?: string; editar?: string; pagina?: string }>;
}) {
  const empresa = await exigirAcessoArato();
  const params = await searchParams;
  const tipo = opcoes.find(item => item.valor === params.tipo)?.valor ?? "RECEBER";
  const idEdicao = z.uuid().safeParse(params.editar);
  const porPagina = 30;
  const where = { empresa_id: empresa.id, tipo };
  const hoje = hojeCuiaba();
  const [totais, total, registro] = await Promise.all([
    prisma.aratoTituloFinanceiro.groupBy({
      where: { empresa_id: empresa.id, baixado_em: null },
      by: ["tipo"],
      _sum: { valor: true },
    }),
    prisma.aratoTituloFinanceiro.count({ where }),
    idEdicao.success ? prisma.aratoTituloFinanceiro.findFirst({ where: { id: idEdicao.data, empresa_id: empresa.id } }) : null,
  ]);
  if (params.editar && !registro) notFound();

  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const pagina = Math.max(1, Math.min(paginas, Number.parseInt(params.pagina ?? "", 10) || 1));
  const titulos = await prisma.aratoTituloFinanceiro.findMany({
    where,
    orderBy: [{ vencimento: "asc" }, { id: "asc" }],
    skip: (pagina - 1) * porPagina,
    take: porPagina,
  });
  const origens = await prisma.aratoTituloFinanceiro.findMany({
    where: { empresa_id: empresa.id, id: { in: titulos.flatMap(titulo => titulo.repasse_origem_id ?? []) }, baixado_em: { not: null } },
    select: { id: true },
  });
  const repassesConfirmados = new Set(origens.map(item => item.id));
  const link = (destino: number) => `/arato/financeiro?tipo=${tipo}&pagina=${destino}`;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Financeiro</h1>
          <p className="mt-2 text-[#435b52]">Acompanhe mensalidades a receber e custos das ferramentas do Arato.</p>
        </div>
        <Link href={`${link(pagina)}&novo=1`} className="rounded-md bg-[#234d43] px-4 py-2 text-sm font-medium text-white">Novo lançamento</Link>
      </div>

      <nav aria-label="Contas do Arato" className="mt-6 grid gap-4 sm:grid-cols-2">
        {opcoes.map(item => (
          <Link key={item.valor} href={`/arato/financeiro?tipo=${item.valor}`} aria-current={item.valor === tipo ? "page" : undefined}
            className="rounded-xl border border-[#dbe5de] bg-white p-5 hover:border-[#527460] aria-[current=page]:border-[#234d43]">
            <span className="font-medium">{item.nome}</span>
            <strong className="mt-2 block text-2xl font-semibold tabular-nums">
              {moedaArato.format(Number(totais.find(grupo => grupo.tipo === item.valor)?._sum.valor ?? 0))}
            </strong>
            <span className="mt-1 block text-sm text-[#435b52]">Em aberto</span>
          </Link>
        ))}
      </nav>

      {titulos.length === 0 ? (
        <p className="mt-5 rounded-xl border border-[#dbe5de] bg-white p-6 text-[#435b52]">Nenhum lançamento cadastrado.</p>
      ) : (
        <div className="mt-5 overflow-x-auto rounded-xl border border-[#dbe5de] bg-white" role="region" aria-label="Lançamentos financeiros" tabIndex={0}>
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="bg-[#eaf1eb]">
              <tr>
                {["Descrição", "Vencimento", "Valor", "Situação", tipo === "RECEBER" ? "Recebimento" : "Pagamento"].map(nome =>
                  <th scope="col" key={nome} className="px-4 py-3 font-semibold">{nome}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dbe5de]">
              {titulos.map(titulo => (
                <tr key={titulo.id}>
                  <th scope="row" className="px-4 py-3 font-semibold">
                    <Link href={`${link(pagina)}&editar=${titulo.id}`} className="underline">{titulo.descricao}</Link>
                    <span className="block font-normal text-[#435b52]">{titulo.contraparte}</span>
                  </th>
                  <td className="whitespace-nowrap px-4 py-3">{formatarDataArato(dia(titulo.vencimento))}</td>
                  <td className="whitespace-nowrap px-4 py-3">{moedaArato.format(Number(titulo.valor))}</td>
                  <td className="px-4 py-3">{titulo.baixado_em
                    ? (titulo.tipo === "RECEBER" ? "Recebido" : "Pago")
                    : titulo.repasse_origem_id && !repassesConfirmados.has(titulo.repasse_origem_id) ? "Revisar repasse"
                    : dia(titulo.vencimento) < hoje ? "Vencido" : "Em aberto"}</td>
                  <td className="whitespace-nowrap px-4 py-3">{formatarDataArato(titulo.baixado_em ? dia(titulo.baixado_em) : null)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {paginas > 1 && (
        <nav aria-label="Páginas de lançamentos" className="mt-4 flex items-center gap-4 text-sm">
          {pagina > 1 && <Link className="underline" href={link(pagina - 1)}>Anterior</Link>}
          <span>Página {pagina} de {paginas}</span>
          {pagina < paginas && <Link className="underline" href={link(pagina + 1)}>Próxima</Link>}
        </nav>
      )}
      {registro && (
        <EditorTitulo key={registro.id} hoje={hoje} mensalidade={Boolean(registro.contrato_id)} inicial={{
          id: registro.id, versao: registro.atualizado_em.toISOString(), tipo: registro.tipo,
          descricao: registro.descricao, contraparte: registro.contraparte, valor: Number(registro.valor),
          vencimento: dia(registro.vencimento), baixado_em: registro.baixado_em ? dia(registro.baixado_em) : "",
          observacoes: registro.observacoes ?? "",
        }} />
      )}
      {!registro && params.novo === "1" && (
        <EditorTitulo hoje={hoje} inicial={{
          id: randomUUID(), versao: null, tipo, descricao: "", contraparte: "", valor: 0,
          vencimento: hoje, baixado_em: "", observacoes: "",
        }} />
      )}
    </>
  );
}
