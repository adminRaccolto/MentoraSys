"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { cancelarNfseNacional } from "@/actions/nfse";

const MOTIVOS = [
  { valor: "1", rotulo: "Erro na emissão" },
  { valor: "2", rotulo: "Serviço não prestado" },
  { valor: "9", rotulo: "Outros" },
] as const;

type Motivo = (typeof MOTIVOS)[number]["valor"];
interface ErroSefin { codigo: string; descricao: string; complemento?: string }

const classeSelect = "h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

export interface NotaParaCancelar {
  id: string;
  numero_nfse: string | null;
  cliente: { nome: string };
}

export function CancelarNfseDialog({ nota, onClose }: { nota: NotaParaCancelar | null; onClose: () => void }) {
  return (
    <Dialog open={!!nota} onOpenChange={(aberto) => !aberto && onClose()}>
      <DialogContent className="sm:max-w-lg">
        {nota && <Conteudo key={nota.id} nota={nota} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function Conteudo({ nota, onClose }: { nota: NotaParaCancelar; onClose: () => void }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [motivo, setMotivo] = useState<Motivo>("1");
  const [justificativa, setJustificativa] = useState("");
  const [erros, setErros] = useState<ErroSefin[]>([]);
  const tamanho = justificativa.trim().length;

  const cancelar = () => {
    setErros([]);
    startTransition(async () => {
      const r = await cancelarNfseNacional(nota.id, { motivo, justificativa });
      if (r.ok) {
        toast.success("NFS-e cancelada na Sefin Nacional");
        onClose();
        router.refresh();
        return;
      }
      if ("erros" in r && r.erros) setErros(r.erros);
      toast.error(r.error);
    });
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>Cancelar NFS-e {nota.numero_nfse ? `nº ${nota.numero_nfse}` : ""}</DialogTitle>
      </DialogHeader>

      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          O pedido de cancelamento vai para a Sefin Nacional e, se aceito, a nota de <strong>{nota.cliente.nome}</strong> deixa
          de ter validade fiscal. Não é possível desfazer.
        </p>

        <div className="space-y-1.5">
          <Label>Motivo</Label>
          <select className={classeSelect} value={motivo} onChange={(e) => setMotivo(e.target.value as Motivo)} disabled={isPending}>
            {MOTIVOS.map((m) => <option key={m.valor} value={m.valor}>{m.rotulo}</option>)}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label>Justificativa</Label>
          <Textarea
            value={justificativa}
            onChange={(e) => setJustificativa(e.target.value)}
            rows={3}
            maxLength={255}
            disabled={isPending}
            placeholder="Descreva o motivo do cancelamento (mínimo de 15 caracteres)"
          />
          <p className={`text-xs ${tamanho > 0 && tamanho < 15 ? "text-red-600" : "text-muted-foreground"}`}>{tamanho}/255</p>
        </div>

        {erros.length > 0 && (
          <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 space-y-1">
            <p className="font-medium">A Sefin Nacional retornou:</p>
            {erros.map((e, i) => (
              <p key={i}>{e.codigo && <strong>{e.codigo}: </strong>}{e.descricao}{e.complemento ? ` (${e.complemento})` : ""}</p>
            ))}
          </div>
        )}
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={onClose} disabled={isPending}>Voltar</Button>
        <Button variant="destructive" onClick={cancelar} disabled={isPending || tamanho < 15}>
          {isPending ? <><Loader2 className="size-4 mr-1.5 animate-spin" /> Enviando à Sefin...</> : "Cancelar NFS-e"}
        </Button>
      </DialogFooter>
    </>
  );
}
