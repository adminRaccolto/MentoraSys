"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export default function EmitirCobranca({ id }: { id: string }) {
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  async function emitir() {
    setEnviando(true); setErro("");
    try {
      const resposta = await fetch("/api/arato/faturamento/emitir", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }),
      });
      const resultado = await resposta.json();
      if (!resposta.ok || !resultado.ok) setErro(resultado.erro ?? "A cobrança não foi confirmada.");
      else router.refresh();
    } catch { setErro("O Asaas não confirmou a cobrança."); }
    finally { setEnviando(false); }
  }
  return <>
    <Button type="button" size="sm" variant="outline" disabled={enviando} onClick={() => void emitir()}>{enviando ? "Emitindo…" : "Emitir Pix"}</Button>
    {erro && <p role="alert" className="mt-1 max-w-56 text-sm text-red-700">{erro}</p>}
  </>;
}
