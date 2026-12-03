"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { esquemaMinutaArato, type MinutaArato } from "@/lib/arato/contratos";

export default function EditorMinuta({ inicial, cliente, resumo, data, referencia, adicionais, observacoes, assinatura, podeFaturar, temContaVinculada, emAssinatura }: {
  inicial: MinutaArato;
  cliente: string;
  resumo: string;
  data: string;
  referencia: string;
  adicionais: string[];
  observacoes: string | null;
  assinatura?: { data: string; referencia: string };
  podeFaturar: boolean;
  temContaVinculada: boolean;
  emAssinatura: boolean;
}) {
  const router = useRouter();
  const { register, handleSubmit, setError, setValue, formState } = useForm({
    defaultValues: inicial,
    resolver: zodResolver(esquemaMinutaArato),
  });

  async function salvar(valores: MinutaArato) {
    try {
      const resposta = await fetch("/api/arato/contratos", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(valores),
      });
      const resultado = await resposta.json();
      if (!resposta.ok || !resultado.ok) {
        setError("root", { message: resultado.erro ?? "Não foi possível salvar a minuta." });
        return;
      }
      fechar();
      router.refresh();
    } catch {
      setError("root", { message: "Não foi possível salvar a minuta. Tente novamente." });
    }
  }

  function fechar() {
    router.replace("/arato/contratos", { scroll: false });
  }

  return (
    <Dialog open onOpenChange={aberto => { if (!aberto && !formState.isSubmitting) fechar(); }}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{assinatura ? "Contrato assinado" : emAssinatura ? "Contrato em assinatura" : "Rascunho de contrato"}</DialogTitle>
          <DialogDescription>{cliente}</DialogDescription>
        </DialogHeader>
        <dl className="grid gap-2 rounded-md bg-[#f4f7f3] p-4">
          <div><dt className="font-semibold">Proposta aceita</dt><dd>{resumo}</dd></div>
          {adicionais.length > 0 && <div><dt className="font-semibold">Adicionais</dt><dd>{adicionais.join(", ")}</dd></div>}
          {observacoes && <div><dt className="font-semibold">Observações da proposta</dt><dd className="wrap-break-word whitespace-pre-wrap">{observacoes}</dd></div>}
          <div><dt className="font-semibold">Aceite em {data}</dt><dd className="wrap-break-word whitespace-pre-wrap">{referencia}</dd></div>
          {assinatura && <div><dt className="font-semibold">Assinatura em {assinatura.data}</dt><dd className="wrap-break-word whitespace-pre-wrap">{assinatura.referencia}</dd></div>}
        </dl>
        <form className="grid gap-4" onSubmit={assinatura || emAssinatura ? evento => evento.preventDefault() : handleSubmit(salvar)}>
          <label className="grid gap-1 font-medium">
            Texto da minuta
            <textarea rows={8} maxLength={15000} readOnly={Boolean(assinatura) || emAssinatura} className="rounded-md border px-3 py-2" {...register("minuta")} />
          </label>
          {!assinatura && !emAssinatura && !inicial.minuta && <Button type="button" variant="outline" className="justify-self-start" onClick={() => {
            setValue("minuta", `Contratante: ${cliente}
Contratada: AGB Consultoria e Gestão Empresarial

Objeto: acesso ao sistema de gestão agrícola Arato.

Escopo e mensalidade: ${resumo}.

Adicionais: ${adicionais.join(", ") || "nenhum"}.

Condições da proposta: ${observacoes || "especializar conforme o combinado com o cliente"}.`);
          }}>Preencher modelo inicial</Button>}
          {formState.errors.root?.message && <p role="alert" className="text-red-700">{formState.errors.root.message}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={fechar} disabled={formState.isSubmitting}>Fechar</Button>
            {!assinatura && !emAssinatura && <Button type="submit" disabled={formState.isSubmitting}>{formState.isSubmitting ? "Salvando…" : "Salvar minuta"}</Button>}
            {assinatura && (
              <Link href={`/arato/contratos?vinculo=${inicial.id}`} className="rounded-md border px-4 py-2 text-center text-sm font-medium">
                {temContaVinculada ? "Revisar vínculo" : "Vincular conta"}
              </Link>
            )}
            {assinatura && podeFaturar && (
              <Link href={`/arato/faturamento?contrato=${inicial.id}`} className="rounded-md bg-[#234d43] px-4 py-2 text-center text-sm font-medium text-white">
                Lançar mensalidade
              </Link>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
