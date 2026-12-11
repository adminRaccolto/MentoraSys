"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { moedaArato } from "@/lib/arato/apresentacao";
import type { CatalogoArato } from "@/lib/arato/catalogo";
import { esquemaPropostaArato, totalMensalProposta, type PropostaArato } from "@/lib/arato/propostas";

const campo = "w-full rounded-md border border-[#cedbd1] bg-white px-3 py-2";

export default function EditorProposta({ lead, catalogo, inicial, editando, pacoteSalvo, nomesAdicionais }: {
  lead: string;
  catalogo: CatalogoArato | null;
  inicial: PropostaArato;
  editando: boolean;
  pacoteSalvo?: string;
  nomesAdicionais?: Record<string, string>;
}) {
  const router = useRouter();
  const [aberto, setAberto] = useState(true);
  const { register, control, setValue, handleSubmit, setError, formState } = useForm({
    resolver: zodResolver(esquemaPropostaArato),
    defaultValues: inicial,
  });
  const { append, remove } = useFieldArray({ control, name: "adicionais" });
  const pacoteId = useWatch({ control, name: "pacote_id" });
  const mensalidade = useWatch({ control, name: "mensalidade" });
  const selecionados = useWatch({ control, name: "adicionais" });
  const referencia = catalogo?.pacotes.find(pacote => pacote.id === pacoteId);
  const vendaveis = catalogo?.add_ons.filter(item => !item.em_breve && !item.venda_suspensa && !item.incluido_em.includes(pacoteId)) ?? [];
  const indisponiveis = selecionados.filter(item => !vendaveis.some(adicional => adicional.id === item.id));
  const total = totalMensalProposta(mensalidade || 0, selecionados.map(item => {
    const preco = vendaveis.find(adicional => adicional.id === item.id)?.preco_mensal;
    return { mensalidade: preco === undefined ? item.mensalidade || 0 : preco * (item.quantidade || 1) };
  }));

  function fechar() {
    setAberto(false);
    router.replace("/arato/propostas", { scroll: false });
  }

  async function salvar(valores: PropostaArato) {
    try {
      const resposta = await fetch("/api/arato/propostas", {
        method: editando ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(valores),
      });
      const resultado = await resposta.json();
      if (!resposta.ok || !resultado.ok) {
        setError("root", { message: resultado.erro ?? "Não foi possível salvar a proposta." });
        return;
      }
      fechar();
      router.refresh();
    } catch {
      setError("root", { message: "Não foi possível salvar a proposta. Tente novamente." });
    }
  }

  return (
    <Dialog open={aberto} onOpenChange={valor => { if (!valor && !formState.isSubmitting) fechar(); }}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{editando ? "Editar rascunho" : "Nova proposta"}</DialogTitle>
          <DialogDescription>{lead}</DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={handleSubmit(salvar, () => setError("root", { message: "Confira o pacote e os valores da proposta." }))}>
          {!catalogo && (
            <p role="status" className="rounded-md bg-[#f4f7f3] p-3 text-[#435b52]">
              O catálogo está indisponível. Recarregue a página para editar ou salvar.
            </p>
          )}
          <div className="grid gap-1.5 font-medium">
            <label htmlFor="arato-proposta-pacote">Pacote</label>
            <select id="arato-proposta-pacote" className={campo} {...register("pacote_id", {
              onChange: evento => {
                const pacote = catalogo?.pacotes.find(item => item.id === evento.target.value);
                if (!pacote) return;
                setValue("mensalidade", pacote.preco_mensal, { shouldValidate: true });
              },
            })} disabled={!catalogo}>
              {!referencia && <option value={pacoteId}>{pacoteSalvo ?? "Selecione um pacote"}</option>}
              {catalogo?.pacotes.map(pacote => <option key={pacote.id} value={pacote.id}>{pacote.nome}</option>)}
            </select>
          </div>
          <label className="grid gap-1.5 font-medium">
            Mensalidade do pacote (R$)
            <input type="number" inputMode="decimal" step="0.01" min={0} max={1000000}
              className={campo} disabled={!catalogo} {...register("mensalidade", { valueAsNumber: true })} />
            {referencia && <span className="font-normal text-[#435b52]">Referência do catálogo: {moedaArato.format(referencia.preco_mensal)}</span>}
            {formState.errors.mensalidade && <span className="text-red-700">Informe um valor mensal válido.</span>}
          </label>
          {vendaveis.length > 0 && (
            <fieldset className="grid gap-2 rounded-md border border-[#cedbd1] p-3">
              <legend className="px-1 font-semibold">Adicionais</legend>
              {vendaveis.map(item => {
                const indice = selecionados.findIndex(adicional => adicional.id === item.id);
                return (
                  <div className="grid items-center gap-2 sm:grid-cols-[minmax(0,1fr)_8rem]" key={item.id}>
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={indice >= 0}
                        onChange={evento => {
                          if (evento.target.checked) append({ id: item.id, mensalidade: item.preco_mensal ?? Number.NaN, quantidade: 1 }, { shouldFocus: false });
                          else remove(indice);
                        }}
                      />
                      {item.nome}
                    </label>
                    {item.preco_mensal === undefined ? indice >= 0 && (
                      <input aria-label={`Mensalidade de ${item.nome} em reais`} placeholder="R$" type="number" inputMode="decimal"
                        step="0.01" min={0} max={1000000} className={campo}
                        {...register(`adicionais.${indice}.mensalidade`, { valueAsNumber: true })} />
                    ) : (
                      <div className="grid gap-1 text-sm">
                        <span>{moedaArato.format(item.preco_mensal)}/{item.por_quantidade ? "usuário/mês" : "mês"}</span>
                        {indice >= 0 && item.por_quantidade && (
                          <input aria-label={`Quantidade de ${item.nome.toLowerCase()}`} type="number" inputMode="numeric"
                            required min={1} max={10000} step={1} className={campo}
                            {...register(`adicionais.${indice}.quantidade`, { valueAsNumber: true })} />
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
              {formState.errors.adicionais && <p className="text-red-700">Preencha o valor mensal de cada adicional selecionado.</p>}
            </fieldset>
          )}
          {catalogo && indisponiveis.length > 0 && (
            <div className="rounded-md border border-[#cedbd1] p-3">
              <p className="font-medium">Adicionais indisponíveis para este pacote</p>
              {indisponiveis.map(item => (
                <button key={item.id} type="button" className="mt-2 block text-left underline"
                  onClick={() => remove(selecionados.findIndex(adicional => adicional.id === item.id))}>
                  Remover {catalogo.add_ons.find(adicional => adicional.id === item.id)?.nome ?? nomesAdicionais?.[item.id] ?? item.id}
                </button>
              ))}
            </div>
          )}
          {!catalogo && selecionados.length > 0 && (
            <ul className="grid gap-1 rounded-md border border-[#cedbd1] p-3">
              {selecionados.map(item => (
                <li key={item.id} className="flex justify-between gap-2">
                  <span>{nomesAdicionais?.[item.id] ?? item.id}</span>
                  <span>{moedaArato.format(item.mensalidade)}</span>
                </li>
              ))}
            </ul>
          )}
          <label className="grid gap-1.5 font-medium">
            Observações
            <textarea className={campo} rows={3} maxLength={2000} disabled={!catalogo} {...register("observacoes")} />
          </label>
          <p className="flex justify-between rounded-md bg-[#eaf1eb] p-3 font-semibold"><span>Total mensal</span><span>{moedaArato.format(total)}</span></p>
          {formState.errors.root?.message && <p role="alert" className="text-red-700">{formState.errors.root.message}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={fechar} disabled={formState.isSubmitting}>Fechar</Button>
            <Button type="submit" disabled={!catalogo || formState.isSubmitting}>
              {formState.isSubmitting ? "Salvando…" : "Salvar rascunho"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
