"use client";

import type { z } from "zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { acaoOperacionalArato, ajustesContratoArato } from "@/lib/arato/fluxo-cliente";

type Ajustes = z.input<typeof ajustesContratoArato>;
type Acao = z.input<typeof acaoOperacionalArato>["acao"];
const campo = "w-full rounded-md border border-[#cedbd1] bg-white px-3 py-2";

export default function PainelOperacao({ inicial, assinado, assinatura, testeConcluido, ativa, bloqueada, documento, enviadoSemId, atualizarSandbox, substituida, stripeTesteStatus }: {
  inicial: Ajustes; assinado: boolean; assinatura: boolean; testeConcluido: boolean; ativa: boolean; bloqueada: boolean;
  documento: string | null; enviadoSemId: boolean; atualizarSandbox: boolean; substituida: boolean; stripeTesteStatus: string | null;
}) {
  const router = useRouter();
  const [executando, setExecutando] = useState(false);
  const [mensagem, setMensagem] = useState("");
  const [checkoutStripe, setCheckoutStripe] = useState<string | null>(null);
  const { register, handleSubmit, setError, clearErrors, reset, formState } = useForm<Ajustes>({ defaultValues: inicial });
  async function enviar(metodo: "PUT" | "POST", dados: object) {
    setExecutando(true); clearErrors("root"); setMensagem("");
    try {
      const resposta = await fetch("/api/arato/contratos/operacao", {
        method: metodo, headers: { "Content-Type": "application/json" }, body: JSON.stringify(dados),
      });
      const retorno = await resposta.json();
      if (!resposta.ok || !retorno.ok) {
        setError("root", { message: retorno.erro ?? "A operação não pôde ser concluída." }); return;
      }
      if (metodo === "PUT") reset(dados as Ajustes);
      setMensagem(metodo === "PUT" ? "Configuração salva." : "Verificação concluída. Consulte a situação atual do contrato.");
      router.refresh();
    } catch {
      setError("root", { message: "A integração não confirmou a operação. Tente novamente." });
    } finally { setExecutando(false); }
  }
  const acao = (valor: Acao) => void enviar("POST", { id: inicial.id, acao: valor });

  async function testarStripe(checkout: boolean) {
    setExecutando(true); clearErrors("root"); setMensagem(""); setCheckoutStripe(null);
    try {
      const resposta = await fetch("/api/arato/contratos/stripe/catalogo", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contrato_id: inicial.id, checkout }),
      });
      const retorno = await resposta.json();
      if (!resposta.ok || !retorno.ok) {
        setError("root", { message: retorno.erro ?? "A Stripe não confirmou a consulta." }); return;
      }
      if (retorno.url?.startsWith("https://checkout.stripe.com/")) setCheckoutStripe(retorno.url);
      else if (retorno.concluido) setMensagem("O Checkout deste contrato já foi concluído no sandbox.");
      else setMensagem("Os preços do sandbox conferem com o contrato assinado.");
    } catch {
      setError("root", { message: "Não foi possível consultar o sandbox Stripe." });
    } finally { setExecutando(false); }
  }

  return (
    <Dialog open onOpenChange={aberto => { if (!aberto && !executando) router.replace("/arato/contratos"); }}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Operação do contrato</DialogTitle>
          <DialogDescription>Configure assinatura, acesso e cobrança do cliente.</DialogDescription>
        </DialogHeader>
        <form className="grid gap-3" onSubmit={handleSubmit(dados => enviar("PUT", dados))}>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 font-medium">Nome do contratante<input required maxLength={150} className={campo} {...register("cliente_nome")} /></label>
            <label className="grid gap-1 font-medium">E-mail do contratante<input type="email" required className={campo} {...register("cliente_email")} /></label>
            <label className="grid gap-1 font-medium">CPF ou CNPJ<input required maxLength={22} className={campo} {...register("cliente_documento")} /></label>
            <label className="grid gap-1 font-medium">Fazenda ou empresa<input required maxLength={150} className={campo} {...register("fazenda_nome")} /></label>
          </div>
          <label className="flex gap-2"><input type="checkbox" {...register("acesso_automatico")} />Automatizar ativação e controle de acesso</label>
          <label className="flex gap-2"><input type="checkbox" {...register("cobranca_recorrente")} />Gerar mensalidades e emitir cobrança recorrente</label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 font-medium">Primeira competência<input type="month" required className={campo} {...register("primeira_competencia")} /></label>
            <label className="grid gap-1 font-medium">Dia do vencimento<input type="number" min={1} max={31} required className={campo} {...register("dia_vencimento", { valueAsNumber: true })} /></label>
            <label className="grid gap-1 font-medium">Parceiro BPO<input maxLength={150} className={campo} {...register("bpo_nome")} /></label>
            <label className="grid gap-1 font-medium">Repasse após recebimento (%)<input type="number" step="0.01" min={0} max={100} className={campo} {...register("bpo_percentual", { valueAsNumber: true })} /></label>
          </div>
          <Button type="submit" disabled={executando} className="justify-self-start">Salvar configuração</Button>
        </form>
        {formState.isDirty && <p className="text-sm text-[#435b52]">Salve a configuração antes de executar uma ação.</p>}
        <div className="flex flex-wrap items-center gap-2 border-t pt-3">
          {!assinado && (!assinatura || atualizarSandbox) && !enviadoSemId && (
            <Button type="button" variant="outline" disabled={executando || formState.isDirty} onClick={() => acao("ASSINAR")}>
              {atualizarSandbox ? "Enviar assinatura definitiva" : "Enviar para assinatura"}
            </Button>
          )}
          {!assinado && assinatura && !testeConcluido && (
            <Button type="button" variant="outline" disabled={executando || formState.isDirty} onClick={() => acao("SINCRONIZAR_ASSINATURA")}>Consultar assinatura</Button>
          )}
          {testeConcluido && <span className="text-sm">Assinatura de teste concluída.</span>}
          {enviadoSemId && <p className="text-sm">Envio pendente de confirmação. Confira a Autentique antes de registrar a assinatura.</p>}
          {documento && <a href={documento} target="_blank" rel="noreferrer" className="px-2 text-sm underline">Abrir documento assinado</a>}
          {substituida && <p className="text-sm">O acesso desta conta passou para outro contrato.</p>}
          {!substituida && assinado && (!ativa || bloqueada) && <Button type="button" disabled={executando || formState.isDirty} onClick={() => acao("ATIVAR")}>{bloqueada ? "Restabelecer acesso" : "Ativar acesso"}</Button>}
          {!substituida && assinado && ativa && !bloqueada && <Button type="button" variant="outline" disabled={executando || formState.isDirty} onClick={() => acao("BLOQUEAR")}>Bloquear acesso</Button>}
        </div>
        {assinado && !substituida && (
          <section className="grid gap-2 border-t pt-3" aria-label="Stripe sandbox">
            <p className="text-sm font-medium">Stripe em ambiente de teste</p>
            {stripeTesteStatus && <p className="text-sm">Assinatura de teste · {stripeTesteStatus === "paga" ? "pagamento confirmado" : stripeTesteStatus.replaceAll("_", " ")}</p>}
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" disabled={executando || formState.isDirty} onClick={() => void testarStripe(false)}>Conferir preços</Button>
              <Button type="button" variant="outline" disabled={executando || formState.isDirty} onClick={() => void testarStripe(true)}>Criar Checkout de teste</Button>
              {checkoutStripe && <a href={checkoutStripe} target="_blank" rel="noreferrer" className="self-center text-sm underline">Abrir Checkout de teste</a>}
            </div>
          </section>
        )}
        {mensagem && <p role="status">{mensagem}</p>}
        {formState.errors.root?.message && <p className="text-red-700" role="alert">{formState.errors.root.message}</p>}
        <DialogFooter><Button type="button" variant="outline" disabled={executando} onClick={() => router.replace("/arato/contratos")}>Fechar</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
