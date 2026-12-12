"use client";

import { useState } from "react";
import type { AcompanhamentoArato } from "@/lib/arato/acompanhamento";

export default function FormularioAcompanhamento({ inicial, equipe }: {
  inicial: AcompanhamentoArato; equipe: { id: string; nome: string }[];
}) {
  const [versao, setVersao] = useState(inicial.versao);
  const [salvando, setSalvando] = useState(false);
  const [mensagem, setMensagem] = useState("");
  const [erro, setErro] = useState("");
  const campo = "min-h-10 rounded-md border border-[#cad9e7] bg-white px-3 py-2";
  const responsavelInativo = Boolean(inicial.responsavel_id && !equipe.some(membro => membro.id === inicial.responsavel_id));

  async function salvar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const dados = Object.fromEntries(new FormData(evento.currentTarget));
    setSalvando(true); setMensagem(""); setErro("");
    try {
      const resposta = await fetch("/api/arato/crm/acompanhamento", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...dados, id: inicial.id, versao }),
      });
      const resultado = await resposta.json();
      if (!resposta.ok || !resultado.ok) {
        setErro(resultado.erro ?? "Não foi possível salvar o acompanhamento.");
        return;
      }
      setVersao(resultado.versao);
      setMensagem("Acompanhamento salvo.");
    } catch {
      setErro("Não foi possível confirmar o salvamento.");
    } finally { setSalvando(false); }
  }

  return (
    <form onSubmit={salvar} className="mt-6 rounded-xl border border-[#dce6ef] bg-white p-5">
      <fieldset disabled={salvando} className="grid gap-4">
        <legend className="mb-3 text-lg font-semibold">Acompanhamento comercial</legend>
        <label className="grid gap-1 text-sm">Responsável
          <select name="responsavel_id" defaultValue={responsavelInativo ? "inativo" : inicial.responsavel_id} className={campo}>
            <option value="">Sem responsável</option>
            {responsavelInativo && <option value="inativo">Responsável inativo · escolha outro</option>}
            {equipe.map(membro => <option key={membro.id} value={membro.id}>{membro.nome}</option>)}
          </select>
        </label>
        <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
          <label className="grid gap-1 text-sm">Próxima ação
            <input name="proxima_acao" maxLength={160} defaultValue={inicial.proxima_acao} placeholder="Ex.: ligar para confirmar a demonstração" className={campo} />
          </label>
          <label className="grid gap-1 text-sm">Data da próxima ação
            <input name="proxima_acao_em" type="date" defaultValue={inicial.proxima_acao_em} className={campo} />
          </label>
        </div>
        <label className="grid gap-1 text-sm">Notas comerciais
          <textarea name="notas_comerciais" rows={5} maxLength={2000} defaultValue={inicial.notas_comerciais} className={campo} />
        </label>
        <button className="justify-self-start rounded-md bg-[#194b76] px-4 py-2 text-sm text-white" type="submit">{salvando ? "Salvando…" : "Salvar acompanhamento"}</button>
      </fieldset>
      {mensagem && <p role="status" className="mt-3 text-sm">{mensagem}</p>}
      {erro && <p role="alert" className="mt-3 text-sm text-red-700">{erro}</p>}
    </form>
  );
}
