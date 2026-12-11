import type { Metadata } from "next";
import { Check, Minus, Package } from "lucide-react";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { consultarCatalogoArato } from "@/lib/arato/catalogo";
import { moedaArato } from "@/lib/arato/apresentacao";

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
  const modulos = new Map(pacotes.flatMap(pacote => pacote.modulos.map(modulo => [modulo.id, modulo] as const)));
  const grupos = new Map<string, (typeof pacotes)[number]["modulos"]>();
  const inclusoes = pacotes.map(pacote => new Set(pacote.modulos.map(modulo => modulo.id)));
  const nomesPacotes = new Map(pacotes.map(pacote => [pacote.id, pacote.nome]));

  for (const modulo of modulos.values()) {
    const titulo = modulo.grupo || "Outros recursos";
    const grupo = grupos.get(titulo) ?? [];
    grupo.push(modulo);
    grupos.set(titulo, grupo);
  }

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Pacotes</h1>
      <p className="mt-2 text-[#435b52]">Compare os recursos e consulte a referência de mensalidade publicada no catálogo do Arato.</p>

      <div className="mt-7 grid gap-4 sm:grid-cols-2 md:grid-cols-3">
        {pacotes.map(pacote => (
          <article key={pacote.id} className="flex flex-col rounded-xl border border-[#dbe5de] bg-white p-5">
            <Package aria-hidden className="mb-4 size-5 text-[#44745d]" />
            <h2 className="text-xl font-semibold">{pacote.nome}</h2>
            <p className="mb-5 mt-2 grow text-sm text-[#435b52]">{pacote.descricao}</p>
            <p className="text-2xl font-semibold tabular-nums">
              {moedaArato.format(pacote.preco_mensal)} <span className="text-sm font-normal text-[#435b52]">/ mês</span>
            </p>
            <p className="mt-2 text-sm text-[#435b52]">
              {pacote.limite_usuarios === null ? "Usuários ilimitados" : `Até ${pacote.limite_usuarios} usuários`}
            </p>
          </article>
        ))}
      </div>

      <section className="mt-9" aria-labelledby="comparacao">
        <h2 id="comparacao" className="mb-4 text-xl font-semibold">O que cada pacote inclui</h2>
        <div className="overflow-x-auto rounded-xl border border-[#dbe5de] bg-white" role="region" aria-label="Comparação de pacotes" tabIndex={0}>
          <table className="w-full min-w-[38rem] text-left text-sm">
            <thead className="bg-[#eaf1eb]">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">Recurso</th>
                {pacotes.map(pacote => <th key={pacote.id} scope="col" className="px-4 py-3 text-center font-semibold">{pacote.nome}</th>)}
              </tr>
            </thead>
            {[...grupos].map(([titulo, itens]) => (
              <tbody key={titulo} className="divide-y divide-[#e8efea]">
                <tr>
                  <th scope="rowgroup" colSpan={pacotes.length + 1} className="bg-[#f4f7f3] px-4 py-2 font-semibold text-[#435b52]">{titulo}</th>
                </tr>
                {itens.map(modulo => (
                  <tr key={modulo.id}>
                    <th scope="row" className="px-4 py-2.5 font-medium">{modulo.nome}</th>
                    {pacotes.map((pacote, indice) => {
                      const incluso = inclusoes[indice].has(modulo.id);
                      return (
                        <td key={pacote.id} className="px-4 py-2.5 text-center">
                          <span className="sr-only">{incluso ? "Incluído" : "Fora do pacote"}</span>
                          {incluso
                            ? <Check className="mx-auto size-4 text-[#2c674d]" aria-hidden />
                            : <Minus className="mx-auto size-4 text-slate-400" aria-hidden />}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      </section>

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
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
