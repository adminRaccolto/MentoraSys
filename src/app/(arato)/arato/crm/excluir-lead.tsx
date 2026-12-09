"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export function ExcluirLead({ id, nome }: { id: string; nome: string }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const [erro, setErro] = useState("");

  async function excluir() {
    setExcluindo(true);
    setErro("");
    try {
      const resposta = await fetch("/api/arato/crm/oportunidades", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (resposta.ok) {
        setAberto(false);
        router.refresh();
        return;
      }
      const mensagem = await resposta.json().catch(() => null);
      setErro(typeof mensagem?.erro === "string" ? mensagem.erro : "Não foi possível excluir o lead.");
    } catch {
      setErro("Falha de conexão. Tente novamente.");
    }
    setExcluindo(false);
  }

  return (
    <Dialog open={aberto} onOpenChange={valor => {
      if (!excluindo) {
        setErro("");
        setAberto(valor);
      }
    }}>
      <DialogTrigger disabled={excluindo} aria-label={`Excluir lead ${nome}`}
        className="text-red-700 underline underline-offset-2 hover:text-red-900 disabled:opacity-60">
        Excluir lead
      </DialogTrigger>
      <DialogContent showCloseButton={false} className="w-[92vw] max-w-md whitespace-normal">
        <DialogHeader>
          <DialogTitle>Excluir lead?</DialogTitle>
          <DialogDescription className="wrap-anywhere">
            O lead <strong>{nome}</strong> e os agendamentos e acessos ao vídeo vinculados serão removidos do CRM.
          </DialogDescription>
        </DialogHeader>
        {erro && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-red-800">{erro}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={excluindo} onClick={() => setAberto(false)}>Cancelar</Button>
          <Button type="button" variant="destructive" disabled={excluindo} onClick={excluir}>
            {excluindo ? "Excluindo…" : "Confirmar exclusão"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
