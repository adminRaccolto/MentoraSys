"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { TemaDemonstracao } from "@/lib/arato/demonstracao";

export function EditorVideo({ tema, nome, atual }: { tema: TemaDemonstracao; nome: string; atual: string }) {
  const router = useRouter();
  const [url, setUrl] = useState(atual);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");

  async function salvar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setOcupado(true);
    setErro("");
    try {
      const resposta = await fetch("/api/arato/crm/videos", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tema, url: url.trim() }),
      });
      if (!resposta.ok) {
        const retorno = await resposta.json().catch(() => null);
        setErro(retorno?.erro ?? "Não foi possível salvar este vídeo.");
        return;
      }
      router.refresh();
    } catch {
      setErro("Falha de conexão. Tente novamente.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <form onSubmit={salvar} className="space-y-2 rounded-xl border border-[#dce6ef] bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={"url-" + tema} className="font-semibold">{nome}</label>
        <span className="rounded-full bg-[#edf4fb] px-2.5 py-1 text-xs font-medium text-[#194b76]">
          {atual ? "Disponível" : "Aguardando gravação"}
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        <input id={"url-" + tema} type="url" placeholder="https://…" maxLength={1000}
          className="min-w-36 flex-1 rounded-lg border border-[#c8d8e6] px-3 py-2 text-sm" disabled={ocupado}
          value={url} onChange={evento => setUrl(evento.target.value)} />
        <button type="submit" disabled={ocupado || url.trim() === atual}
          className="rounded-lg bg-[#194b76] px-3 py-2 text-sm font-medium text-white disabled:opacity-50">
          {ocupado ? "Salvando…" : atual && !url.trim() ? "Remover do catálogo" : "Salvar link"}
        </button>
      </div>
      {erro && <p role="alert" className="text-sm text-red-800">{erro}</p>}
    </form>
  );
}
