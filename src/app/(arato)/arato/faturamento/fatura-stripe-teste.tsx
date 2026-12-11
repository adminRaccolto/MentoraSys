"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function FaturaStripeTeste({ tituloId, fatura, emitir }: {
  tituloId: string;
  fatura: { link: string | null; status: string | null } | null;
  emitir: boolean;
}) {
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");

  async function emitirFatura() {
    setEnviando(true);
    setErro("");
    try {
      const resposta = await fetch("/api/arato/faturamento/emitir", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ titulo_id: tituloId }),
      });
      const resultado = await resposta.json();
      if (resposta.ok && resultado.ok) router.refresh();
      else setErro(resultado.erro ?? "Não foi possível emitir a fatura Stripe de teste.");
    } catch {
      setErro("Não foi possível emitir a fatura Stripe de teste.");
    } finally {
      setEnviando(false);
    }
  }

  if (fatura?.link?.startsWith("https://invoice.stripe.com/")) {
    return (
      <div className="grid gap-1">
        <a href={fatura.link} target="_blank" rel="noreferrer" className="underline">Ver fatura Stripe de teste</a>
        {fatura.status === "paga" && <span>Pagamento simulado confirmado</span>}
        {fatura.status === "falha_pagamento" && <span>Falha de pagamento simulada</span>}
      </div>
    );
  }
  if (!emitir) return <span>—</span>;
  return (
    <div className="grid gap-1">
      <button type="button" className="text-left underline" disabled={enviando} onClick={emitirFatura}>
        {enviando ? "Emitindo teste…" : fatura ? "Retomar emissão de teste" : "Emitir teste Stripe"}
      </button>
      {erro && <span role="alert" className="text-red-700">{erro}</span>}
    </div>
  );
}
