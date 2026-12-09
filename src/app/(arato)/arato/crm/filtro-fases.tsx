"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

type OpcaoFase = { href: string; nome: string; total: number };

export function FiltroFases({ hrefAtual, opcoes }: { hrefAtual: string; opcoes: OpcaoFase[] }) {
  const router = useRouter();
  const [filtrando, iniciarFiltro] = useTransition();

  return (
    <label className="inline-flex max-w-full flex-wrap items-center gap-2 text-sm font-medium">
      <span>Fase</span>
      <select value={hrefAtual} disabled={filtrando} aria-busy={filtrando}
        onChange={event => {
          const href = event.target.value;
          iniciarFiltro(() => router.push(href, { scroll: false }));
        }}
        className="max-w-full rounded-lg border border-[#cad9e7] bg-white px-3 py-2.5 text-sm text-[#143b61] focus-visible:outline-2 focus-visible:outline-[#216a9e] disabled:opacity-60">
        {opcoes.map(opcao => <option key={opcao.href} value={opcao.href}>{opcao.nome} ({opcao.total})</option>)}
      </select>
    </label>
  );
}
