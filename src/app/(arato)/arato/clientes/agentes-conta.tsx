"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Agente = { modulo: string; habilitado: boolean; ajuste_individual: boolean; alterado_em: string | null };

const dataAjuste = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Cuiaba" });

export default function AgentesConta({ contaId, nomes }: { contaId: string; nomes: Record<string, string> }) {
  const router = useRouter();
  const [agentes, setAgentes] = useState<Agente[] | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [mensagem, setMensagem] = useState("");
  const endpoint = `/api/arato/clientes/${contaId}/agentes-ia`;

  async function atualizar() {
    setOcupado(true);
    setMensagem("");
    try {
      const resposta = await fetch(endpoint, { cache: "no-store" });
      const resultado = await resposta.json();
      if (!resposta.ok || !resultado.ok) throw new Error();
      setAgentes(resultado.agentes);
    } catch {
      setMensagem("Não foi possível consultar os agentes deste cliente.");
    } finally {
      setOcupado(false);
    }
  }

  async function alterar(agente: Agente, habilitado: boolean) {
    setOcupado(true);
    setMensagem("");
    try {
      const resposta = await fetch(endpoint, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modulo: agente.modulo, habilitado }),
      });
      const resultado = await resposta.json();
      if (!resposta.ok || !resultado.ok) throw new Error();
      setAgentes(atuais => atuais?.map(item => item.modulo === agente.modulo ? resultado : item) ?? null);
      setMensagem("Alteração confirmada no Arato.");
      router.refresh();
    } catch {
      setAgentes(null);
      setMensagem("O Arato não confirmou a alteração. Consulte novamente para conferir.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <details onToggle={evento => { if (evento.currentTarget.open) void atualizar(); }}>
      <summary className="cursor-pointer underline">Agentes de IA</summary>
      <div className="mt-3 grid min-w-52 gap-2">
        <p className="text-xs text-[#435b52]">Ajustes de acesso deste cliente.</p>
        {agentes?.map(agente => (
          <label key={agente.modulo} className="flex items-start gap-2">
            <input type="checkbox" className="mt-0.5 size-4 accent-[#234d43]" checked={agente.habilitado}
              disabled={ocupado} onChange={evento => void alterar(agente, evento.target.checked)} />
            <span>{nomes[agente.modulo] ?? agente.modulo}{agente.ajuste_individual && <small className="block text-[#435b52]">Ajuste individual{agente.alterado_em && ` · ${dataAjuste.format(new Date(agente.alterado_em))}`}</small>}</span>
          </label>
        ))}
        {mensagem && <p role="status">{mensagem}</p>}
        {ocupado && <p role="status">Consultando o Arato…</p>}
        {!agentes && !ocupado && <button type="button" className="text-left underline" onClick={() => void atualizar()}>Consultar novamente</button>}
      </div>
    </details>
  );
}
