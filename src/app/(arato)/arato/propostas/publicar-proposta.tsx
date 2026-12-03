"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export default function PublicarProposta({ id, versao, destinatario, emailInicial, linkSalvo, publicada }: {
  id: string; versao: string; destinatario: string; emailInicial: string; linkSalvo: string | null; publicada: boolean;
}) {
  const router = useRouter();
  const [link, setLink] = useState(linkSalvo);
  const [aviso, setAviso] = useState("");
  const [atualizando, setAtualizando] = useState(false);
  const { register, handleSubmit, setError, clearErrors, formState } = useForm<{ email: string }>({ defaultValues: { email: emailInicial } });

  async function enviar(metodo: "POST" | "DELETE", email = "") {
    setAtualizando(true);
    clearErrors("root");
    try {
      const resposta = await fetch("/api/arato/propostas/publicacao", {
        method: metodo, headers: { "Content-Type": "application/json" },
        body: JSON.stringify(metodo === "POST" ? { id, versao, email, canal: email ? "EMAIL" : "LINK" } : { id, versao }),
      });
      const dados = await resposta.json();
      if (!resposta.ok || !dados.ok) {
        setError("root", { message: dados.erro ?? "A publicação não pôde ser atualizada." });
        return;
      }
      setLink(dados.link ?? null);
      setAviso(metodo === "DELETE" ? "Link encerrado." : dados.enviada ? "Proposta enviada por e-mail." : "Link disponível para compartilhar.");
      router.refresh();
    } catch {
      setError("root", { message: "A publicação não pôde ser atualizada. Tente novamente." });
    } finally { setAtualizando(false); }
  }

  return (
    <Dialog open onOpenChange={aberto => { if (!aberto) router.replace("/arato/propostas"); }}>
      <DialogContent className="w-[calc(100%-2rem)]">
        <DialogHeader><DialogTitle>Publicar proposta</DialogTitle><DialogDescription>{destinatario}</DialogDescription></DialogHeader>
        <p>O link vale por sete dias. O cliente verá os valores, os adicionais e as observações da proposta.</p>
        <form className="grid gap-3" onSubmit={handleSubmit(({ email }) => enviar("POST", email))}>
          <label className="grid gap-1">E-mail do cliente<input type="email" className="rounded-md border px-3 py-2" {...register("email")} /></label>
          <Button disabled={atualizando || formState.isSubmitting} type="submit">Gerar link e enviar se houver e-mail</Button>
        </form>
        {link && (
          <div className="grid gap-2 rounded-md bg-[#f4f7f3] p-3">
            <label className="grid gap-1">Link da proposta<input readOnly value={link} onFocus={e => e.currentTarget.select()} className="min-w-0 rounded-md border px-2 py-1" /></label>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={async () => {
                try { await navigator.clipboard.writeText(link); setAviso("Link copiado."); }
                catch { setAviso("Selecione o endereço para copiar o link."); }
              }}>Copiar link</Button>
            </div>
          </div>
        )}
        {publicada && <Button type="button" variant="ghost" disabled={atualizando} onClick={() => void enviar("DELETE")}>Encerrar publicação</Button>}
        {aviso && <p role="status">{aviso}</p>}
        {formState.errors.root?.message && <p role="alert" className="text-red-700">{formState.errors.root.message}</p>}
        <DialogFooter><Button variant="outline" type="button" onClick={() => router.replace("/arato/propostas")}>Fechar</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
