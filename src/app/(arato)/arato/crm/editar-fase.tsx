"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { fasesCrmArato, nomesFasesCrmArato, type FaseCrmArato } from "@/lib/arato/fases-crm";
import { moverFase } from "./mover-fase";

export function EditarFase({ id, fase, nome }: { id: string; fase: FaseCrmArato; nome: string }) {
  const router = useRouter();
  const [selecionada, setSelecionada] = useState(fase);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  async function salvar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSalvando(true);
    setErro("");
    const resultado = await moverFase(id, fase, selecionada);
    if (!resultado.ok) setErro(resultado.mensagem);
    if (resultado.ok || resultado.conflito) router.refresh();
    setSalvando(false);
  }

  if (fase === "IMPLANTACAO") return <span>{nomesFasesCrmArato[fase]}</span>;

  return (
    <form onSubmit={salvar}>
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label={`Fase de ${nome}`} className="rounded-lg border border-[#c8d8e6] bg-white px-2 py-1.5 text-sm"
          value={selecionada} disabled={salvando}
          onChange={event => { setSelecionada(event.target.value as FaseCrmArato); setErro(""); }}>
          {fasesCrmArato.filter(opcao => opcao !== "IMPLANTACAO").map(opcao => (
            <option key={opcao} value={opcao}>{nomesFasesCrmArato[opcao]}</option>
          ))}
        </select>
        {selecionada !== fase && (
          <button type="submit" disabled={salvando} className="rounded-lg bg-[#194b76] px-2.5 py-1.5 text-sm font-medium text-white disabled:opacity-60">
            {salvando ? "Salvando…" : "Salvar"}
          </button>
        )}
      </div>
      {erro && <p role="alert" className="mt-1 text-red-800">{erro}</p>}
    </form>
  );
}
