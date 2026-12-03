import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { exigirAcessoArato } from "@/lib/arato/empresa";

export default async function VisaoGeralArato() {
  const empresa = await exigirAcessoArato();
  const grupos = await prisma.aratoOportunidade.groupBy({
    by: ["interesse"],
    where: { empresa_id: empresa.id },
    _count: { _all: true },
  });

  const testes = grupos.find(grupo => grupo.interesse === "TESTE")?._count._all ?? 0;
  const demonstracoes = grupos.find(grupo => grupo.interesse === "DEMONSTRACAO")?._count._all ?? 0;

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Visão geral</h1>
      <p className="mt-2 max-w-xl text-[#435b52]">Acompanhe os cadastros de teste e os pedidos de demonstração do Arato.</p>

      <section className="mt-8" aria-labelledby="oportunidades">
        <h2 id="oportunidades" className="mb-4 text-lg font-semibold">Oportunidades comerciais</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Link href="/arato/crm?interesse=teste" className="rounded-xl border border-[#dbe5de] bg-white p-5 hover:border-[#527460]">
            <span className="text-sm font-medium text-[#435b52]">Quer testar</span>
            <strong className="mt-2 block text-3xl font-semibold tabular-nums">{testes}</strong>
          </Link>
          <Link href="/arato/crm?interesse=demonstracao" className="rounded-xl border border-[#dbe5de] bg-white p-5 hover:border-[#527460]">
            <span className="text-sm font-medium text-[#435b52]">Quer agendar uma demonstração</span>
            <strong className="mt-2 block text-3xl font-semibold tabular-nums">{demonstracoes}</strong>
          </Link>
        </div>
      </section>
    </>
  );
}
