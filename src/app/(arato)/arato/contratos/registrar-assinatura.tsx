"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { esquemaAssinaturaArato, type AssinaturaArato } from "@/lib/arato/contratos";

export default function RegistrarAssinatura({ inicial, cliente, hoje }: {
  inicial: AssinaturaArato;
  cliente: string;
  hoje: string;
}) {
  const router = useRouter();
  const { register, handleSubmit, formState, setError } = useForm({
    defaultValues: inicial, resolver: zodResolver(esquemaAssinaturaArato),
  });
  function fechar() {
    router.replace("/arato/contratos", { scroll: false });
  }
  async function salvar(dados: AssinaturaArato) {
    try {
      const resposta = await fetch("/api/arato/contratos/assinatura", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dados),
      });
      const resultado = await resposta.json();
      if (!resposta.ok || !resultado.ok) {
        setError("root", { message: resultado.erro ?? "Não foi possível registrar a assinatura." });
        return;
      }
      router.replace(`/arato/contratos?rascunho=${resultado.id}`);
      router.refresh();
    } catch {
      setError("root", { message: "Não foi possível registrar a assinatura. Tente novamente." });
    }
  }
  return (
    <Dialog open onOpenChange={aberto => { if (!aberto && !formState.isSubmitting) fechar(); }}>
      <DialogContent className="w-[calc(100%-2rem)]">
        <DialogHeader>
          <DialogTitle>Registrar assinatura concluída</DialogTitle>
          <DialogDescription>{cliente}</DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={handleSubmit(salvar, () => setError("root", { message: "Informe a data e a referência da assinatura." }))}>
          <p>Use esta opção quando o contrato já tiver sido assinado. A minuta ficará disponível para consulta.</p>
          <label className="grid gap-1 font-medium">
            Data da assinatura
            <input type="date" max={hoje} required className="rounded-md border px-3 py-2" {...register("assinado_em")} />
          </label>
          <label className="grid gap-1 font-medium">
            Referência do documento assinado
            <textarea rows={3} required maxLength={500} className="rounded-md border px-3 py-2" {...register("referencia_assinatura")} />
          </label>
          {formState.errors.root?.message && <p role="alert" className="text-red-700">{formState.errors.root.message}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={fechar} disabled={formState.isSubmitting}>Voltar</Button>
            <Button type="submit" disabled={formState.isSubmitting}>{formState.isSubmitting ? "Registrando…" : "Registrar assinatura"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
