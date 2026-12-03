import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { exigirAcessoArato } from "@/lib/arato/empresa";

export const metadata: Metadata = { title: "CRM" };

const filtros = [
  { valor: "", nome: "Todas" },
  { valor: "teste", nome: "Quer testar" },
  { valor: "demonstracao", nome: "Quer agendar uma demonstração" },
];

const dataLocal = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Cuiaba" });

export default async function CrmArato({ searchParams }: {
  searchParams: Promise<{ interesse?: string; pagina?: string }>;
}) {
  const empresa = await exigirAcessoArato();
  const params = await searchParams;
  const filtro = filtros.find(item => item.valor === params.interesse)?.valor ?? "";
  const interesse = filtro === "teste" ? "TESTE" : filtro === "demonstracao" ? "DEMONSTRACAO" : undefined;
  const porPagina = 30;
  const where = { empresa_id: empresa.id, interesse } as const;
  const total = await prisma.aratoOportunidade.count({ where });
  const totalPaginas = Math.max(1, Math.ceil(total / porPagina));
  const pagina = Math.max(1, Math.min(totalPaginas, Number.parseInt(params.pagina ?? "", 10) || 1));

  const oportunidades = await prisma.aratoOportunidade.findMany({
    where,
    orderBy: [{ criado_em: "desc" }, { id: "desc" }],
    skip: (pagina - 1) * porPagina,
    take: porPagina,
  });

  const linkPagina = (destino: number) => `/arato/crm?interesse=${filtro}&pagina=${destino}`;

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">CRM do Arato</h1>
      <p className="mt-2 text-[#435b52]">Oportunidades recebidas pelos canais do Arato.</p>

      <nav aria-label="Filtrar oportunidades" className="mt-7 flex flex-wrap gap-2">
        {filtros.map(item => (
          <Link key={item.valor} href={item.valor ? `/arato/crm?interesse=${item.valor}` : "/arato/crm"}
            aria-current={item.valor === filtro ? "page" : undefined}
            className="rounded-lg border border-[#cedbd1] bg-white px-3 py-2 text-sm font-medium hover:border-[#527460] aria-[current=page]:border-[#234d43] aria-[current=page]:bg-[#234d43] aria-[current=page]:text-white">
            {item.nome}
          </Link>
        ))}
      </nav>

      {oportunidades.length === 0 ? (
        <p className="mt-5 rounded-xl border border-[#dbe5de] bg-white p-6 text-[#435b52]">Nenhuma oportunidade nesta etapa.</p>
      ) : (
        <div className="mt-5 overflow-x-auto rounded-xl border border-[#dbe5de] bg-white" tabIndex={0} role="region" aria-label="Oportunidades do Arato">
          <table className="w-full min-w-[42rem] text-left text-sm">
            <thead className="bg-[#eaf1eb] text-[#435b52]">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">Lead</th>
                <th scope="col" className="px-4 py-3 font-semibold">Contato</th>
                <th scope="col" className="px-4 py-3 font-semibold">Interesse</th>
                <th scope="col" className="px-4 py-3 font-semibold">Entrada</th>
                <th scope="col" className="px-4 py-3 font-semibold">Proposta</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dbe5de]">
              {oportunidades.map(item => (
                <tr key={item.id}>
                  <th scope="row" className="px-4 py-3 font-semibold">
                    {item.nome}
                    {item.fazenda && <span className="block font-normal text-[#435b52]">{item.fazenda}</span>}
                  </th>
                  <td className="px-4 py-3">
                    {item.email && <a href={`mailto:${item.email}`} className="block hover:underline">{item.email}</a>}
                    {item.telefone && <a href={`tel:${item.telefone}`} className="block hover:underline">{item.telefone}</a>}
                    {!item.email && !item.telefone && "—"}
                  </td>
                  <td className="px-4 py-3">{item.interesse === "TESTE" ? filtros[1].nome : filtros[2].nome}</td>
                  <td className="whitespace-nowrap px-4 py-3">{dataLocal.format(item.criado_em)}</td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <Link href={`/arato/propostas?nova=${item.id}`} className="underline">Criar rascunho</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {totalPaginas > 1 && (
        <nav aria-label="Páginas de oportunidades" className="mt-4 flex items-center gap-4 text-sm">
          {pagina > 1 && <Link className="underline" href={linkPagina(pagina - 1)}>Anterior</Link>}
          <span>Página {pagina} de {totalPaginas}</span>
          {pagina < totalPaginas && <Link className="underline" href={linkPagina(pagina + 1)}>Próxima</Link>}
        </nav>
      )}
    </>
  );
}
