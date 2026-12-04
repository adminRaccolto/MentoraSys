import Link from "next/link";

export const origensCrm = ["SITE", "INSTAGRAM", "TIKTOK"] as const;
export type OrigemCrm = (typeof origensCrm)[number];

const canais = {
  SITE: { nome: "Site Arato", etiqueta: "bg-emerald-50 text-emerald-900 ring-emerald-200", barra: "bg-emerald-600" },
  INSTAGRAM: { nome: "Instagram", etiqueta: "bg-fuchsia-50 text-fuchsia-900 ring-fuchsia-200", barra: "bg-fuchsia-600" },
  TIKTOK: { nome: "TikTok", etiqueta: "bg-slate-100 text-slate-900 ring-slate-300", barra: "bg-slate-700" },
} satisfies Record<OrigemCrm, { nome: string; etiqueta: string; barra: string }>;

const numeroLocal = new Intl.NumberFormat("pt-BR");
const percentual = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });

export function EtiquetaOrigem({ origem }: { origem: OrigemCrm }) {
  const canal = canais[origem];
  return (
    <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${canal.etiqueta}`}>
      {canal.nome}
    </span>
  );
}

export function PainelOrigens({ totais, origemAtiva, linkOrigem }: {
  totais: Record<OrigemCrm, number>;
  origemAtiva?: OrigemCrm;
  linkOrigem: (origem: OrigemCrm | "") => string;
}) {
  const total = origensCrm.reduce((soma, origem) => soma + totais[origem], 0);

  return (
    <section aria-labelledby="crm-origens" className="@container rounded-xl border border-[#dbe5de] bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="crm-origens" className="text-lg font-semibold">Leads por origem</h2>
          <p className="mt-1 text-sm text-[#435b52]">{numeroLocal.format(total)} {total === 1 ? "lead" : "leads"} no recorte</p>
        </div>
        {origemAtiva && <Link href={linkOrigem("")} className="text-sm font-medium underline underline-offset-2">
          Ver todas as origens
        </Link>}
      </div>
      <ul className="mt-4 grid gap-3 @lg:grid-cols-3">
        {origensCrm.map(origem => {
          const quantidade = totais[origem];
          const participacao = total ? quantidade / total : 0;
          return (
            <li key={origem}>
              <Link href={linkOrigem(origem)} aria-current={origem === origemAtiva ? "true" : undefined}
                className="block rounded-lg border border-[#dbe5de] p-3 hover:border-[#527460] aria-[current=true]:border-[#234d43] aria-[current=true]:bg-[#eaf1eb]">
                <EtiquetaOrigem origem={origem} />
                <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-2 text-sm tabular-nums">
                  <span><strong className="text-xl font-semibold">{numeroLocal.format(quantidade)}</strong> {quantidade === 1 ? "lead" : "leads"}</span>
                  <span className="text-[#435b52]">{percentual.format(participacao)}</span>
                </div>
                <div aria-hidden="true" className="mt-2 h-2 overflow-hidden rounded-full bg-[#e4eee7]">
                  <div className={`h-full rounded-full ${canais[origem].barra}`} style={{ width: `${participacao * 100}%` }} />
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
