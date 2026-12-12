import Link from "next/link";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { hojeCuiaba } from "@/lib/arato/financeiro";
import { prisma } from "@/lib/prisma";
import CadastrosFinanceiros from "./cadastros";
import FaturasCartao from "./faturas";

const abas = [
  { id: "fornecedores", nome: "Fornecedores" }, { id: "contas", nome: "Contas financeiras" },
  { id: "cartoes", nome: "Cartões e faturas" },
] as const;

export default async function CadastrosFinanceirosPage({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const empresa = await exigirAcessoArato();
  const params = await searchParams;
  const atual = abas.find(item => item.id === params.aba)?.id ?? "fornecedores";
  const where = { empresa_id: empresa.id };
  const [fornecedores, contas, cartoes, faturas, movimentos] = await Promise.all([
    atual === "fornecedores" ? prisma.aratoFornecedor.findMany({ where, orderBy: { nome: "asc" } }) : [],
    prisma.aratoContaFinanceira.findMany({ where, orderBy: { nome: "asc" } }),
    atual === "cartoes" ? prisma.aratoCartao.findMany({ where, orderBy: { nome: "asc" } }) : [],
    atual === "cartoes" ? prisma.aratoFaturaCartao.findMany({
      where: { cartao: where }, orderBy: [{ competencia: "desc" }, { id: "desc" }],
      include: { cartao: { select: { nome: true } }, titulo: { select: { baixado_em: true } },
        compras: { orderBy: { id: "asc" }, select: { id: true, descricao: true, contraparte: true, valor: true, data_compra: true, parcela_numero: true, parcelas_total: true } } },
    }) : [],
    atual === "contas" ? prisma.aratoTituloFinanceiro.groupBy({
      by: ["conta_financeira_id", "tipo"], where: { ...where, conta_financeira_id: { not: null },
        baixado_em: { not: null }, fatura_cartao_id: null,
      }, _sum: { valor: true },
    }) : [],
  ]);

  const saldos = new Map<string, number>();
  for (const movimento of movimentos) {
    if (!movimento.conta_financeira_id) continue;
    const valor = Number(movimento._sum.valor ?? 0);
    saldos.set(movimento.conta_financeira_id, (saldos.get(movimento.conta_financeira_id) ?? 0) + (movimento.tipo === "PAGAR" ? -valor : valor));
  }
  const contasUi = contas.map(({ saldo_inicial, ...conta }) => ({
    ...conta, saldo_inicial: Number(saldo_inicial), saldo_registrado: Number(saldo_inicial) + (saldos.get(conta.id) ?? 0),
  }));

  return (
    <>
      <Link href="/arato/financeiro" className="text-sm underline">Voltar ao Financeiro</Link>
      <h1 className="mt-3 text-3xl font-semibold">Cadastros financeiros</h1>
      <nav className="my-5 flex flex-wrap gap-2" aria-label="Cadastros financeiros">
        {abas.map(item => <Link key={item.id} href={`?aba=${item.id}`} aria-current={item.id === atual ? "page" : undefined}
          className="rounded-lg border px-3 py-2 text-sm aria-[current=page]:bg-[#eaf1eb]">{item.nome}</Link>)}
      </nav>
      <CadastrosFinanceiros key={atual} cadastro={atual} registros={atual === "fornecedores" ? fornecedores : atual === "contas" ? contasUi : cartoes} contas={contasUi} />
      {atual === "cartoes" && <FaturasCartao hoje={hojeCuiaba()} faturas={faturas.map(fatura => ({
        id: fatura.id, cartao: fatura.cartao.nome, competencia: fatura.competencia,
        fecha: fatura.fechamento.toISOString().slice(0, 10), vence: fatura.vencimento.toISOString().slice(0, 10),
        titulo: fatura.titulo_id, paga: Boolean(fatura.titulo?.baixado_em),
        compras: fatura.compras.map(compra => ({ ...compra, valor: Number(compra.valor), data_compra: compra.data_compra?.toISOString().slice(0, 10) ?? null })),
      }))} />}
    </>
  );
}
