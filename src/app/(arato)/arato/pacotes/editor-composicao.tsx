"use client";

import { useState } from "react";
import { Check, Minus } from "lucide-react";
import { useRouter } from "next/navigation";
import type { CatalogoArato } from "@/lib/arato/catalogo";

type Modulo = CatalogoArato["pacotes"][number]["modulos"][number];
type Mudanca = { pacote: string; modulo: string; habilitado: boolean };

export default function EditorComposicao({ catalogo }: { catalogo: CatalogoArato }) {
  const router = useRouter();
  const { pacotes, versao, recursos_editaveis } = catalogo;
  const editaveis = new Set(recursos_editaveis?.map(item => item.id));
  const modulos = new Map(pacotes.flatMap(pacote => pacote.modulos.map(item => [item.id, item] as const)));
  for (const item of recursos_editaveis ?? []) modulos.set(item.id, item);
  const grupos = new Map<string, Modulo[]>();
  for (const modulo of modulos.values()) {
    const titulo = modulo.grupo || "Outros recursos";
    const grupo = grupos.get(titulo) ?? [];
    grupo.push(modulo);
    grupos.set(titulo, grupo);
  }
  const [mudancas, setMudancas] = useState<Record<string, Mudanca>>({});
  const [mensagem, setMensagem] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const pendentes = Object.values(mudancas).length;

  function editar(pacote: string, modulo: string, habilitado: boolean, inicial: boolean) {
    const chave = `${pacote}:${modulo}`;
    setMudancas(atual => {
      const proximo = { ...atual };
      if (habilitado === inicial) delete proximo[chave];
      else proximo[chave] = { pacote, modulo, habilitado };
      return proximo;
    });
    setMensagem("");
    setConfirmando(false);
  }

  async function salvar() {
    setSalvando(true);
    setMensagem("");
    try {
      const resposta = await fetch("/api/arato/pacotes", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ versao, mudancas: Object.values(mudancas) }),
      });
      const resultado = await resposta.json();
      if (!resposta.ok || !resultado.ok) {
        setMensagem(resultado.erro ?? "Não foi possível salvar a composição dos pacotes.");
        return;
      }
      router.refresh();
      setMensagem("Alterações confirmadas no Arato.");
      setConfirmando(false);
    } catch {
      setMensagem("Confira o catálogo antes de tentar salvar novamente.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <section className="mt-9" aria-labelledby="comparacao">
      <h2 id="comparacao" className="mb-2 text-xl font-semibold">O que cada pacote inclui</h2>
      {versao && (
        <p className="mb-4 text-sm text-[#435b52]">As alterações valem para contas atuais e futuras do pacote. Ajustes individuais e adicionais contratados têm prioridade.</p>
      )}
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
              <tr><th scope="rowgroup" colSpan={pacotes.length + 1} className="bg-[#f4f7f3] px-4 py-2 font-semibold text-[#435b52]">{titulo}</th></tr>
              {itens.map(modulo => (
                <tr key={modulo.id}>
                  <th scope="row" className="px-4 py-2.5 font-medium">{modulo.nome}</th>
                  {pacotes.map(pacote => {
                    const inicial = pacote.modulos.some(item => item.id === modulo.id);
                    const incluso = mudancas[`${pacote.id}:${modulo.id}`]?.habilitado ?? inicial;
                    return (
                      <td key={pacote.id} className="px-4 py-2.5 text-center">
                        {versao && editaveis.has(modulo.id) ? (
                          <input type="checkbox" aria-label={`${modulo.nome} no pacote ${pacote.nome}`}
                            className="size-4 accent-[#234d43]" checked={incluso} disabled={salvando}
                            onChange={evento => editar(pacote.id, modulo.id, evento.target.checked, inicial)} />
                        ) : (
                          <>
                            <span className="sr-only">{incluso ? "Incluído" : "Fora do pacote"}</span>
                            {incluso ? <Check className="mx-auto size-4 text-[#2c674d]" aria-hidden /> : <Minus className="mx-auto size-4 text-slate-400" aria-hidden />}
                          </>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
      {versao && (
        <div className="sticky bottom-24 z-10 mt-4 flex flex-wrap items-center justify-end gap-3 rounded-lg border border-[#dbe5de] bg-white p-3 text-sm shadow-sm">
          {mensagem && <p role="status" className="mr-auto">{mensagem}</p>}
          {confirmando && <span>Aplique estas mudanças aos clientes dos pacotes editados.</span>}
          {pendentes > 0 && <button type="button" className="rounded-md border px-3 py-2" disabled={salvando} onClick={() => { setMudancas({}); setConfirmando(false); setMensagem(""); }}>Descartar alterações</button>}
          <button type="button" className="rounded-md bg-[#234d43] px-4 py-2 font-medium text-white disabled:opacity-50" disabled={!pendentes || salvando}
            onClick={() => confirmando ? void salvar() : setConfirmando(true)}>
            {salvando ? "Aplicando…" : confirmando ? "Confirmar e aplicar" : "Salvar composição"}
          </button>
        </div>
      )}
    </section>
  );
}
