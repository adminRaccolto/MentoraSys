import type { Metadata } from "next";
import { Package } from "lucide-react";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { consultarCatalogoArato } from "@/lib/arato/catalogo";
import { moedaArato } from "@/lib/arato/apresentacao";

import EditorComposicao from "./editor-composicao";

export const metadata: Metadata = { title: "Pacotes" };

export default async function PacotesArato() {
  await exigirAcessoArato();
  const resposta = await consultarCatalogoArato();

  if (resposta.estado !== "ok") {
    return (
      <>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Pacotes</h1>
        <p className="mt-5 rounded-xl border border-[#dbe5de] bg-white p-6 text-[#435b52]">
          {resposta.estado === "sem_configuracao"
            ? "A conexão com o catálogo do Arato precisa ser configurada."
            : "O catálogo do Arato está indisponível. Recarregue a página para tentar novamente."}
        </p>
      </>
    );
  }

  const { pacotes, add_ons } = resposta.dados;
  const nomesPacotes = new Map(pacotes.map(pacote => [pacote.id, pacote.nome]));

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Pacotes</h1>
      <p className="mt-2 text-[#435b52]">Compare os preços e defina os módulos e agentes de IA de cada pacote.</p>

      <div className="mt-7 grid gap-4 sm:grid-cols-2 md:grid-cols-3">
        {pacotes.map(pacote => (
          <article key={pacote.id} className="flex flex-col rounded-xl border border-[#dbe5de] bg-white p-5">
            <Package aria-hidden className="mb-4 size-5 text-[#44745d]" />
            <h2 className="text-xl font-semibold">{pacote.nome}</h2>
            <p className="mt-5 text-2xl font-semibold tabular-nums">
              {moedaArato.format(pacote.preco_mensal)} <span className="text-sm font-normal text-[#435b52]">/ mês</span>
            </p>
            <p className="mt-2 text-sm text-[#435b52]">
              {pacote.limite_usuarios === null ? "Usuários ilimitados" : `Até ${pacote.limite_usuarios} usuários`}
            </p>
          </article>
        ))}
      </div>

      <EditorComposicao key={resposta.dados.versao ?? "catalogo"} catalogo={resposta.dados} />

      <section className="mt-9" aria-labelledby="adicionais">
        <h2 id="adicionais" className="mb-4 text-xl font-semibold">Adicionais</h2>
        {add_ons.length === 0 ? <p className="text-[#435b52]">Nenhum adicional no catálogo.</p> : (
          <ul className="divide-y divide-[#e8efea] rounded-xl border border-[#dbe5de] bg-white px-4">
            {add_ons.map(item => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-x-5 gap-y-1 py-3 text-sm">
                <span className="font-medium">{item.nome}</span>
                <span className="text-[#435b52]">
                  {item.preco_mensal !== undefined && (
                    <span>{moedaArato.format(item.preco_mensal)}/{item.por_quantidade ? "usuário/mês" : "mês"} · </span>
                  )}
                  {item.em_breve ? "Em breve" : item.incluido_em.length
                    ? `Incluído em ${item.incluido_em.map(id => nomesPacotes.get(id) ?? id).join(", ")}`
                    : "Contratado à parte"}
                  {!!item.vendido_em?.length && !item.em_breve && (
                    <span> · Adicional em {item.vendido_em.map(id => nomesPacotes.get(id) ?? id).join(", ")}</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
