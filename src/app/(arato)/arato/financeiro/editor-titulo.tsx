"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { esquemaTituloArato, type TituloArato } from "@/lib/arato/financeiro";

const campo = "w-full rounded-md border border-[#cedbd1] bg-white px-3 py-2";
const rotulo = "grid gap-1 font-medium";

export default function EditorTitulo({ inicial, hoje, mensalidade = false }: { inicial: TituloArato; hoje: string; mensalidade?: boolean }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(true);
  const { register, control, handleSubmit, formState, setError } = useForm({
    defaultValues: inicial,
    resolver: zodResolver(esquemaTituloArato),
  });
  const tipo = useWatch({ control, name: "tipo" });

  function fechar() {
    setAberto(false);
    router.replace(`/arato/financeiro?tipo=${tipo}`, { scroll: false });
  }

  async function salvar(valores: TituloArato) {
    try {
      const resposta = await fetch("/api/arato/financeiro", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(valores),
      });
      const resultado = await resposta.json();
      if (!resposta.ok || !resultado.ok) {
        setError("root", { message: resultado.erro ?? "Não foi possível salvar o lançamento." });
        return;
      }
      fechar();
      router.refresh();
    } catch {
      setError("root", { message: "Não foi possível salvar o lançamento. Tente novamente." });
    }
  }

  return (
    <Dialog open={aberto} onOpenChange={valor => { if (!valor && !formState.isSubmitting) fechar(); }}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{inicial.versao ? "Editar lançamento" : "Novo lançamento"}</DialogTitle>
          <DialogDescription>Registre o valor e acompanhe sua situação no financeiro do Arato.</DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={handleSubmit(salvar, () => setError("root", { message: "Confira a descrição, o valor e as datas do lançamento." }))}>
          <div className={rotulo}>
            <label htmlFor="arato-titulo-tipo">Tipo</label>
            {mensalidade ? (
              <input id="arato-titulo-tipo" className={campo} value="A receber · Mensalidade de contrato" readOnly />
            ) : (
              <select id="arato-titulo-tipo" className={campo} {...register("tipo")}>
                <option value="RECEBER">A receber</option>
                <option value="PAGAR">A pagar</option>
              </select>
            )}
          </div>
          <label className={rotulo}>
            Descrição
            <input className={campo} readOnly={mensalidade} required maxLength={150} {...register("descricao")} />
          </label>
          <label className={rotulo}>
            {tipo === "RECEBER" ? "Cliente" : "Fornecedor"}
            <input className={campo} readOnly={mensalidade} required maxLength={150} {...register("contraparte")} />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={rotulo}>
              Valor (R$)
              <input className={campo} type="number" inputMode="decimal" step="0.01" min="0.01" max="100000000"
                readOnly={mensalidade} required {...register("valor", { valueAsNumber: true })} />
            </label>
            <label className={rotulo}>
              Vencimento
              <input className={campo} required type="date" {...register("vencimento")} />
            </label>
          </div>
          <label className={rotulo}>
            {tipo === "RECEBER" ? "Data do recebimento" : "Data do pagamento"}
            <input className={campo} type="date" max={hoje} {...register("baixado_em")} />
            <span className="font-normal text-[#435b52]">Deixe em branco enquanto estiver em aberto.</span>
          </label>
          <label className={rotulo}>
            Observações
            <textarea className={campo} rows={2} maxLength={2000} {...register("observacoes")} />
          </label>
          {formState.errors.root?.message && <p className="text-red-700" role="alert">{formState.errors.root.message}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={fechar} disabled={formState.isSubmitting}>Fechar</Button>
            <Button type="submit" disabled={formState.isSubmitting}>{formState.isSubmitting ? "Salvando…" : "Salvar lançamento"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
