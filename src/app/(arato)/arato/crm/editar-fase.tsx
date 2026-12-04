"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { fasesCrmArato, nomesFasesCrmArato, type FaseCrmArato } from "@/lib/arato/fases-crm";

export function EditarFase({ id, fase, nome }: { id: string; fase: FaseCrmArato; nome: string }) {
  const router = useRouter();
  const [selecionada, setSelecionada] = useState(fase);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  async function salvar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSalvando(true);
    setErro("");
    try {
      const resposta = await fetch("/api/arato/crm/fase", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, faseAtual: fase, novaFase: selecionada }),
      });
      if (!resposta.ok) {
        const dados = await resposta.json().catch(() => null);
        setErro(dados?.erro ?? "Não foi possível alterar a fase.");
        if (resposta.status === 409) router.refresh();
        return;
      }
      router.refresh();
    } catch {
      setErro("Falha de conexão. Tente novamente.");
    } finally {
      setSalvando(false);
    }
  }

  if (fase === "IMPLANTACAO") return <span>{nomesFasesCrmArato[fase]}</span>;

  return (
    <form onSubmit={salvar}>
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label={`Fase de ${nome}`} className="rounded-lg border border-[#cedbd1] bg-white px-2 py-1.5"
          value={selecionada} disabled={salvando}
          onChange={event => { setSelecionada(event.target.value as FaseCrmArato); setErro(""); }}>
          {fasesCrmArato.filter(opcao => opcao !== "IMPLANTACAO").map(opcao => (
            <option key={opcao} value={opcao}>{nomesFasesCrmArato[opcao]}</option>
          ))}
        </select>
        {selecionada !== fase && (
          <button type="submit" disabled={salvando} className="rounded-lg bg-[#234d43] px-2.5 py-1.5 font-medium text-white disabled:opacity-60">
            {salvando ? "Salvando…" : "Salvar"}
          </button>
        )}
      </div>
      {erro && <p role="alert" className="mt-1 text-red-800">{erro}</p>}
    </form>
  );
}
