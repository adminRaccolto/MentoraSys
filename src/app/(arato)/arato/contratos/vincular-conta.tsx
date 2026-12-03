"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatarSituacaoContaArato } from "@/lib/arato/apresentacao";
import type { CatalogoArato, ContaComercialArato } from "@/lib/arato/catalogo";
import { esquemaVinculoContaArato, type VinculoContaArato } from "@/lib/arato/contratos";

export default function VincularContaArato({ inicial, cliente, contas, catalogo, contaVinculada, sugestao, pacote, adicionais, aplicadoEm, acessoAtivo }: {
  inicial: VinculoContaArato;
  cliente: string;
  contas: ContaComercialArato[] | null;
  catalogo: CatalogoArato | null;
  contaVinculada: string | null;
  sugestao: string | null;
  pacote: { id: string; nome: string };
  adicionais: { id: string; nome: string }[] | null;
  aplicadoEm: string | null;
  acessoAtivo: boolean;
}) {
  const router = useRouter();
  const [aplicando, setAplicando] = useState(false);
  const [confirmacao, setConfirmacao] = useState("");
  const { register, control, setError, clearErrors, handleSubmit, formState } = useForm({
    defaultValues: inicial,
    resolver: zodResolver(esquemaVinculoContaArato),
  });
  const contaId = useWatch({ control, name: "conta_arato_id" });
  const conta = contas?.find(item => item.id === contaId);
  const ocupada = aplicando || formState.isSubmitting;
  const revisandoVinculo = Boolean(conta && conta.id === contaVinculada);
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

  async function aplicar() {
    if (!revisandoVinculo || !contaVinculada || ocupada) return;
    setAplicando(true);
    clearErrors("root");
    setConfirmacao("");
    try {
      const resposta = await fetch("/api/arato/contratos/pacote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: inicial.id, versao: inicial.versao, conta_arato_id: contaVinculada }),
      });
      const resultado = await resposta.json();
      if (!resposta.ok || !resultado.ok) {
        setError("root", { message: resultado.erro ?? "Não foi possível aplicar o pacote contratado." });
        return;
      }
      setConfirmacao(resultado.alterado ? "Pacote e adicionais contratados aplicados." : "A configuração do contrato já estava aplicada.");
      router.refresh();
    } catch {
      setError("root", { message: "O Arato não confirmou a aplicação. Tente novamente." });
    } finally {
      setAplicando(false);
    }
  }

  return (
    <Dialog open onOpenChange={aberto => { if (!aberto && !ocupada) fechar(); }}>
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
            <select id="arato-contrato-conta" className="rounded-md border px-3 py-2" disabled={ocupada || acessoAtivo}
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
          {revisandoVinculo && (
            <div className="grid justify-items-start gap-2 border-t pt-3 text-sm">
              {aplicadoEm && <p>Última aplicação confirmada em {aplicadoEm}.</p>}
              <Button type="button" onClick={aplicar} disabled={ocupada}>
                {aplicando ? "Aplicando…" : "Aplicar pacote contratado"}
              </Button>
              {confirmacao && <p role="status">{confirmacao}</p>}
            </div>
          )}
          {formState.errors.root?.message && <p role="alert" className="text-red-700">{formState.errors.root.message}</p>}
          <DialogFooter>
            {conta?.id === contaVinculada && (
              <Link href={`/arato/implantacao?conta=${contaVinculada}`} className="mr-auto px-2 py-2 text-sm font-medium underline">Abrir implantação</Link>
            )}
            <Button type="button" variant="outline" onClick={fechar} disabled={ocupada}>Fechar</Button>
            <Button type="submit" disabled={ocupada || acessoAtivo || (!contaVinculada && !conta) || contaId === contaVinculada}>
              {formState.isSubmitting ? "Salvando…" : contaVinculada && !contaId ? "Remover vínculo" : "Confirmar vínculo"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
