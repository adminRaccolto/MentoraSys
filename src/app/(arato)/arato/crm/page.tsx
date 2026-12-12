import type { Metadata } from "next";
import Link from "next/link";
import type { Prisma } from "@/lib/generated/prisma";
import { formatarDataArato } from "@/lib/arato/apresentacao";
import { prisma } from "@/lib/prisma";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { fasesCrmArato, nomesFasesCrmArato, type FaseCrmArato } from "@/lib/arato/fases-crm";
import { hojeCuiaba } from "@/lib/arato/financeiro";
import { EditarFase } from "./editar-fase";
import { ExcluirLead } from "./excluir-lead";
import { FiltroFases } from "./filtro-fases";
import { EtiquetaOrigem, PainelOrigens, origensCrm, type OrigemCrm } from "./origens";
import { acaoOportunidade } from "./acao-oportunidade";
import { QuadroCrm, type ColunaCrm } from "./quadro";

export const metadata: Metadata = { title: "CRM" };

const filtros = [
  { valor: "", nome: "Todas" },
  { valor: "teste", nome: "Quer testar" },
  { valor: "demonstracao", nome: "Quer agendar uma demonstração" },
];

function descricaoInteresse(item: { interesse: "TESTE" | "DEMONSTRACAO"; preferencia_demonstracao: "IA" | "HUMANA" | null }) {
  if (item.interesse === "TESTE") return filtros[1].nome;
  if (item.preferencia_demonstracao === "HUMANA") return "Quer agendar com um consultor";
  if (item.preferencia_demonstracao === "IA") return "Quer assistir ao vídeo";
  return filtros[2].nome;
}

const dataLocal = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Cuiaba" });
const periodos = [
  { valor: "", nome: "Todo o período" },
  { valor: "7", nome: "7 dias" },
  { valor: "30", nome: "30 dias" },
  { valor: "90", nome: "90 dias" },
] as const;
const porColuna = 12;
const estiloFiltro = "rounded-lg border border-[#cad9e7] bg-white px-3 py-2 text-sm font-medium hover:border-[#7196b7] aria-[current=page]:border-[#194b76] aria-[current=page]:bg-[#194b76] aria-[current=page]:text-white";

function inicioDoPeriodo(dias: number) {
  const inicio = new Date(`${hojeCuiaba()}T00:00:00-04:00`);
  inicio.setUTCDate(inicio.getUTCDate() - dias + 1);
  return inicio;
}

