import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { buscarPropostaPublica } from "@/lib/arato/publicacao";
import { adicionaisPropostaArato, nomeAdicionalContratado } from "@/lib/arato/propostas";
import { moedaArato } from "@/lib/arato/apresentacao";
import Aceite from "./formulario";

export const metadata: Metadata = { title: "Proposta Arato", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function PropostaPublica({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const proposta = await buscarPropostaPublica(token);
  if (!proposta) notFound();
  const adicionais = adicionaisPropostaArato.safeParse(proposta.adicionais);
  if (!adicionais.success) notFound();
  return (
    <main className="min-h-dvh bg-[#f4f7f3] p-5 text-[#17342e] sm:p-10">
      <div className="mx-auto grid max-w-xl gap-5 rounded-xl border bg-white p-5 sm:p-8">
        <h1 className="text-3xl font-semibold">Sua proposta do Arato</h1>
        <dl className="grid gap-2 rounded-lg bg-[#f4f7f3] p-4">
          <div className="flex justify-between gap-3"><dt>Plano {proposta.pacote_nome}</dt><dd>{moedaArato.format(Number(proposta.mensalidade))}</dd></div>
          {adicionais.data.map(item => (
            <div key={item.id} className="flex justify-between gap-3"><dt>{nomeAdicionalContratado(item)}</dt><dd>{moedaArato.format(item.mensalidade)}</dd></div>
          ))}
          <div className="flex justify-between gap-3 border-t pt-2 font-semibold"><dt>Mensalidade total</dt><dd>{moedaArato.format(Number(proposta.total_mensal))}</dd></div>
        </dl>
        {proposta.observacoes && <p className="whitespace-pre-wrap wrap-break-word">{proposta.observacoes}</p>}
        {proposta.contrato ? <p className="rounded-md bg-emerald-50 p-4 font-semibold">Aceite registrado. A equipe dará continuidade ao contrato.</p> : <Aceite token={token} />}
      </div>
    </main>
  );
}
