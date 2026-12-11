"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const situacoes: Record<string, string> = {
  emissao_pendente: "Emissão pendente",
  aguardando_pagamento: "Aguardando pagamento",
  falha_pagamento: "Falha no pagamento",
  paga: "Pagamento confirmado",
  revisar_pagamento: "Revisar estorno ou contestação",
  cancelada: "Fatura cancelada",
};

export default function CobrancaStripe({ titulo, link, status, enviado, emitir }: {
  titulo: string; link: string | null; status: string | null; enviado: boolean; emitir: boolean;
}) {
  const router = useRouter();
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");

  async function enviar() {
    setOcupado(true);
    setErro("");
    try {
      const resposta = await fetch("/api/arato/faturamento/stripe", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ titulo_id: titulo }),
      });
      const resultado = await resposta.json();
      if (!resposta.ok || !resultado.ok) setErro(resultado.erro ?? "A Stripe não confirmou a operação.");
      router.refresh();
    } catch {
      setErro("Confira o estado da mensalidade antes de tentar de novo.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="grid gap-1">
      {link?.startsWith("https://invoice.stripe.com/") && (
        <a href={link} target="_blank" rel="noreferrer" className="underline">Abrir cobrança Stripe</a>
      )}
      {status && <span>{situacoes[status] ?? status}</span>}
      {emitir && !enviado && status !== "cancelada" && status !== "revisar_pagamento" && (
        <button type="button" disabled={ocupado} onClick={() => void enviar()} className="text-left font-medium underline">
          {ocupado ? "Enviando à Stripe…" : status ? "Retomar envio Stripe" : "Emitir e enviar cobrança Stripe"}
        </button>
      )}
      {erro && <span role="alert" className="text-red-700">{erro}</span>}
    </div>
  );
}
