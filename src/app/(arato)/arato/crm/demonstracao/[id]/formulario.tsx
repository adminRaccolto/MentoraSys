"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  modalidadesDemonstracao, nomesModalidadesDemonstracao,
  type ModalidadeDemonstracao,
} from "@/lib/arato/demonstracao";

type Dados = {
  versao: string | null;
  contato: boolean;
  data: string;
  hora: string;
  modalidade: ModalidadeDemonstracao;
  duracao: number;
  implantador: string;
  telefoneImplantador: string;
  linkReuniao: string;
};

const campo = "w-full rounded-lg border border-[#c8d8e6] bg-white px-3 py-2 text-sm";

export function FormularioDemonstracao({ id, inicial }: { id: string; inicial: Dados }) {
  const router = useRouter();
  const [modalidade, setModalidade] = useState(inicial.modalidade);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const [status, setStatus] = useState("");

  async function executar(dados: object, mensagem: string) {
    setOcupado(true);
    setErro("");
    setStatus("");
    try {
      const resposta = await fetch("/api/arato/crm/demonstracao", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...dados }),
      });
      if (!resposta.ok) {
        const retorno = await resposta.json().catch(() => null);
        setErro(retorno?.erro ?? "Não foi possível atualizar a demonstração.");
        if (resposta.status === 409) router.refresh();
        return;
      }
      setStatus(mensagem);
      router.refresh();
    } catch {
      setErro("Falha de conexão. Tente novamente.");
    } finally {
      setOcupado(false);
    }
  }

  async function agendar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const dados = new FormData(evento.currentTarget);
    await executar({
      acao: "AGENDAR", versao: inicial.versao, modalidade,
      data: dados.get("data"), hora: dados.get("hora"), duracao: Number(dados.get("duracao")),
      implantador: dados.get("implantador") ?? "",
      telefoneImplantador: dados.get("telefoneImplantador") ?? "",
      linkReuniao: dados.get("linkReuniao") ?? "",
    }, "Agendamento salvo.");
  }

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-[#dce6ef] p-4">
        <h2 className="font-semibold">Primeiro contato</h2>
        {inicial.contato ? <p className="mt-2 text-sm text-[#496278]">Contato registrado.</p> : (
          <button type="button" disabled={ocupado} onClick={() => void executar({ acao: "CONTATO" }, "Contato registrado.")}
            className="mt-2 rounded-lg border border-[#c8d8e6] px-3 py-2 text-sm font-medium disabled:opacity-50">
            Registrar primeiro contato
          </button>
        )}
      </section>
      <form onSubmit={agendar} className="rounded-xl border border-[#dce6ef] p-4">
        <fieldset disabled={ocupado} className="space-y-4 disabled:opacity-60">
          <legend className="mb-2 font-semibold">Agendamento</legend>
          <label className="grid gap-1 text-sm">
            Modalidade
            <select className={campo} name="modalidade" value={modalidade}
              onChange={evento => setModalidade(evento.target.value as ModalidadeDemonstracao)}>
              {modalidadesDemonstracao.map(item => <option key={item} value={item}>{nomesModalidadesDemonstracao[item]}</option>)}
            </select>
          </label>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="grid gap-1 text-sm">Data<input name="data" type="date" required defaultValue={inicial.data} className={campo} /></label>
            <label className="grid gap-1 text-sm">Horário de Cuiabá<input name="hora" type="time" required defaultValue={inicial.hora} className={campo} /></label>
            <label className="grid gap-1 text-sm">Duração em minutos<input name="duracao" type="number" min={15} max={120} required defaultValue={inicial.duracao} className={campo} /></label>
          </div>
          {modalidade === "HUMANA" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-sm">Implantador<input name="implantador" required maxLength={150} defaultValue={inicial.implantador} className={campo} /></label>
              <label className="grid gap-1 text-sm">WhatsApp do implantador<input name="telefoneImplantador" type="tel" maxLength={32} defaultValue={inicial.telefoneImplantador} className={campo} /></label>
              <label className="grid gap-1 text-sm sm:col-span-2">Link da reunião<input name="linkReuniao" type="url" maxLength={1000} placeholder="https://…" defaultValue={inicial.linkReuniao} className={campo} /></label>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="rounded-lg bg-[#194b76] px-3 py-2 text-sm font-medium text-white">Salvar agendamento</button>
            {inicial.data && (
              <button type="button" onClick={() => void executar({ acao: "CANCELAR", versao: inicial.versao }, "Agendamento cancelado.")}
                className="rounded-lg border border-[#c8d8e6] px-3 py-2 text-sm font-medium">
                Cancelar agendamento
              </button>
            )}
          </div>
        </fieldset>
        <p role="status" className="mt-2 text-sm text-[#496278]">{ocupado ? "Salvando…" : status}</p>
        {erro && <p role="alert" className="mt-2 text-sm text-red-800">{erro}</p>}
      </form>
    </div>
  );
}
