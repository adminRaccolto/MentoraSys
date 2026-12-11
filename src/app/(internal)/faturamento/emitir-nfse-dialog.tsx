"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { FileCheck2, AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { previaNfse, emitirNfseNacional } from "@/actions/nfse";

export interface ConfigNfse {
  configurado: boolean;
  ambiente: "HOMOLOGACAO" | "PRODUCAO";
  foraDoSimples: boolean;
  certificadoValidade: string | null;
  perfis: { id: string; nome: string; padrao: boolean; descricao: string; issRetido: boolean }[];
}

export interface NotaParaNfse {
  id: string;
  descricao: string;
  valor: number;
  cliente: { nome: string };
  nfse_rejeicao: string | null;
}

type Previa = Extract<Awaited<ReturnType<typeof previaNfse>>, { ok: true }>;
interface ErroSefin { codigo: string; descricao: string; complemento?: string }

const fmt = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const classeSelect = "h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

export function situacaoCertificado(validade: string | null) {
  if (!validade) return { dias: null, vencido: false, alerta: false };
  const dias = Math.ceil((new Date(validade).getTime() - Date.now()) / 86_400_000);
  return { dias, vencido: dias <= 0, alerta: dias <= 30 };
}

export function EmitirNfseDialog({ nota, config, onClose }: { nota: NotaParaNfse | null; config: ConfigNfse; onClose: () => void }) {
  const padrao = config.perfis.find((p) => p.padrao) ?? config.perfis[0];
  const [perfilId, setPerfilId] = useState(padrao?.id ?? "");
  const [descricao, setDescricao] = useState("");
  const [issRetido, setIssRetido] = useState(false);
  const [retencoes, setRetencoes] = useState(true);
  const [complementares, setComplementares] = useState("");
  const [previa, setPrevia] = useState<Previa | null>(null);
  const [erroPrevia, setErroPrevia] = useState<string | null>(null);
  const [errosSefin, setErrosSefin] = useState<ErroSefin[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [isPending, startTransition] = useTransition();
  const cert = situacaoCertificado(config.certificadoValidade);

  const [notaAtual, setNotaAtual] = useState<string | null>(null);
  if (nota && nota.id !== notaAtual) {
    setNotaAtual(nota.id);
    setPerfilId(padrao?.id ?? "");
    setDescricao(nota.descricao);
    setIssRetido(padrao?.issRetido ?? false);
    setRetencoes(true);
    setComplementares("");
    setPrevia(null);
    setErroPrevia(null);
    setErrosSefin([]);
  }

  const opcoes = { perfilId, descricao, issRetido, aplicarRetencoesFederais: retencoes, informacoesComplementares: complementares || undefined };

  useEffect(() => {
    if (!nota || !perfilId || !descricao.trim()) return;
    let ativo = true;
    const t = setTimeout(async () => {
      setCarregando(true);
      const r = await previaNfse(nota.id, { perfilId, descricao, issRetido, aplicarRetencoesFederais: retencoes });
      if (!ativo) return;
      setCarregando(false);
      if (r.ok) {
        setPrevia(r);
        setErroPrevia(null);
      } else {
        setPrevia(null);
        setErroPrevia(r.error);
      }
    }, 400);
    return () => {
      ativo = false;
      clearTimeout(t);
    };
  }, [nota, perfilId, descricao, issRetido, retencoes]);

  const emitir = () => {
    if (!nota) return;
    if (config.ambiente === "PRODUCAO" && !confirm(`Emitir NFS-e com valor fiscal para ${nota.cliente.nome} (${fmt(nota.valor)})?`)) return;
    setErrosSefin([]);
    startTransition(async () => {
      const r = await emitirNfseNacional(nota.id, opcoes);
      if (r.ok) {
        toast.success(r.numero ? `NFS-e nº ${r.numero} emitida` : "NFS-e emitida");
        for (const a of r.alertas) toast.warning(a);
        onClose();
        return;
      }
      toast.error(r.error);
      if ("erros" in r && r.erros) setErrosSefin(r.erros);
      else setErrosSefin([{ codigo: "", descricao: r.error }]);
    });
  };

  const perfilSelecionado = config.perfis.find((p) => p.id === perfilId);
  const ret = previa?.retencoes;
  const linhasRetencao = ret
    ? ([["ISS retido", ret.iss], ["IRRF", ret.irrf], ["PIS", ret.pis], ["COFINS", ret.cofins], ["CSLL", ret.csll], ["INSS", ret.inss]] as const).filter(([, v]) => v > 0)
    : [];

  return (
    <Dialog open={!!nota} onOpenChange={(v) => !v && !isPending && onClose()}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileCheck2 className="size-5 text-primary" /> Emitir NFS-e (Emissor Nacional)
          </DialogTitle>
        </DialogHeader>

        {nota && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="text-muted-foreground">{nota.cliente.nome} · <strong className="text-foreground">{fmt(nota.valor)}</strong></span>
              {config.ambiente === "HOMOLOGACAO" ? (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">Homologação · sem valor fiscal</span>
              ) : (
                <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">Produção</span>
              )}
            </div>

            {cert.vencido || !config.certificadoValidade ? (
              <p className="flex gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                <AlertTriangle className="size-4 shrink-0" />
                <span>
                  {config.certificadoValidade ? "O certificado digital está vencido." : "Nenhum certificado digital cadastrado."}{" "}
                  <Link href="/tributacao" className="underline font-medium">Enviar certificado</Link>
                </span>
              </p>
            ) : cert.alerta ? (
              <p className="text-xs text-amber-700">O certificado digital vence em {cert.dias} dia(s).</p>
            ) : null}

            {nota.nfse_rejeicao && errosSefin.length === 0 && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 whitespace-pre-line">
                <p className="font-medium mb-1">Última tentativa:</p>
                {nota.nfse_rejeicao}
              </div>
            )}

            <div className="space-y-1">
              <Label className="text-xs">Serviço</Label>
              <select value={perfilId} onChange={(e) => {
                setPerfilId(e.target.value);
                setIssRetido(config.perfis.find((p) => p.id === e.target.value)?.issRetido ?? false);
              }} className={classeSelect}>
                {config.perfis.map((p) => <option key={p.id} value={p.id}>{p.nome}{p.padrao ? " (padrão)" : ""}</option>)}
              </select>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <Label className="text-xs">Descrição do serviço na nota</Label>
                {perfilSelecionado?.descricao && (
                  <button type="button" className="text-xs text-primary hover:underline" onClick={() => setDescricao(perfilSelecionado.descricao)}>
                    Usar descrição padrão do serviço
                  </button>
                )}
              </div>
              <Textarea value={descricao} onChange={(e) => setDescricao(e.target.value)} rows={3} maxLength={2000} />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Informações complementares (opcional)</Label>
              <Textarea value={complementares} onChange={(e) => setComplementares(e.target.value)} rows={2} maxLength={2000}
                placeholder="Ex.: contrato nº, período de referência, dados bancários" />
            </div>

            <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={issRetido} onChange={(e) => setIssRetido(e.target.checked)} className="size-4 accent-primary" />
                ISS retido pelo tomador
              </label>
              {config.foraDoSimples && (
                <label className="flex items-center gap-2" title="Aplicadas só quando o tomador é pessoa jurídica e o valor retido passa de R$ 10,00">
                  <input type="checkbox" checked={retencoes} onChange={(e) => setRetencoes(e.target.checked)} className="size-4 accent-primary" />
                  Aplicar retenções federais (IRRF, PIS, COFINS, CSLL)
                </label>
              )}
            </div>

            <div className="rounded-lg border bg-muted/30 px-4 py-3 text-sm space-y-1 min-h-16">
              {carregando && !previa && <p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="size-3.5 animate-spin" /> Calculando...</p>}
              {erroPrevia && <p className="text-destructive">{erroPrevia}</p>}
              {previa && (
                <>
                  <div className="flex justify-between"><span className="text-muted-foreground">Valor do serviço</span><span>{fmt(previa.valor)}</span></div>
                  {linhasRetencao.map(([nome, v]) => (
                    <div key={nome} className="flex justify-between"><span className="text-muted-foreground">(−) {nome}</span><span>{fmt(v)}</span></div>
                  ))}
                  <div className="flex justify-between font-semibold border-t pt-1 mt-1"><span>Valor líquido</span><span>{fmt(previa.valorLiquido)}</span></div>
                  {previa.aliquotaIssInformada != null && (
                    <p className="text-xs text-muted-foreground">Alíquota de ISS informada na nota: {String(previa.aliquotaIssInformada).replace(".", ",")}%</p>
                  )}
                  <p className="text-xs text-muted-foreground">IBS e CBS são calculados pela Receita a partir da classificação do serviço.</p>
                </>
              )}
            </div>

            {errosSefin.length > 0 && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 space-y-1">
                <p className="font-medium">A Sefin Nacional retornou:</p>
                {errosSefin.map((e, i) => (
                  <p key={i}>{e.codigo && <strong>{e.codigo}: </strong>}{e.descricao}{e.complemento ? ` (${e.complemento})` : ""}</p>
                ))}
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isPending}>Cancelar</Button>
          <Button onClick={emitir} disabled={isPending || !previa || cert.vencido || !config.certificadoValidade}>
            {isPending ? <><Loader2 className="size-4 mr-1.5 animate-spin" /> Enviando à Sefin...</> : "Emitir NFS-e"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
