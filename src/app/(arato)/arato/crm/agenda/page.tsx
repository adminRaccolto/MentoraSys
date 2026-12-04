import type { Metadata } from "next";
import Link from "next/link";
import { exibirHorarioDemonstracao, nomesModalidadesDemonstracao } from "@/lib/arato/demonstracao";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Agenda de demonstrações" };

export default async function AgendaDemonstracoes() {
  const empresa = await exigirAcessoArato();
  const proximas = await prisma.aratoDemonstracao.findMany({
    where: { empresa_id: empresa.id, inicio: { gte: new Date() } },
    orderBy: [{ inicio: "asc" }, { oportunidade_id: "asc" }],
    include: { oportunidade: { select: { nome: true, fazenda: true } } },
    take: 30,
  });

  return (
    <>
      <nav aria-label="Acessos à agenda" className="flex flex-wrap gap-4 text-sm text-[#194b76]">
        <Link href="/arato/crm" className="underline">CRM</Link>
        <Link href="/arato/crm/videos" className="underline">Catálogo de vídeos</Link>
      </nav>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight">Agenda de demonstrações</h1>
      <p className="mt-1 text-sm text-[#496278]">Próximos 30 agendamentos · horário de Cuiabá</p>
      {proximas.length ? (
        <ul className="mt-5 divide-y divide-[#dce6ef] overflow-hidden rounded-xl border border-[#dce6ef] bg-white">
          {proximas.map(item => item.inicio && item.modalidade && (
            <li key={item.oportunidade_id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div>
                <p className="font-semibold">{item.oportunidade.nome}</p>
                {item.oportunidade.fazenda && <p className="text-sm text-[#496278]">{item.oportunidade.fazenda}</p>}
                <p className="text-sm text-[#496278]">
                  <time dateTime={item.inicio.toISOString()}>{exibirHorarioDemonstracao(item.inicio)}</time>
                  {" · "}{nomesModalidadesDemonstracao[item.modalidade]}
                  {item.implantador && " · " + item.implantador}
                </p>
              </div>
              <Link href={"/arato/crm/demonstracao/" + item.oportunidade_id} className="text-sm font-medium text-[#194b76] underline">Abrir agendamento</Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-5 rounded-xl border border-[#dce6ef] p-4 text-sm text-[#496278]">Nenhuma demonstração agendada. Abra um lead no CRM para marcar um horário.</p>
      )}
    </>
  );
}
