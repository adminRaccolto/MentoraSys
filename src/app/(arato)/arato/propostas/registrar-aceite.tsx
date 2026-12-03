"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { esquemaAceiteArato, type AceiteArato } from "@/lib/arato/contratos";

export default function RegistrarAceite({ inicial, cliente, resumo, hoje }: {
  inicial: AceiteArato;
  cliente: string;
  resumo: string;
  hoje: string;
}) {
  const router = useRouter();
  const { register, handleSubmit, setError, formState } = useForm({
    defaultValues: inicial,
    resolver: zodResolver(esquemaAceiteArato),
  });

  async function salvar(dados: AceiteArato) {
    try {
      const resposta = await fetch("/api/arato/contratos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dados),
      });
      const resultado = await resposta.json();
      if (!resposta.ok || !resultado.ok) {
        setError("root", { message: resultado.erro ?? "Não foi possível registrar o aceite." });
        return;
      }
      router.replace(`/arato/contratos?rascunho=${resultado.id}`);
    } catch {
      setError("root", { message: "Não foi possível registrar o aceite. Tente novamente." });
    }
  }

  function fechar() {
    router.replace("/arato/propostas", { scroll: false });
  }

  return (
    <Dialog open onOpenChange={aberto => { if (!aberto && !formState.isSubmitting) fechar(); }}>
      <DialogContent className="w-[calc(100%-2rem)]">
        <DialogHeader>
          <DialogTitle>Registrar aceite recebido</DialogTitle>
          <DialogDescription>{cliente} · {resumo}</DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={handleSubmit(salvar)}>
          <p>Registre o aceite já dado pelo cliente. Os valores da proposta serão preservados no rascunho de contrato.</p>
          <label className="grid gap-1 font-medium">
            Data do aceite
            <input type="date" max={hoje} required className="rounded-md border px-3 py-2" {...register("data_aceite")} />
          </label>
          <label className="grid gap-1 font-medium">
            Canal e referência do aceite
            <textarea rows={3} required maxLength={500} placeholder="Ex.: e-mail de confirmação recebido em 03/12"
              className="rounded-md border px-3 py-2" {...register("referencia_aceite")} />
            {formState.errors.referencia_aceite && <span className="text-red-700">Informe a referência do aceite recebido.</span>}
          </label>
          {formState.errors.root?.message && <p role="alert" className="text-red-700">{formState.errors.root.message}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={fechar} disabled={formState.isSubmitting}>Voltar</Button>
            <Button type="submit" disabled={formState.isSubmitting}>
              {formState.isSubmitting ? "Registrando…" : "Registrar aceite e gerar rascunho"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
