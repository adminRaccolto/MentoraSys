"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatarSituacaoContaArato } from "@/lib/arato/apresentacao";
import type { CatalogoArato, ContaComercialArato } from "@/lib/arato/catalogo";
import { esquemaVinculoContaArato, type VinculoContaArato } from "@/lib/arato/contratos";

export default function VincularContaArato({ inicial, cliente, contas, catalogo, contaVinculada, sugestao, pacote, adicionais }: {
  inicial: VinculoContaArato;
  cliente: string;
  contas: ContaComercialArato[] | null;
  catalogo: CatalogoArato | null;
  contaVinculada: string | null;
  sugestao: string | null;
  pacote: { id: string; nome: string };
  adicionais: { id: string; nome: string }[] | null;
}) {
  const router = useRouter();
  const { register, control, setError, handleSubmit, formState } = useForm({
    defaultValues: inicial,
    resolver: zodResolver(esquemaVinculoContaArato),
  });
  const contaId = useWatch({ control, name: "conta_arato_id" });
  const conta = contas?.find(item => item.id === contaId);
  const nomesPacotes = new Map(catalogo?.pacotes.map(item => [item.id, item.nome]));
  const extrasCatalogo = new Map(catalogo?.add_ons.map(item => [item.id, item]));
  const pacoteConta = catalogo?.pacotes.find(item => item.id === conta?.pacote);
  const inclusosNaConta = new Set(pacoteConta?.modulos.map(item => item.id));
  const extrasConta = conta?.add_ons.filter(id => !inclusosNaConta.has(id));
  const faltantes = conta && adicionais && (pacoteConta || !conta.pacote)
    ? adicionais.filter(item => !conta.add_ons.includes(item.id) && !inclusosNaConta.has(item.id))
    : null;
  const excedentes = adicionais && extrasConta
    ? extrasConta.filter(id => !adicionais.some(item => item.id === id))
    : null;
  const nomesRepetidos = new Map<string, number>();
  for (const item of contas ?? []) nomesRepetidos.set(item.nome, (nomesRepetidos.get(item.nome) ?? 0) + 1);
  const vinculoAusente = contaVinculada && contas && !contas.some(item => item.id === contaVinculada);

  function fechar() {
    router.replace("/arato/contratos", { scroll: false });
  }

  async function salvar(dados: VinculoContaArato) {
    try {
      const resposta = await fetch("/api/arato/contratos/conta", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dados),
      });
      const resultado = await resposta.json();
      if (!resposta.ok || !resultado.ok) {
        setError("root", { message: resultado.erro ?? "Não foi possível salvar o vínculo." });
        return;
      }
      fechar();
      router.refresh();
    } catch {
      setError("root", { message: "Não foi possível salvar o vínculo. Tente novamente." });
    }
  }

  return (
    <Dialog open onOpenChange={aberto => { if (!aberto && !formState.isSubmitting) fechar(); }}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{contaVinculada ? "Revisar vínculo com o Arato" : "Vincular conta do Arato"}</DialogTitle>
          <DialogDescription>{cliente}</DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={handleSubmit(salvar)}>
          {contas === null && <p role="status">A carteira do Arato está indisponível. Recarregue a página para consultar as contas.</p>}
          {contas && contas.length === 0 && <p role="status">A carteira comercial ainda não tem contas disponíveis.</p>}
          {vinculoAusente && <p role="status">A conta vinculada não aparece na carteira atual.</p>}
          <div className="grid gap-1 font-medium">
            <label htmlFor="arato-contrato-conta">Conta no Arato</label>
            <select id="arato-contrato-conta" className="rounded-md border px-3 py-2"
              {...register("conta_arato_id", { setValueAs: valor => valor || null })}>
              <option value="">{contaVinculada ? "Remover vínculo atual" : "Selecione uma conta"}</option>
              {contaVinculada && (contas === null || vinculoAusente) && (
                <option value={contaVinculada}>Manter conta vinculada</option>
              )}
              {contas?.map(item => (
                <option key={item.id} value={item.id}>
                  {item.nome} · {formatarSituacaoContaArato(item.status)}
                  {(nomesRepetidos.get(item.nome) ?? 0) > 1 ? ` · ${item.id.slice(-8)}` : ""}
                  {item.id === sugestao ? " · Conta do teste" : ""}
                </option>
              ))}
            </select>
          </div>
          {conta && (
            <div className="rounded-md bg-[#f4f7f3] p-3 text-sm">
              <dl className="grid gap-2">
                <div><dt className="font-semibold">Pacote contratado</dt><dd>{pacote.nome}</dd></div>
                <div><dt className="font-semibold">Pacote na conta</dt><dd>{conta.pacote ? nomesPacotes.get(conta.pacote) ?? conta.pacote : "Sem pacote"}</dd></div>
                <div><dt className="font-semibold">Situação da conta</dt><dd>{formatarSituacaoContaArato(conta.status)}</dd></div>
                {faltantes && faltantes.length > 0 && <div><dt className="font-semibold">Adicionais contratados ausentes</dt><dd>{faltantes.map(item => item.nome).join(", ")}</dd></div>}
                {excedentes && excedentes.length > 0 && <div><dt className="font-semibold">Outros adicionais ativos</dt><dd>{excedentes.map(id => extrasCatalogo.get(id)?.nome ?? id).join(", ")}</dd></div>}
                {catalogo && pacote.id === conta.pacote && faltantes?.length === 0 && excedentes?.length === 0 && (
                  <div className="font-medium">O pacote e os adicionais conferem com o contrato.</div>
                )}
              </dl>
            </div>
          )}
          {formState.errors.root?.message && <p role="alert" className="text-red-700">{formState.errors.root.message}</p>}
          <DialogFooter>
            {conta?.id === contaVinculada && (
              <Link href={`/arato/implantacao?conta=${contaVinculada}`} className="mr-auto px-2 py-2 text-sm font-medium underline">Abrir implantação</Link>
            )}
            <Button type="button" variant="outline" onClick={fechar} disabled={formState.isSubmitting}>Fechar</Button>
            <Button type="submit" disabled={formState.isSubmitting || (!contaVinculada && !conta) || contaId === contaVinculada}>
              {formState.isSubmitting ? "Salvando…" : contaVinculada && !contaId ? "Remover vínculo" : "Confirmar vínculo"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
