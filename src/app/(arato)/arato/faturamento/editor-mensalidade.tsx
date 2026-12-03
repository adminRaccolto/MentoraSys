"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { esquemaMensalidadeArato, type MensalidadeArato } from "@/lib/arato/faturamento";

export default function EditorMensalidade({ inicial, cliente, valor }: {
  inicial: MensalidadeArato;
  cliente: string;
  valor: string;
}) {
  const router = useRouter();
  const { register, handleSubmit, formState, setError } = useForm({
    defaultValues: inicial, resolver: zodResolver(esquemaMensalidadeArato),
  });
  function fechar() {
    router.replace("/arato/faturamento", { scroll: false });
  }
  async function salvar(dados: MensalidadeArato) {
    try {
      const resposta = await fetch("/api/arato/faturamento", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dados),
      });
      const resultado = await resposta.json();
      if (!resposta.ok || !resultado.ok) {
        setError("root", { message: resultado.erro ?? "Não foi possível lançar a mensalidade." });
        return;
      }
      router.replace(`/arato/financeiro?tipo=RECEBER&editar=${resultado.id}`);
      router.refresh();
    } catch {
      setError("root", { message: "Não foi possível lançar a mensalidade. Tente novamente." });
    }
  }
  return (
    <Dialog open onOpenChange={aberto => { if (!aberto && !formState.isSubmitting) fechar(); }}>
      <DialogContent className="w-[calc(100%-2rem)]">
        <DialogHeader>
          <DialogTitle>Lançar mensalidade</DialogTitle>
          <DialogDescription>{cliente}</DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={handleSubmit(salvar, () => setError("root", { message: "Confira a competência e o vencimento." }))}>
          <p className="flex justify-between gap-3 rounded-md bg-[#eaf1eb] p-3 font-semibold"><span>Valor contratado</span><span>{valor}</span></p>
          <label className="grid gap-1 font-medium">
            Competência
            <input type="month" placeholder="AAAA-MM" pattern="[0-9]{4}-(0[1-9]|1[0-2])" required className="rounded-md border px-3 py-2" {...register("competencia")} />
          </label>
          <label className="grid gap-1 font-medium">
            Vencimento
            <input type="date" required className="rounded-md border px-3 py-2" {...register("vencimento")} />
          </label>
          {formState.errors.root?.message && <p role="alert" className="text-red-700">{formState.errors.root.message}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={fechar} disabled={formState.isSubmitting}>Voltar</Button>
            <Button type="submit" disabled={formState.isSubmitting}>{formState.isSubmitting ? "Lançando…" : "Lançar em Contas a Receber"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
