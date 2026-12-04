import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { fasesCrmArato, nomesFasesCrmArato } from "@/lib/arato/fases-crm";
import { EditarFase } from "./editar-fase";

export const metadata: Metadata = { title: "CRM" };

const filtros = [
  { valor: "", nome: "Todas" },
  { valor: "teste", nome: "Quer testar" },
  { valor: "demonstracao", nome: "Quer agendar uma demonstração" },
];

const dataLocal = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Cuiaba" });
const nomesOrigens = { SITE: "Site Arato", INSTAGRAM: "Instagram", TIKTOK: "TikTok" };

export default async function CrmArato({ searchParams }: {
  searchParams: Promise<{ interesse?: string; fase?: string; pagina?: string }>;
}) {
  const empresa = await exigirAcessoArato();
  const params = await searchParams;
  const filtro = filtros.find(item => item.valor === params.interesse)?.valor ?? "";
  const interesse = filtro === "teste" ? "TESTE" : filtro === "demonstracao" ? "DEMONSTRACAO" : undefined;
  const fase = fasesCrmArato.find(item => item === params.fase);
  const porPagina = 30;
  const escopo = { empresa_id: empresa.id, interesse } as const;
  const contagem = await prisma.aratoOportunidade.groupBy({
    by: ["fase"], where: escopo, _count: { _all: true },
  });
  const totaisPorFase = new Map(contagem.map(item => [item.fase, item._count._all]));
  const totalGeral = contagem.reduce((total, item) => total + item._count._all, 0);
  const total = fase ? (totaisPorFase.get(fase) ?? 0) : totalGeral;
  const totalPaginas = Math.max(1, Math.ceil(total / porPagina));
  const pagina = Math.max(1, Math.min(totalPaginas, Number.parseInt(params.pagina ?? "", 10) || 1));

  const oportunidades = await prisma.aratoOportunidade.findMany({
    where: { ...escopo, fase },
    orderBy: [{ criado_em: "desc" }, { id: "desc" }],
    skip: (pagina - 1) * porPagina,
    take: porPagina,
    include: { propostas: {
      where: { contrato: { is: { conta_arato_id: { not: null } } } },
      orderBy: { atualizado_em: "desc" }, take: 1,
      select: { contrato: { select: { conta_arato_id: true } } },
    } },
  });

  function linkCrm(interesseAtual = filtro, faseAtual: string = fase ?? "", destino = 1) {
    const busca = new URLSearchParams();
    if (interesseAtual) busca.set("interesse", interesseAtual);
    if (faseAtual) busca.set("fase", faseAtual);
    if (destino > 1) busca.set("pagina", String(destino));
    return busca.size ? `/arato/crm?${busca}` : "/arato/crm";
  }

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">CRM do Arato</h1>
      <nav aria-label="Fases do CRM" className="mt-6 flex flex-wrap gap-2">
        {(["", ...fasesCrmArato] as const).map(item => (
          <Link key={item} href={linkCrm(filtro, item)} aria-current={item === (fase ?? "") ? "page" : undefined}
            className="rounded-lg border border-[#cedbd1] bg-white px-3 py-2 text-sm font-semibold hover:border-[#527460] aria-[current=page]:border-[#234d43] aria-[current=page]:bg-[#234d43] aria-[current=page]:text-white">
            {item ? nomesFasesCrmArato[item] : "Todas as fases"}
            <span className="ml-2 tabular-nums">{item ? (totaisPorFase.get(item) ?? 0) : totalGeral}</span>
          </Link>
        ))}
      </nav>

      <nav aria-label="Filtrar por interesse" className="mt-4 flex flex-wrap gap-2">
        {filtros.map(item => (
          <Link key={item.valor} href={linkCrm(item.valor)}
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
          <table className="w-full min-w-[64rem] text-left text-sm">
            <thead className="bg-[#eaf1eb] text-[#435b52]">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">Lead</th>
                <th scope="col" className="px-4 py-3 font-semibold">Contato</th>
                <th scope="col" className="px-4 py-3 font-semibold">Interesse</th>
                <th scope="col" className="px-4 py-3 font-semibold">Origem</th>
                <th scope="col" className="px-4 py-3 font-semibold">Entrada</th>
                <th scope="col" className="px-4 py-3 font-semibold">Fase</th>
                <th scope="col" className="px-4 py-3 font-semibold">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dbe5de]">
              {oportunidades.map(item => {
                const conta = item.propostas[0]?.contrato?.conta_arato_id ?? item.conta_arato_id;
                const encaminhando = item.fase === "KICK_OFF" || item.fase === "IMPLANTACAO";
                return (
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
                  <td className="px-4 py-3">{nomesOrigens[item.origem]}</td>
                  <td className="whitespace-nowrap px-4 py-3">{dataLocal.format(item.criado_em)}</td>
                  <td className="px-4 py-3"><EditarFase key={item.fase} id={item.id} fase={item.fase} nome={item.nome} /></td>
                  <td className="whitespace-nowrap px-4 py-3">
                    {encaminhando && conta && <Link href={`/arato/implantacao?conta=${encodeURIComponent(conta)}`} className="underline">
                      {item.fase === "IMPLANTACAO" ? "Abrir implantação" : "Encaminhar à implantação"}
                    </Link>}
                    {encaminhando && !conta && <Link href="/arato/contratos" className="underline">Vincular conta em Contratos</Link>}
                    {item.fase === "CONTRATO" && <Link href="/arato/contratos" className="underline">Abrir contratos</Link>}
                    {!encaminhando && item.fase !== "CONTRATO" && <Link href={`/arato/propostas?nova=${item.id}`} className="underline">Criar rascunho</Link>}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {totalPaginas > 1 && (
        <nav aria-label="Páginas de oportunidades" className="mt-4 flex items-center gap-4 text-sm">
          {pagina > 1 && <Link className="underline" href={linkCrm(filtro, fase, pagina - 1)}>Anterior</Link>}
          <span>Página {pagina} de {totalPaginas}</span>
          {pagina < totalPaginas && <Link className="underline" href={linkCrm(filtro, fase, pagina + 1)}>Próxima</Link>}
        </nav>
      )}
    </>
  );
}
