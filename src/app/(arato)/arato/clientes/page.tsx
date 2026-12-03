import type { Metadata } from "next";
import Link from "next/link";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { consultarCatalogoArato, consultarClientesArato } from "@/lib/arato/catalogo";
import { formatarDataArato, moedaArato } from "@/lib/arato/apresentacao";

export const metadata: Metadata = { title: "Clientes" };

const situacoes: Record<string, string> = {
  trial: "Em teste",
  ativo: "Ativo",
  inativo: "Inativo",
  inadimplente: "Inadimplente",
  pro_bono: "Pro bono",
  cancelado: "Cancelado",
};

export default async function ClientesArato({ searchParams }: {
  searchParams: Promise<{ situacao?: string }>;
}) {
  await exigirAcessoArato();
  const { situacao } = await searchParams;
  const [resposta, catalogo] = await Promise.all([consultarClientesArato(), consultarCatalogoArato()]);

  if (resposta.estado !== "ok") {
    return (
      <>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Clientes</h1>
        <p className="mt-5 rounded-xl border border-[#dbe5de] bg-white p-6 text-[#435b52]">
          {resposta.estado === "sem_configuracao"
            ? "A conexão com a carteira do Arato precisa ser configurada."
            : "A carteira do Arato está indisponível. Recarregue a página para tentar novamente."}
        </p>
      </>
    );
  }

  const pacotes = new Map(catalogo.estado === "ok" ? catalogo.dados.pacotes.map(item => [item.id, item.nome]) : []);
  const adicionais = new Map(catalogo.estado === "ok" ? catalogo.dados.add_ons.map(item => [item.id, item.nome]) : []);
  const filtro = situacao && Object.hasOwn(situacoes, situacao) ? situacao : "";
  const contas = resposta.dados.contas
    .filter(conta => !filtro || conta.status === filtro)
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Clientes</h1>
      <p className="mt-2 text-[#435b52]">Acompanhe as contas do Arato, o pacote e a situação de cada uma.</p>

      <form className="mt-6 flex flex-wrap items-end gap-3" action="/arato/clientes">
        <label className="grid gap-1 text-sm font-medium">
          Situação
          <select name="situacao" defaultValue={filtro} className="min-h-10 rounded-md border border-[#cedbd1] bg-white px-3">
            <option value="">Todas</option>
            {Object.entries(situacoes).map(([valor, nome]) => <option key={valor} value={valor}>{nome}</option>)}
          </select>
        </label>
        <button type="submit" className="min-h-10 rounded-md bg-[#234d43] px-4 text-sm font-medium text-white">Filtrar</button>
      </form>

      {contas.length === 0 ? (
        <p className="mt-5 rounded-xl border border-[#dbe5de] bg-white p-6 text-[#435b52]">Nenhuma conta nesta situação.</p>
      ) : (
        <div className="mt-5 overflow-x-auto rounded-xl border border-[#dbe5de] bg-white" tabIndex={0} role="region" aria-label="Carteira de clientes do Arato">
          <table className="w-full min-w-[48rem] text-left text-sm">
            <thead className="bg-[#eaf1eb] text-[#435b52]">
              <tr>
                {["Conta", "Situação", "Pacote", "Adicionais", "Vencimento", "Mensalidade", "Implantação"].map(titulo => (
                  <th key={titulo} scope="col" className="px-4 py-3 font-semibold">{titulo}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dbe5de]">
              {contas.map(conta => (
                <tr key={conta.id}>
                  <th scope="row" className="px-4 py-3 font-semibold">{conta.nome}</th>
                  <td className="px-4 py-3">
                    {conta.status ? (Object.hasOwn(situacoes, conta.status) ? situacoes[conta.status] : conta.status) : "—"}
                    {conta.pro_bono && conta.status !== "pro_bono" && <span className="block text-[#435b52]">Pro bono</span>}
                  </td>
                  <td className="px-4 py-3">{conta.pacote ? pacotes.get(conta.pacote) ?? conta.pacote : "—"}</td>
                  <td className="px-4 py-3">{conta.add_ons.map(id => adicionais.get(id) ?? id).join(", ") || "—"}</td>
                  <td className="whitespace-nowrap px-4 py-3">{formatarDataArato(conta.data_vencimento)}</td>
                  <td className="whitespace-nowrap px-4 py-3">{conta.valor_mensalidade == null ? "—" : moedaArato.format(conta.valor_mensalidade)}</td>
                  <td className="px-4 py-3">
                    <Link href={`/arato/implantacao?conta=${conta.id}`} className="underline">Abrir</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
