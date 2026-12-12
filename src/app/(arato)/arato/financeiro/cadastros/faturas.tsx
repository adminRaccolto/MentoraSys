"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatarDataArato, moedaArato } from "@/lib/arato/apresentacao";

type Fatura = {
  id: string; cartao: string; competencia: string; fecha: string; vence: string; titulo: string | null; paga: boolean;
  compras: { id: string; descricao: string; contraparte: string; valor: number; data_compra: string | null; parcela_numero: number | null; parcelas_total: number | null }[];
};

export default function FaturasCartao({ faturas, hoje }: { faturas: Fatura[]; hoje: string }) {
  const router = useRouter();
  const [enviando, setEnviando] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  async function fechar(id: string) {
    setEnviando(id); setErro("");
    try {
      const resposta = await fetch("/api/arato/financeiro/faturas", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }),
      });
      const resultado = await resposta.json();
      if (!resposta.ok || !resultado.ok) setErro(resultado.erro ?? "Não foi possível fechar a fatura.");
      else router.refresh();
    } catch { setErro("Não foi possível confirmar o fechamento."); }
    finally { setEnviando(null); }
  }
  return (
    <section className="mt-6 grid gap-3">
      <h2 className="text-lg font-semibold">Faturas de cartão</h2>
      {erro && <p role="alert" className="text-sm text-red-700">{erro}</p>}
      {!faturas.length && <p className="text-sm">Registre uma compra com forma de pagamento cartão de crédito para gerar a primeira fatura.</p>}
      {faturas.map(fatura => (
        <details key={fatura.id} className="rounded-xl border bg-white p-4">
          <summary className="cursor-pointer font-medium">{fatura.cartao} · {fatura.competencia} · {moedaArato.format(fatura.compras.reduce((total, compra) => total + compra.valor, 0))} · {fatura.paga ? "Paga" : fatura.titulo ? "Fechada" : "Aberta"}</summary>
          <p className="mt-2 text-sm">Fechamento {formatarDataArato(fatura.fecha)} · Vencimento {formatarDataArato(fatura.vence)}</p>
          <ul className="mt-3 divide-y">
            {fatura.compras.map(compra => <li key={compra.id} className="flex justify-between gap-2 py-2 text-sm">
              <span>{compra.descricao} · {compra.contraparte}{compra.data_compra && ` · ${formatarDataArato(compra.data_compra)}`}{compra.parcela_numero && ` · ${compra.parcela_numero}/${compra.parcelas_total}`}</span>
              <strong>{moedaArato.format(compra.valor)}</strong>
            </li>)}
          </ul>
          {fatura.titulo ? <Link href={`/arato/financeiro?tipo=PAGAR&${fatura.paga ? "editar" : "baixa"}=${fatura.titulo}`} className="mt-3 inline-block text-sm underline">{fatura.paga ? "Ver lançamento" : "Registrar pagamento da fatura"}</Link>
            : fatura.fecha <= hoje && <button type="button" disabled={Boolean(enviando)} onClick={() => void fechar(fatura.id)} className="mt-3 rounded-md bg-[#234d43] px-3 py-2 text-sm text-white">{enviando === fatura.id ? "Fechando…" : "Fechar e lançar a pagar"}</button>}
        </details>
      ))}
    </section>
  );
}
