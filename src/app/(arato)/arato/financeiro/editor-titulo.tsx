"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { esquemaTituloArato, formasArato, rotuloFormaArato, type TituloArato } from "@/lib/arato/financeiro";

const campo = "w-full rounded-md border border-[#cedbd1] bg-white px-3 py-2";
const rotulo = "grid gap-1 font-medium";

type Cadastro = { id: string; nome: string; ativo: boolean };

export default function EditorTitulo({ inicial, protegido = false, vencimentoEditavel = false, voltar, fornecedores, contas, cartoes }: {
  inicial: TituloArato; protegido?: boolean; vencimentoEditavel?: boolean; voltar: string;
  fornecedores: Cadastro[]; contas: Cadastro[]; cartoes: Cadastro[];
}) {
  const router = useRouter();
  const [aberto, setAberto] = useState(true);
  const { register, control, handleSubmit, formState, setError, setValue } = useForm({
    defaultValues: inicial,
    resolver: zodResolver(esquemaTituloArato),
  });
  const tipo = useWatch({ control, name: "tipo" });
  const forma = useWatch({ control, name: "forma_pagamento" });
  const fornecedor = useWatch({ control, name: "fornecedor_id" });
  function opcoes(itens: Cadastro[], atual?: string) {
    return itens.filter(item => item.ativo || item.id === atual).map(item => <option key={item.id} value={item.id}>{item.nome}{item.ativo ? "" : " (inativo)"}</option>);
  }

  function fechar() {
    setAberto(false);
    router.replace(voltar, { scroll: false });
  }

  function mudarTipo(evento: React.ChangeEvent<HTMLSelectElement>) {
    if (evento.target.value === "RECEBER") {
      setValue("parcelas", 1);
      if (forma === "CREDITO") setValue("forma_pagamento", "");
    }
  }

  async function salvar(valores: TituloArato) {
    try {
      const resposta = await fetch("/api/arato/financeiro", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(valores.tipo === "RECEBER" ? { ...valores, parcelas: 1 } : valores),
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
        <form className="grid gap-4" onSubmit={handleSubmit(salvar, erros => setError("root", { message: Object.values(erros).find(item => item?.message)?.message ?? "Confira os campos do lançamento." }))}>
          <div className={rotulo}>
            <label htmlFor="arato-titulo-tipo">Tipo</label>
            {protegido ? (
              <input id="arato-titulo-tipo" className={campo} value={inicial.tipo === "PAGAR" ? "A pagar" : "A receber"} readOnly />
            ) : (
              <select id="arato-titulo-tipo" className={campo} {...register("tipo", { onChange: mudarTipo })}>
                <option value="RECEBER">A receber</option>
                <option value="PAGAR">A pagar</option>
              </select>
            )}
          </div>
          <label className={rotulo}>
            Descrição
            <input className={campo} readOnly={protegido} required maxLength={150} {...register("descricao")} />
          </label>
          {!protegido && tipo === "PAGAR" && (
            <label className={rotulo}>Fornecedor cadastrado
              <select className={campo} {...register("fornecedor_id")}><option value="">Informar nome no título</option>{opcoes(fornecedores, inicial.fornecedor_id)}</select>
            </label>
          )}
          {(tipo === "RECEBER" || !fornecedor || protegido) && (
            <label className={rotulo}>
              {tipo === "RECEBER" ? "Cliente" : "Fornecedor"}
              <input className={campo} readOnly={protegido} required maxLength={150} {...register("contraparte")} />
            </label>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={rotulo}>
              Valor (R$)
              <input className={campo} type="number" inputMode="decimal" step="0.01" min="0.01" max="100000000"
                readOnly={protegido} required {...register("valor", { valueAsNumber: true })} />
            </label>
            <label className={rotulo}>
              {forma === "CREDITO" ? "Data da compra" : "Primeiro vencimento"}
              <input className={campo} required readOnly={protegido && !vencimentoEditavel} type="date" {...register("vencimento")} />
            </label>
          </div>
          {!protegido && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className={rotulo}>Forma de pagamento prevista
                <select className={campo} {...register("forma_pagamento")}><option value="">A definir</option>
                  {formasArato.filter(item => item !== "CREDITO" || (tipo === "PAGAR" && !inicial.versao)).map(item => (
                    <option key={item} value={item}>{rotuloFormaArato[item]}</option>
                  ))}
                </select>
              </label>
              {forma === "CREDITO" ? (
                <label className={rotulo}>Cartão
                  <select required className={campo} {...register("cartao_id")}><option value="">Selecione</option>{opcoes(cartoes)}</select>
                </label>
              ) : (
                <label className={rotulo}>Conta financeira prevista
                  <select className={campo} {...register("conta_financeira_id")}><option value="">Definir na baixa</option>{opcoes(contas, inicial.conta_financeira_id)}</select>
                </label>
              )}
              {tipo === "PAGAR" && !inicial.versao && (
                <label className={rotulo}>Parcelas mensais
                  <input className={campo} type="number" min={1} max={120} required {...register("parcelas", { valueAsNumber: true })} />
                  <span className="font-normal text-[#435b52]">Informe o valor total da compra.</span>
                </label>
              )}
            </div>
          )}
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
