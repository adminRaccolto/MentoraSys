"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type DragEvent } from "react";
import { nomesFasesCrmArato, type FaseCrmArato } from "@/lib/arato/fases-crm";
import { acaoOportunidade } from "./acao-oportunidade";
import { EditarFase } from "./editar-fase";
import { ExcluirLead } from "./excluir-lead";
import { moverFase } from "./mover-fase";
import { EtiquetaOrigem, type OrigemCrm } from "./origens";

type Cartao = {
  id: string;
  nome: string;
  fazenda: string | null;
  email: string | null;
  telefone: string | null;
  interesse: string;
  data: string;
  origem: OrigemCrm;
  conta: string | null;
  responsavel: string | null;
  acao: string | null;
  prazo: string | null;
};

export type ColunaCrm = {
  fase: FaseCrmArato;
  total: number;
  href: string;
  cartoes: Cartao[];
};

const cores: Record<FaseCrmArato, string> = {
  LEAD_RECEBIDO: "border-t-[#4181b8]",
  DEMONSTRACAO: "border-t-[#367f87]",
  PROPOSTA: "border-t-[#7367a9]",
  CONTRATO: "border-t-[#9c6d94]",
  KICK_OFF: "border-t-[#a57434]",
  IMPLANTACAO: "border-t-[#4b8758]",
};

export function QuadroCrm({ colunas }: { colunas: ColunaCrm[] }) {
  const router = useRouter();
  const atual = useRef<{ id: string; fase: FaseCrmArato } | null>(null);
  const [destino, setDestino] = useState<FaseCrmArato | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  function podeReceber(fase: FaseCrmArato) {
    return atual.current && atual.current.fase !== fase && fase !== "IMPLANTACAO" && !salvando;
  }

  function iniciar(event: DragEvent, id: string, fase: FaseCrmArato) {
    if (salvando || fase === "IMPLANTACAO" || (event.target instanceof HTMLElement && event.target.closest("select, button, a"))) {
      event.preventDefault();
      return;
    }
    atual.current = { id, fase };
    event.dataTransfer.setData("application/x-gestao-arato", id);
    event.dataTransfer.effectAllowed = "move";
    setErro("");
  }

  function manterSobre(event: DragEvent, fase: FaseCrmArato) {
    if (!podeReceber(fase)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    setDestino(fase);
  }

  function encerrarArraste() {
    atual.current = null;
    setDestino(null);
  }

  async function soltar(event: DragEvent, fase: FaseCrmArato) {
    event.preventDefault();
    const card = podeReceber(fase) ? atual.current : null;
    if (!card || event.dataTransfer.getData("application/x-gestao-arato") !== card.id) return;
    encerrarArraste();
    setSalvando(true);
    const resultado = await moverFase(card.id, card.fase, fase);
    if (!resultado.ok) setErro(resultado.mensagem);
    if (resultado.ok || resultado.conflito) router.refresh();
    setSalvando(false);
  }

  return (
    <>
      {erro && <p role="alert" className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{erro}</p>}
      <p role="status" className="sr-only">{salvando ? "Salvando a fase da oportunidade…" : ""}</p>
      <div role="region" tabIndex={0} aria-label="Quadro de oportunidades por fase"
        className="grid auto-cols-[minmax(15rem,1fr)] grid-flow-col items-stretch gap-3 overflow-x-auto pb-3 focus-visible:outline-2 focus-visible:outline-[#216a9e]">
        {colunas.map(coluna => (
          <section key={coluna.fase} aria-labelledby={`coluna-${coluna.fase}`}
            data-fase={coluna.fase}
            onDragOver={event => manterSobre(event, coluna.fase)}
            onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget instanceof Node ? event.relatedTarget : null)) setDestino(null); }}
            onDrop={event => void soltar(event, coluna.fase)}
            className={`min-h-60 min-w-0 rounded-xl border border-t-[3px] border-[#dce6ef] px-3 py-3 ${cores[coluna.fase]} ${destino === coluna.fase ? "bg-[#e6f1fd]" : "bg-[#f4f8fc]"}`}>
            <header className="flex items-center justify-between gap-2">
              <h2 id={`coluna-${coluna.fase}`} className="text-sm font-bold text-[#143b61]">{nomesFasesCrmArato[coluna.fase]}</h2>
              <span className="rounded-full bg-[#e3edf7] px-2 py-0.5 text-xs font-semibold text-[#264d70] tabular-nums">{coluna.total}</span>
            </header>
            <ul className="mt-3 space-y-2.5">
              {coluna.cartoes.map(card => {
                const acao = acaoOportunidade(card.id, coluna.fase, card.conta);
                return (
                  <li key={card.id} draggable={!salvando && coluna.fase !== "IMPLANTACAO"}
                    onDragStart={event => iniciar(event, card.id, coluna.fase)} onDragEnd={encerrarArraste}
                    className="space-y-2 rounded-xl border border-[#d7e4ef] bg-white p-3 text-sm shadow-sm [&[draggable=true]]:cursor-grab">
                    <div>
                      <p className="font-semibold text-[#123a61] wrap-anywhere">{card.nome}</p>
                      {card.fazenda && <p className="text-[#496278] wrap-anywhere">{card.fazenda}</p>}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <EtiquetaOrigem origem={card.origem} />
                      <span className="text-xs text-[#496278]">{card.data}</span>
                    </div>
                    <p className="text-xs text-[#496278]">{card.interesse}</p>
                    {(card.email || card.telefone) && (
                      <div className="text-xs text-[#244f75]">
                        {card.email && <a href={`mailto:${card.email}`} className="block wrap-anywhere hover:underline">{card.email}</a>}
                        {card.telefone && <a href={`tel:${card.telefone}`} className="block hover:underline">{card.telefone}</a>}
                      </div>
                    )}
                    <div className="text-xs text-[#496278]">
                      <Link href={`/arato/crm/acompanhamento/${card.id}`} className="block font-medium underline">{card.acao ?? "Definir próxima ação"}</Link>
                      <span>{[card.responsavel ?? "Sem responsável", card.prazo].filter(Boolean).join(" · ")}</span>
                    </div>
                    {coluna.fase !== "IMPLANTACAO" && <EditarFase id={card.id} fase={coluna.fase} nome={card.nome} />}
                    <div className="flex flex-wrap gap-2 text-xs font-medium text-[#174f7d]">
                      <Link href={acao.href} className="underline underline-offset-2">{acao.nome}</Link>
                      <Link href={`/arato/crm/demonstracao/${card.id}`} className="underline underline-offset-2">Demonstração</Link>
                      <ExcluirLead id={card.id} nome={card.nome} />
                    </div>
                  </li>
                );
              })}
            </ul>
            {coluna.cartoes.length === 0 && (
              <p className="mt-3 rounded-lg border border-dashed border-[#cbd8e5] p-3 text-xs text-[#496278]">Nenhuma oportunidade nesta fase.</p>
            )}
            {coluna.total > coluna.cartoes.length && (
              <Link href={coluna.href} className="mt-3 inline-block text-sm font-medium text-[#174f7d] underline underline-offset-2">
                Ver todas ({coluna.total})
              </Link>
            )}
          </section>
        ))}
      </div>
    </>
  );
}
