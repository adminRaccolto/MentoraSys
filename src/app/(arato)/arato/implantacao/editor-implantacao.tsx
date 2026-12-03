"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { esquemaImplantacaoArato, type ImplantacaoArato } from "@/lib/arato/implantacao";

const campo = "w-full rounded-md border border-[#cedbd1] bg-white px-3 py-2";

export default function EditorImplantacao({ conta, inicial }: { conta: string; inicial: ImplantacaoArato }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(true);
  const { register, control, handleSubmit, setError, formState } = useForm({
    defaultValues: inicial,
    resolver: zodResolver(esquemaImplantacaoArato),
  });
  const { append, remove, fields } = useFieldArray({ control, name: "etapas", keyName: "chaveCampo" });

  function fechar() {
    setAberto(false);
    router.replace("/arato/implantacao", { scroll: false });
  }

  async function salvar(valores: ImplantacaoArato) {
    try {
      const resposta = await fetch("/api/arato/implantacao", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(valores),
      });
      const resultado = await resposta.json();
      if (!resposta.ok || !resultado.ok) {
        setError("root", { message: resultado.erro ?? "Não foi possível salvar a implantação." });
        return;
      }
      fechar();
      router.refresh();
    } catch {
      setError("root", { message: "Não foi possível salvar a implantação. Tente novamente." });
    }
  }

  return (
    <Dialog open={aberto} onOpenChange={valor => { if (!valor && !formState.isSubmitting) fechar(); }}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{inicial.versao ? "Editar implantação" : "Iniciar implantação"}</DialogTitle>
          <DialogDescription>{conta}</DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={handleSubmit(salvar, () => setError("root", { message: "Confira os nomes, responsáveis e prazos das etapas." }))}>
          {fields.length > 0 && (
            <div className="grid gap-3">
              {fields.map((campoEtapa, indice) => (
                <fieldset key={campoEtapa.chaveCampo} className="grid gap-3 rounded-lg border border-[#cedbd1] p-3">
                  <legend className="px-1 font-semibold">Etapa {indice + 1}</legend>
                  <label className="grid gap-1 font-medium">
                    Nome da etapa
                    <input className={campo} maxLength={120} required {...register(`etapas.${indice}.nome`)} />
                    {formState.errors.etapas?.[indice]?.nome && <span className="text-red-700">Informe um nome para a etapa.</span>}
                  </label>
                  <div className="grid items-start gap-3 sm:grid-cols-2">
                    <label className="grid gap-1 font-medium">
                      Responsável
                      <input className={campo} maxLength={120} {...register(`etapas.${indice}.responsavel`)} />
                    </label>
                    <label className="grid gap-1 font-medium">
                      Prazo
                      <input type="date" className={campo} {...register(`etapas.${indice}.prazo`)} />
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="flex items-center gap-2">
                      <input type="checkbox" {...register(`etapas.${indice}.concluida`)} />
                      Etapa concluída
                    </label>
                    <Button type="button" variant="ghost" onClick={() => remove(indice)}>Remover etapa</Button>
                  </div>
                </fieldset>
              ))}
            </div>
          )}
          <Button type="button" variant="outline" className="justify-self-start" disabled={fields.length >= 40}
            onClick={() => append({ id: crypto.randomUUID(), nome: "", responsavel: "", prazo: "", concluida: false })}>
            Adicionar etapa
          </Button>
          <label className="grid gap-1 font-medium">
            Observações
            <textarea className={campo} rows={3} maxLength={2000} {...register("observacoes")} />
          </label>
          {formState.errors.root?.message && <p className="text-red-700" role="alert">{formState.errors.root.message}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={fechar} disabled={formState.isSubmitting}>Fechar</Button>
            <Button type="submit" disabled={formState.isSubmitting}>{formState.isSubmitting ? "Salvando…" : "Salvar implantação"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
