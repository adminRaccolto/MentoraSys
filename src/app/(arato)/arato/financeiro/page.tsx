import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { exigirAcessoArato } from "@/lib/arato/empresa";
import { hojeCuiaba, rotuloFormaArato, type TituloArato } from "@/lib/arato/financeiro";
import { formatarDataArato, moedaArato } from "@/lib/arato/apresentacao";
import type { Prisma } from "@/lib/generated/prisma";
import { prisma } from "@/lib/prisma";
import BaixarTitulo from "./baixar-titulo";
import EditorTitulo from "./editor-titulo";

export const metadata: Metadata = { title: "Financeiro" };

const opcoes = [
  { valor: "RECEBER", nome: "Contas a receber" },
  { valor: "PAGAR", nome: "Contas a pagar" },
] as const;

const situacoes = [
  { id: "vencidos", nome: "Vencidos" },
  { id: "a-vencer", nome: "A vencer" },
  { id: "liquidados", nome: "Liquidados" },
  { id: "revisao", nome: "Em revisão" },
] as const;
const campo = "min-h-10 rounded-md border border-[#cedbd1] bg-white px-3";

const dia = (data: Date) => data.toISOString().slice(0, 10);

export default async function FinanceiroArato({ searchParams }: {
  searchParams: Promise<{ tipo?: string; novo?: string; editar?: string; baixa?: string; estorno?: string; conta?: string; pagina?: string; situacao?: string; busca?: string; de?: string; ate?: string; data?: string }>;
}) {
  const empresa = await exigirAcessoArato();
  const params = await searchParams;
  const tipo = opcoes.find(item => item.valor === params.tipo)?.valor ?? "RECEBER";
  const idEdicao = z.uuid().safeParse(params.editar ?? params.baixa ?? params.estorno);
  const contaFiltro = z.uuid().safeParse(params.conta).data;
  const porPagina = 30;
  const hoje = hojeCuiaba();
  const dataHoje = new Date(`${hoje}T00:00:00Z`);
  const situacao = situacoes.find(item => item.id === params.situacao)?.id ?? "";
  const busca = typeof params.busca === "string" ? params.busca.trim().slice(0, 100) : "";
  const dataValida = (valor: unknown) => z.iso.date().safeParse(valor).data;
  const dataFiltro = params.data === "liquidacao" ? "liquidacao" : "vencimento";
  const de = dataValida(params.de);
  const ate = dataValida(params.ate);
  const intervaloInvalido = Boolean(de && ate && de > ate);
  const revisao: Prisma.AratoTituloFinanceiroWhereInput = { stripe_status: "revisar_pagamento" };
  const normal: Prisma.AratoTituloFinanceiroWhereInput = { OR: [{ stripe_status: null }, { stripe_status: { notIn: ["revisar_pagamento", "cancelada"] } }] };
  const grupo: Record<(typeof situacoes)[number]["id"], Prisma.AratoTituloFinanceiroWhereInput> = {
    vencidos: { AND: [normal, { baixado_em: null, vencimento: { lt: dataHoje } }] },
    "a-vencer": { AND: [normal, { baixado_em: null, vencimento: { gte: dataHoje } }] },
    liquidados: { AND: [normal, { baixado_em: { not: null } }] },
    revisao,
  };
  const intervalo = de || ate ? {
    gte: de ? new Date(`${de}T00:00:00Z`) : undefined,
    lte: ate ? new Date(`${ate}T00:00:00Z`) : undefined,
  } : undefined;
  const escopo: Prisma.AratoTituloFinanceiroWhereInput = {
    empresa_id: empresa.id, tipo, fatura_cartao_id: null, conta_financeira_id: contaFiltro,
    vencimento: dataFiltro === "vencimento" ? intervalo : undefined,
    baixado_em: dataFiltro === "liquidacao" ? { ...intervalo, not: null } : undefined,
    OR: busca ? [
      { descricao: { contains: busca, mode: "insensitive" } },
      { contraparte: { contains: busca, mode: "insensitive" } },
    ] : undefined,
  };
  const where: Prisma.AratoTituloFinanceiroWhereInput = { AND: [escopo, situacao ? grupo[situacao] : {}] };
  const [totais, resumo, total, registro, contas, fornecedores, cartoes] = await Promise.all([
    prisma.aratoTituloFinanceiro.groupBy({
      where: { empresa_id: empresa.id, fatura_cartao_id: null, AND: [normal, { baixado_em: null }] },
      by: ["tipo"], _sum: { valor: true },
    }),
    Promise.all(situacoes.map(item => prisma.aratoTituloFinanceiro.aggregate({
      where: { AND: [escopo, grupo[item.id]] }, _sum: { valor: true }, _count: { _all: true },
    }))),
    prisma.aratoTituloFinanceiro.count({ where }),
    idEdicao.success ? prisma.aratoTituloFinanceiro.findFirst({
      where: { id: idEdicao.data, empresa_id: empresa.id, fatura_cartao_id: null },
      include: { fatura_originada: { select: { id: true } } },
    }) : null,
    prisma.aratoContaFinanceira.findMany({ where: { empresa_id: empresa.id }, select: { id: true, nome: true, ativo: true }, orderBy: { nome: "asc" } }),
    idEdicao.success || params.novo === "1" ? prisma.aratoFornecedor.findMany({ where: { empresa_id: empresa.id }, select: { id: true, nome: true, ativo: true }, orderBy: { nome: "asc" } }) : [],
    params.novo === "1" ? prisma.aratoCartao.findMany({ where: { empresa_id: empresa.id, ativo: true }, select: { id: true, nome: true, ativo: true }, orderBy: { nome: "asc" } }) : [],
  ]);
  if ((params.editar || params.baixa || params.estorno) && !registro) notFound();

  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const pagina = Math.max(1, Math.min(paginas, Number.parseInt(params.pagina ?? "", 10) || 1));
  const titulos = await prisma.aratoTituloFinanceiro.findMany({
    where,
    orderBy: [{ vencimento: "asc" }, { id: "asc" }],
    skip: (pagina - 1) * porPagina,
    take: porPagina,
  });
  const contasPorId = new Map(contas.map(conta => [conta.id, conta.nome]));
  const origens = await prisma.aratoTituloFinanceiro.findMany({
    where: { empresa_id: empresa.id, id: { in: titulos.flatMap(titulo => titulo.repasse_origem_id ?? []) }, baixado_em: { not: null }, AND: [normal] },
    select: { id: true },
  });
  const repassesConfirmados = new Set(origens.map(item => item.id));
  function link(destino: number, status = situacao, tipoDestino = tipo) {
    const filtro = new URLSearchParams({ tipo: tipoDestino, pagina: String(destino) });
    if (status) filtro.set("situacao", status);
    if (busca) filtro.set("busca", busca);
    if (contaFiltro) filtro.set("conta", contaFiltro);
    if (dataFiltro === "liquidacao") filtro.set("data", dataFiltro);
    if (de) filtro.set("de", de);
    if (ate) filtro.set("ate", ate);
    return `/arato/financeiro?${filtro}`;
  }

  function baixaManual(titulo: (typeof titulos)[number]) {
    return !titulo.fatura_cartao_id && !titulo.stripe_solicitado_em && !titulo.stripe_fatura_id && !titulo.asaas_solicitado_em && !titulo.asaas_pagamento_id;
  }
  function baixaDisponivel(titulo: (typeof titulos)[number]) {
    return !titulo.baixado_em && baixaManual(titulo);
  }
  function formaDoTitulo(titulo: (typeof titulos)[number]) {
    const forma = titulo.forma_baixa ?? titulo.forma_pagamento;
    return forma ? rotuloFormaArato[forma] ?? forma : titulo.stripe_fatura_id ? "Stripe" : titulo.asaas_pagamento_id ? "Cobrança legada" : "—";
  }
  const edicaoProtegida = Boolean(registro && (registro.baixado_em || registro.contrato_id || registro.repasse_origem_id
    || registro.fatura_originada || registro.stripe_solicitado_em || registro.asaas_solicitado_em || registro.asaas_pagamento_id));

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Financeiro</h1>
          <p className="mt-2 text-[#435b52]">Acompanhe mensalidades a receber e custos das ferramentas do Arato.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/arato/financeiro/cadastros?aba=fornecedores" className="rounded-md border bg-white px-3 py-2 text-sm">Fornecedores</Link>
          <Link href="/arato/financeiro/cadastros?aba=contas" className="rounded-md border bg-white px-3 py-2 text-sm">Contas financeiras</Link>
          <Link href="/arato/financeiro/cadastros?aba=cartoes" className="rounded-md border bg-white px-3 py-2 text-sm">Cartões e faturas</Link>
          <Link href={`${link(pagina)}&novo=1`} className="rounded-md bg-[#234d43] px-4 py-2 text-sm font-medium text-white">Novo lançamento</Link>
        </div>
      </div>

      <nav aria-label="Contas do Arato" className="mt-6 grid gap-4 sm:grid-cols-2">
        {opcoes.map(item => (
          <Link key={item.valor} href={link(1, situacao, item.valor)} aria-current={item.valor === tipo ? "page" : undefined}
            className="rounded-xl border border-[#dbe5de] bg-white p-5 hover:border-[#527460] aria-[current=page]:border-[#234d43]">
            <span className="font-medium">{item.nome}</span>
            <strong className="mt-2 block text-2xl font-semibold tabular-nums">
              {moedaArato.format(Number(totais.find(grupo => grupo.tipo === item.valor)?._sum.valor ?? 0))}
            </strong>
            <span className="mt-1 block text-sm text-[#435b52]">Em aberto</span>
          </Link>
        ))}
      </nav>

      <form action="/arato/financeiro" className="mt-5 flex flex-wrap items-end gap-3 rounded-xl border border-[#dbe5de] bg-white p-4">
        <input type="hidden" name="tipo" value={tipo} />
        <label className="grid gap-1 text-sm">Buscar título
          <input name="busca" defaultValue={busca} maxLength={100} placeholder="Descrição ou contraparte" className={campo} />
        </label>
        <label className="grid gap-1 text-sm">Conta financeira
          <select name="conta" defaultValue={contaFiltro ?? ""} className={campo}>
            <option value="">Todas</option>
            {contas.map(conta => <option key={conta.id} value={conta.id}>{conta.nome}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm">Situação
          <select name="situacao" defaultValue={situacao} className={campo}>
            <option value="">Todas</option>
            {situacoes.map(item => <option key={item.id} value={item.id}>{item.nome}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm">Filtrar data por
          <select name="data" defaultValue={dataFiltro} className={campo}>
            <option value="vencimento">Vencimento</option>
            <option value="liquidacao">{tipo === "RECEBER" ? "Recebimento" : "Pagamento"}</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm">De
          <input name="de" type="date" defaultValue={de} className={campo} />
        </label>
        <label className="grid gap-1 text-sm">Até
          <input name="ate" type="date" defaultValue={ate} className={campo} />
        </label>
        <button type="submit" className="min-h-10 rounded-md bg-[#234d43] px-4 text-sm text-white">Filtrar</button>
        {(busca || situacao || contaFiltro || de || ate || dataFiltro === "liquidacao") && <Link href={`/arato/financeiro?tipo=${tipo}`} className="px-2 py-2 text-sm underline">Limpar</Link>}
      </form>
      {intervaloInvalido && <p role="alert" className="mt-3 text-sm text-red-700">A data inicial deve ser anterior ou igual à data final.</p>}
      <nav aria-label="Resumo dos títulos" className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {situacoes.map((item, i) => (
          <Link key={item.id} href={link(1, situacao === item.id ? "" : item.id)} aria-current={situacao === item.id ? "page" : undefined}
            className="rounded-lg border border-[#dbe5de] bg-white p-3 text-sm hover:border-[#527460] aria-[current=page]:border-[#234d43]">
            <span>{item.nome} · {resumo[i]._count._all}</span>
            <strong className="mt-1 block text-lg tabular-nums">{moedaArato.format(Number(resumo[i]._sum.valor ?? 0))}</strong>
          </Link>
        ))}
      </nav>

      {titulos.length === 0 ? (
        <p className="mt-5 rounded-xl border border-[#dbe5de] bg-white p-6 text-[#435b52]">Nenhum lançamento para os filtros selecionados.</p>
      ) : (
        <div className="mt-5 overflow-x-auto rounded-xl border border-[#dbe5de] bg-white" role="region" aria-label="Lançamentos financeiros" tabIndex={0}>
          <table className="w-full min-w-[69rem] text-left text-sm">
            <thead className="bg-[#eaf1eb]">
              <tr>
                {["Descrição", "Vencimento", "Valor", "Conta", "Forma de pagamento", "Situação", "Data da baixa", "Ações"].map(nome =>
                  <th scope="col" key={nome} className="px-4 py-3 font-semibold">{nome}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dbe5de]">
              {titulos.map(titulo => (
                <tr key={titulo.id}>
                  <th scope="row" className="px-4 py-3 font-semibold">
                    <Link href={`${link(pagina)}&editar=${titulo.id}`} className="underline">{titulo.descricao}</Link>
                    <span className="block font-normal text-[#435b52]">{titulo.contraparte}</span>
                    {titulo.parcela_numero && <span className="block text-xs font-normal text-[#435b52]">Parcela {titulo.parcela_numero}/{titulo.parcelas_total}</span>}
                  </th>
                  <td className="whitespace-nowrap px-4 py-3">{formatarDataArato(dia(titulo.vencimento))}</td>
                  <td className="whitespace-nowrap px-4 py-3">{moedaArato.format(Number(titulo.valor))}</td>
                  <td className="px-4 py-3">{titulo.conta_financeira_id ? contasPorId.get(titulo.conta_financeira_id) ?? "—" : "—"}</td>
                  <td className="px-4 py-3">{formaDoTitulo(titulo)}</td>
                  <td className="px-4 py-3">{titulo.stripe_status === "revisar_pagamento" ? "Revisar pagamento"
                    : titulo.stripe_status === "cancelada" ? "Cobrança cancelada"
                    : titulo.repasse_origem_id && !repassesConfirmados.has(titulo.repasse_origem_id) ? "Revisar repasse"
                    : titulo.baixado_em
                    ? (titulo.tipo === "RECEBER" ? "Recebido" : "Pago")
                    : dia(titulo.vencimento) < hoje ? "Vencido" : "Em aberto"}</td>
                  <td className="whitespace-nowrap px-4 py-3">{formatarDataArato(titulo.baixado_em ? dia(titulo.baixado_em) : null)}</td>
                  <td className="px-4 py-3">{baixaDisponivel(titulo) &&
                    <Link href={`${link(pagina)}&baixa=${titulo.id}`} className="font-medium underline">{titulo.tipo === "PAGAR" ? "Pagar" : "Receber"}</Link>}
                    {titulo.baixado_em && baixaManual(titulo) &&
                      <Link href={`${link(pagina)}&estorno=${titulo.id}`} className="text-sm underline">Estornar baixa</Link>}
                  </td>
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
      {registro && params.baixa && baixaDisponivel(registro) && (
        <BaixarTitulo id={registro.id} versao={registro.atualizado_em.toISOString()} descricao={registro.descricao}
          valor={Number(registro.valor)} tipo={registro.tipo} hoje={hoje} conta={registro.conta_financeira_id}
          forma={registro.forma_pagamento} contas={contas.filter(conta => conta.ativo)} voltar={link(pagina)} />
      )}
      {registro && params.baixa && !baixaDisponivel(registro) && (
        <p role="status" className="mt-4 text-sm">O título já foi baixado ou é controlado por uma integração.</p>
      )}
      {registro && params.estorno && registro.baixado_em && baixaManual(registro) && (
        <BaixarTitulo id={registro.id} versao={registro.atualizado_em.toISOString()} descricao={registro.descricao}
          valor={Number(registro.valor)} tipo={registro.tipo} hoje={hoje} conta={registro.conta_financeira_id}
          forma={registro.forma_baixa} contas={[]} voltar={link(pagina)} estorno />
      )}
      {registro && params.estorno && (!registro.baixado_em || !baixaManual(registro)) && (
        <p role="status" className="mt-4 text-sm">Esta baixa já mudou ou é controlada por uma integração.</p>
      )}
      {registro && !params.baixa && !params.estorno && (
        <EditorTitulo key={registro.id} voltar={link(pagina)} protegido={edicaoProtegida}
          vencimentoEditavel={Boolean(registro.contrato_id && baixaDisponivel(registro))}
          fornecedores={fornecedores} contas={contas} cartoes={cartoes} inicial={{
            id: registro.id, versao: registro.atualizado_em.toISOString(), tipo: registro.tipo,
            descricao: registro.descricao, contraparte: registro.contraparte, valor: Number(registro.valor),
            vencimento: dia(registro.vencimento), observacoes: registro.observacoes ?? "",
            fornecedor_id: registro.fornecedor_id ?? "", conta_financeira_id: registro.conta_financeira_id ?? "",
            forma_pagamento: (registro.forma_pagamento ?? "") as TituloArato["forma_pagamento"], parcelas: 1, cartao_id: "",
          }} />
      )}
      {!registro && params.novo === "1" && (
        <EditorTitulo voltar={link(pagina)} fornecedores={fornecedores} contas={contas} cartoes={cartoes} inicial={{
          id: randomUUID(), versao: null, tipo, descricao: "", contraparte: "", valor: 0,
          vencimento: hoje, observacoes: "", fornecedor_id: "", conta_financeira_id: "", forma_pagamento: "", parcelas: 1, cartao_id: "",
        }} />
      )}
    </>
  );
}