export default async function CrmArato({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const empresa = await exigirAcessoArato();
  const params = await searchParams;
  const filtro = filtros.find(item => item.valor === params.interesse)?.valor ?? "";
  const interesse = filtro === "teste" ? "TESTE" : filtro === "demonstracao" ? "DEMONSTRACAO" : undefined;
  const fase = fasesCrmArato.find(item => item === params.fase);
  const origem = origensCrm.find(item => item === params.origem);
  const periodo = periodos.find(item => item.valor === params.periodo)?.valor ?? "";
  const visao = params.visao === "lista" ? "lista" : "quadro";
  const criado_em = periodo ? { gte: inicioDoPeriodo(Number(periodo)) } : undefined;
  const porPagina = 30;
  const termo = typeof params.busca === "string" ? params.busca.trim().slice(0, 100) : "";
  const agenda = params.agenda === "minhas" || params.agenda === "atrasadas" || params.agenda === "hoje" || params.agenda === "sem-acao"
    ? params.agenda : "";
  const hoje = hojeCuiaba();
  const inicioHoje = new Date(`${hoje}T00:00:00Z`);
  const escopo: Prisma.AratoOportunidadeWhereInput = {
    empresa_id: empresa.id, interesse, criado_em,
    responsavel_id: agenda === "minhas" ? empresa.usuarioId : undefined,
    proxima_acao_em: agenda === "atrasadas" ? { lt: inicioHoje } : agenda === "hoje" ? inicioHoje : agenda === "sem-acao" ? null : undefined,
    OR: termo ? [
      { nome: { contains: termo, mode: "insensitive" } }, { fazenda: { contains: termo, mode: "insensitive" } },
      { email: { contains: termo, mode: "insensitive" } }, { telefone: { contains: termo } },
    ] : undefined,
  };

  function prazoDaAcao(data: Date | null) {
    return data ? formatarDataArato(data.toISOString().slice(0, 10)) : null;
  }

  const contagem = await prisma.aratoOportunidade.groupBy({
    by: ["fase", "origem"], where: escopo, _count: { _all: true },
  });
  const totaisPorFase = new Map<FaseCrmArato, number>();
  const totaisPorOrigem: Record<OrigemCrm, number> = { SITE: 0, INSTAGRAM: 0, TIKTOK: 0 };
  for (const item of contagem) {
    if (!origem || item.origem === origem) {
      totaisPorFase.set(item.fase, (totaisPorFase.get(item.fase) ?? 0) + item._count._all);
    }
    if (!fase || item.fase === fase) totaisPorOrigem[item.origem] += item._count._all;
  }
  const totalGeral = [...totaisPorFase.values()].reduce((soma, quantidade) => soma + quantidade, 0);
  const total = fase ? (totaisPorFase.get(fase) ?? 0) : totalGeral;
  const totalPaginas = Math.max(1, Math.ceil(total / porPagina));
  const paginaPedida = typeof params.pagina === "string" ? Number.parseInt(params.pagina, 10) : 1;
  const pagina = Math.max(1, Math.min(totalPaginas, paginaPedida || 1));

  function buscarOportunidades(faseAtual: FaseCrmArato | undefined, take: number, skip = 0) {
    return prisma.aratoOportunidade.findMany({
      where: { ...escopo, fase: faseAtual, origem },
      orderBy: [...(agenda ? [{ proxima_acao_em: { sort: "asc", nulls: "last" } } as const] : []), { criado_em: "desc" }, { id: "desc" }],
      skip,
      take,
      include: { responsavel: { select: { nome: true } }, propostas: {
        where: { contrato: { is: { conta_arato_id: { not: null } } } },
        orderBy: { atualizado_em: "desc" }, take: 1,
        select: { contrato: { select: { conta_arato_id: true } } },
      } },
    });
  }

  function contaVinculada(item: Awaited<ReturnType<typeof buscarOportunidades>>[number]) {
    return item.propostas[0]?.contrato?.conta_arato_id ?? item.conta_arato_id;
  }

  function linkCrm({
    interesse: interesseAtual = filtro, fase: faseAtual = fase ?? "",
    origem: origemAtual = origem ?? "", periodo: periodoAtual = periodo, pagina: destino = 1, visao: visaoAtual = visao,
  }: { interesse?: string; fase?: FaseCrmArato | ""; origem?: OrigemCrm | ""; periodo?: string; pagina?: number; visao?: "quadro" | "lista" } = {}) {
    const busca = new URLSearchParams();
    if (termo) busca.set("busca", termo);
    if (agenda) busca.set("agenda", agenda);
    if (interesseAtual) busca.set("interesse", interesseAtual);
    if (faseAtual) busca.set("fase", faseAtual);
    if (origemAtual) busca.set("origem", origemAtual);
    if (periodoAtual) busca.set("periodo", periodoAtual);
    if (visaoAtual === "lista") busca.set("visao", "lista");
    if (destino > 1) busca.set("pagina", String(destino));
    return busca.size ? `/arato/crm?${busca}` : "/arato/crm";
  }

  const oportunidades = visao === "lista" ? await buscarOportunidades(fase, porPagina, (pagina - 1) * porPagina) : [];
  const colunas: ColunaCrm[] = visao === "quadro" ? await Promise.all(
    (fase ? [fase] : fasesCrmArato).map(async faseAtual => {
      const totalDaFase = totaisPorFase.get(faseAtual) ?? 0;
      const registros = totalDaFase ? await buscarOportunidades(faseAtual, porColuna) : [];
      return {
        fase: faseAtual,
        total: totalDaFase,
        href: linkCrm({ fase: faseAtual, visao: "lista" }),
        cartoes: registros.map(item => ({
          id: item.id, nome: item.nome, fazenda: item.fazenda, email: item.email, telefone: item.telefone,
          interesse: descricaoInteresse(item),
          data: dataLocal.format(item.criado_em), origem: item.origem, conta: contaVinculada(item),
          responsavel: item.responsavel?.nome ?? null, acao: item.proxima_acao, prazo: prazoDaAcao(item.proxima_acao_em),
        })),
      };
    }),
  ) : [];

  const filtrosOportunidades = (
    <div className="min-w-0">
      <form action="/arato/crm" className="mb-3 flex flex-wrap items-end gap-2">
        {visao === "lista" && <input type="hidden" name="visao" value={visao} />}
        {filtro && <input type="hidden" name="interesse" value={filtro} />}
        {fase && <input type="hidden" name="fase" value={fase} />}
        {origem && <input type="hidden" name="origem" value={origem} />}
        {periodo && <input type="hidden" name="periodo" value={periodo} />}
        <label className="grid gap-1 text-sm">Buscar lead
          <input name="busca" defaultValue={termo} maxLength={100} placeholder="Nome, fazenda, e-mail ou telefone" className={estiloFiltro} />
        </label>
        <label className="grid gap-1 text-sm">Acompanhamento
          <select name="agenda" defaultValue={agenda} className={estiloFiltro}>
            <option value="">Todos os leads</option>
            <option value="minhas">Meus leads</option>
            <option value="hoje">Ações de hoje</option>
            <option value="atrasadas">Ações atrasadas</option>
            <option value="sem-acao">Sem próxima ação</option>
          </select>
        </label>
        <button type="submit" className={estiloFiltro}>Aplicar</button>
      </form>
      <FiltroFases
        hrefAtual={linkCrm()}
        opcoes={(["", ...fasesCrmArato] as const).map(item => ({
          href: linkCrm({ fase: item }),
          nome: item ? nomesFasesCrmArato[item] : "Todas as fases",
          total: item ? (totaisPorFase.get(item) ?? 0) : totalGeral,
        }))}
      />
      <nav aria-label="Demonstrações do CRM" className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm text-[#194b76]">
        <Link href="/arato/crm/agenda" className="underline underline-offset-2">Agenda de demonstrações</Link>
        <Link href="/arato/crm/videos" className="underline underline-offset-2">Catálogo de vídeos</Link>
      </nav>
      <nav aria-label="Filtrar por interesse" className="mt-3 flex flex-wrap gap-2">
        {filtros.map(item => (
          <Link key={item.valor} href={linkCrm({ interesse: item.valor })}
            aria-current={item.valor === filtro ? "page" : undefined} className={estiloFiltro}>
            {item.nome}
          </Link>
        ))}
      </nav>
    </div>
  );
  const painelOrigens = <PainelOrigens totais={totaisPorOrigem} origemAtiva={origem} linkOrigem={canal => linkCrm({ origem: canal })} />;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">CRM do Arato</h1>
          <nav aria-label="Visualização do CRM" className="flex flex-wrap gap-2">
            <Link href={linkCrm({ visao: "quadro" })} aria-current={visao === "quadro" ? "page" : undefined} className={estiloFiltro}>Quadro</Link>
            <Link href={linkCrm({ visao: "lista" })} aria-current={visao === "lista" ? "page" : undefined} className={estiloFiltro}>Lista</Link>
          </nav>
        </div>
        <nav aria-label="Filtrar por período de entrada" className="flex flex-wrap gap-2">
          {periodos.map(item => (
            <Link key={item.valor} href={linkCrm({ periodo: item.valor })}
              aria-current={item.valor === periodo ? "page" : undefined}
              className={estiloFiltro}>
              {item.nome}
            </Link>
          ))}
        </nav>
      </div>
      {visao === "quadro" ? (
        <div className="mt-5 space-y-4">
          {filtrosOportunidades}
          <details className="rounded-xl border border-[#d6e3ee] bg-[#f7fafc] px-4 py-2.5">
            <summary className="cursor-pointer text-sm font-semibold">Leads por origem {origem && <EtiquetaOrigem origem={origem} />}</summary>
            <div className="mt-3">{painelOrigens}</div>
          </details>
          <QuadroCrm colunas={colunas} />
        </div>
      ) : (
        <div className="mt-5 grid items-start gap-4 2xl:grid-cols-[minmax(0,1fr)_minmax(18rem,22rem)] 2xl:grid-rows-[auto_1fr] 2xl:gap-x-6">
          {filtrosOportunidades}
          <aside className="min-w-0 2xl:col-start-2 2xl:row-span-2 2xl:row-start-1">
            {painelOrigens}
          </aside>
          <div className="min-w-0 2xl:col-start-1 2xl:row-start-2">
            {oportunidades.length === 0 ? (
              <p className="rounded-xl border border-[#dce6ef] bg-white p-6 text-[#496278]">Nenhuma oportunidade para os filtros selecionados.</p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[#dce6ef] bg-white" tabIndex={0} role="region" aria-label="Oportunidades do Arato">
                <table className="w-full min-w-[58rem] text-left text-sm">
                  <thead className="bg-[#edf4fa] text-[#496278]">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-semibold">Lead</th>
                      <th scope="col" className="px-4 py-3 font-semibold">Contato</th>
                      <th scope="col" className="px-4 py-3 font-semibold">Interesse</th>
                      <th scope="col" className="px-4 py-3 font-semibold">Entrada</th>
                      <th scope="col" className="px-4 py-3 font-semibold">Fase</th>
                      <th scope="col" className="px-4 py-3 font-semibold">Acompanhamento</th>
                      <th scope="col" className="px-4 py-3 font-semibold">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#dce6ef]">
                    {oportunidades.map(item => {
                      const acao = acaoOportunidade(item.id, item.fase, contaVinculada(item));
                      return (
                        <tr key={item.id}>
                          <th scope="row" className="px-4 py-3 font-semibold">
                            {item.nome}
                            {item.fazenda && <span className="block font-normal text-[#496278]">{item.fazenda}</span>}
                            <span className="mt-1.5 block"><EtiquetaOrigem origem={item.origem} /></span>
                          </th>
                          <td className="px-4 py-3">
                            {item.email && <a href={`mailto:${item.email}`} className="block hover:underline">{item.email}</a>}
                            {item.telefone && <a href={`tel:${item.telefone}`} className="block hover:underline">{item.telefone}</a>}
                            {!item.email && !item.telefone && "—"}
                          </td>
                          <td className="px-4 py-3">{descricaoInteresse(item)}</td>
                          <td className="whitespace-nowrap px-4 py-3">{dataLocal.format(item.criado_em)}</td>
                          <td className="px-4 py-3"><EditarFase key={item.fase} id={item.id} fase={item.fase} nome={item.nome} /></td>
                          <td className="px-4 py-3">
                            <Link href={`/arato/crm/acompanhamento/${item.id}`} className="font-medium underline">{item.proxima_acao ?? "Definir próxima ação"}</Link>
                            {item.proxima_acao_em && <span className="block">{prazoDaAcao(item.proxima_acao_em)}</span>}
                            <span className="block text-[#496278]">{item.responsavel?.nome ?? "Sem responsável"}</span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <Link href={acao.href} className="block underline">{acao.nome}</Link>
                            <Link href={`/arato/crm/demonstracao/${item.id}`} className="mt-1 block underline">Demonstração</Link>
                            <div className="mt-1"><ExcluirLead id={item.id} nome={item.nome} /></div>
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
                {pagina > 1 && <Link className="underline" href={linkCrm({ pagina: pagina - 1 })}>Anterior</Link>}
                <span>Página {pagina} de {totalPaginas}</span>
                {pagina < totalPaginas && <Link className="underline" href={linkCrm({ pagina: pagina + 1 })}>Próxima</Link>}
              </nav>
            )}
          </div>
        </div>
      )}
    </>
  );
}
