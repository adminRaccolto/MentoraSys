"use client";

import { BarraSelecaoEmLote, BotaoExclusaoEmLote, useSelecaoEmLote } from "@/components/exclusao-em-lote";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Receipt,
  Plus,
  ChevronLeft,
  ChevronRight,
  CheckCircle,
  SendHorizonal,
  XCircle,
  Trash2,
  ArrowDownCircle,
  FileDown,
  Mail,
  RefreshCw,
  FilePlus2,
  Clock,
  AlertCircle,
  FileCheck2,
  FileCode2,
} from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  criarNota,
  editarNota,
  emitirNota,
  baixarNota,
  cancelarNota,
  excluirNota,
  gerarRecebivel,
  enviarNotaPorEmail,
  consultarStatusNfse,
  gerarNFdeRecebivel,
} from "@/actions/faturamento";
import { refaturarRecebivel } from "@/actions/recebiveis";
import { xmlNfse, sincronizarNfse } from "@/actions/nfse";
import { EmitirNfseDialog, situacaoCertificado, type ConfigNfse } from "./emitir-nfse-dialog";
import { CancelarNfseDialog } from "./cancelar-nfse-dialog";

interface Nota {
  id: string;
  numero: string | null;
  numero_nfse: string | null;
  nfsio_id: string | null;
  asaas_invoice_id: string | null;
  nfse_provider: string | null;
  pdf_url: string | null;
  email_enviado: boolean;
  competencia: string;
  valor: number;
  aliquota_iss: number | null;
  codigo_servico: string | null;
  descricao: string;
  status: "PENDENTE" | "EMITIDA" | "PAGA" | "CANCELADA";
  data_emissao: string | null;
  data_vencimento: string | null;
  observacoes: string | null;
  cliente_id: string;
  contrato_id: string | null;
  recebivel_id: string | null;
  nfse_chave_acesso: string | null;
  nfse_rejeicao: string | null;
  tem_xml_nfse: boolean;
  cliente: { id: string; nome: string };
  contrato: { id: string; titulo: string } | null;
}

interface Recebivel {
  id: string;
  descricao: string;
  valor: number;
  data_vencimento: string;
  status: string;
  numero_parcela: number | null;
  total_parcelas: number | null;
  cliente_id: string;
  contrato_id: string | null;
  cliente: { id: string; nome: string };
  contrato: { id: string; titulo: string; juros_ao_mes_percentual: number | null; multa_percentual: number | null } | null;
}

interface KpiData {
  valor: number;
  count: number;
}

interface Props {
  notas: Nota[];
  recebiveis: Recebivel[];
  clientes: { id: string; nome: string }[];
  contratos: { id: string; titulo: string }[];
  kpis: Record<string, KpiData>;
  mes: number;
  ano: number;
  filtros: { cliente_id: string; status: string };
  configFiscal: { codigo_servico_padrao: string; aliquota_iss_padrao: number | null };
  nfse: ConfigNfse;
}

const schemaCreate = z.object({
  cliente_id: z.string().min(1, "Cliente obrigatório"),
  contrato_id: z.string().optional(),
  numero: z.string().optional(),
  competencia: z.string().min(1, "Competência obrigatória"),
  valor: z.string().min(1, "Valor obrigatório"),
  descricao: z.string().min(1, "Descrição obrigatória"),
  data_emissao: z.string().optional(),
  data_vencimento: z.string().optional(),
  observacoes: z.string().optional(),
});
type FormCreate = z.input<typeof schemaCreate>;

const schemaEmitir = z.object({
  numero: z.string().optional(),
  data_emissao: z.string().min(1, "Data de emissão obrigatória"),
  data_vencimento: z.string().optional(),
  usar_nfsio: z.boolean().optional(),
  usar_asaas: z.boolean().optional(),
  codigo_servico: z.string().optional(),
  aliquota_iss: z.coerce.number().optional(),
});
type FormEmitir = z.input<typeof schemaEmitir>;

const schemaRefaturarFat = z.object({
  juros_valor: z.coerce.number().min(0).default(0),
  multa_valor: z.coerce.number().min(0).default(0),
  desconto_valor: z.coerce.number().min(0).default(0),
  nova_data_vencimento: z.string().min(1, "Nova data obrigatória"),
  observacoes: z.string().optional(),
});
type FormRefaturarFat = z.input<typeof schemaRefaturarFat>;

const MESES = [
  "Jan", "Fev", "Mar", "Abr", "Mai", "Jun",
  "Jul", "Ago", "Set", "Out", "Nov", "Dez",
];

const STATUS_BADGE: Record<string, string> = {
  PENDENTE: "bg-slate-100 text-slate-600",
  EMITIDA: "bg-blue-100 text-blue-700",
  PAGA: "bg-emerald-100 text-emerald-700",
  CANCELADA: "bg-red-100 text-red-700",
};

const STATUS_LABEL: Record<string, string> = {
  PENDENTE: "Pendente",
  EMITIDA: "Emitida",
  PAGA: "Paga",
  CANCELADA: "Cancelada",
};

function fmtMoney(v: number) {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export default function FaturamentoClient({
  notas,
  recebiveis,
  clientes,
  contratos,
  kpis,
  mes,
  ano,
  filtros,
  configFiscal,
  nfse,
}: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [aba, setAba] = useState<"a-faturar" | "faturadas">("a-faturar");
  const [modalAberto, setModalAberto] = useState(false);
  const [notaEditando, setNotaEditando] = useState<Nota | null>(null);
  const [modalEmitir, setModalEmitir] = useState<Nota | null>(null);
  const [confirmarAcao, setConfirmarAcao] = useState<{
    tipo: "baixar" | "cancelar" | "excluir";
    nota: Nota;
  } | null>(null);
  const [modalRefaturarFat, setModalRefaturarFat] = useState<Recebivel | null>(null);
  const [modalNfse, setModalNfse] = useState<Nota | null>(null);
  const [cancelarNfse, setCancelarNfse] = useState<Nota | null>(null);
  const cert = situacaoCertificado(nfse.certificadoValidade);

  const baixarXml = (id: string) => {
    startTransition(async () => {
      const r = await xmlNfse(id);
      if (!r.ok) return void toast.error(r.error);
      const url = URL.createObjectURL(new Blob([r.xml], { type: "application/xml" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = r.nome;
      a.click();
      URL.revokeObjectURL(url);
    });
  };

  const formCreate = useForm<FormCreate>({
    resolver: zodResolver(schemaCreate),
    defaultValues: {
      cliente_id: "",
      contrato_id: "",
      numero: "",
      competencia: `${ano}-${String(mes + 1).padStart(2, "0")}-01`,
      valor: "",
      descricao: "",
      data_emissao: "",
      data_vencimento: "",
      observacoes: "",
    },
  });

  const formEmitir = useForm<FormEmitir>({
    resolver: zodResolver(schemaEmitir),
    defaultValues: { numero: "", data_emissao: "", data_vencimento: "" },
  });

  // Filtros locais
  const [filtroCliente, setFiltroCliente] = useState(filtros.cliente_id);
  const [filtroStatus, setFiltroStatus] = useState(filtros.status);

  const aplicarFiltros = () => {
    const p = new URLSearchParams();
    p.set("mes", String(mes));
    p.set("ano", String(ano));
    if (filtroCliente) p.set("cliente_id", filtroCliente);
    if (filtroStatus) p.set("status", filtroStatus);
    router.push(`/faturamento?${p.toString()}`);
  };

  const navMes = (delta: number) => {
    let novoMes = mes + delta;
    let novoAno = ano;
    if (novoMes > 11) { novoMes = 0; novoAno++; }
    if (novoMes < 0) { novoMes = 11; novoAno--; }
    router.push(`/faturamento?mes=${novoMes}&ano=${novoAno}`);
  };

  const abrirNova = () => {
    setNotaEditando(null);
    formCreate.reset({
      cliente_id: "",
      contrato_id: "",
      numero: "",
      competencia: `${ano}-${String(mes + 1).padStart(2, "0")}-01`,
      valor: "",
      descricao: "",
      data_emissao: "",
      data_vencimento: "",
      observacoes: "",
    });
    setModalAberto(true);
  };

  const abrirEditar = (nota: Nota) => {
    setNotaEditando(nota);
    formCreate.reset({
      cliente_id: nota.cliente_id,
      contrato_id: nota.contrato_id ?? "",
      numero: nota.numero ?? "",
      competencia: nota.competencia.slice(0, 10),
      valor: String(nota.valor),
      descricao: nota.descricao,
      data_emissao: nota.data_emissao?.slice(0, 10) ?? "",
      data_vencimento: nota.data_vencimento?.slice(0, 10) ?? "",
      observacoes: nota.observacoes ?? "",
    });
    setModalAberto(true);
  };

  const handleSalvar = formCreate.handleSubmit((data) => {
    startTransition(async () => {
      const payload = { ...data, valor: parseFloat(data.valor) };
      if (notaEditando) {
        await editarNota(notaEditando.id, payload);
      } else {
        await criarNota(payload);
      }
      setModalAberto(false);
      router.refresh();
    });
  });

  const handleEmitir = formEmitir.handleSubmit((data) => {
    if (!modalEmitir) return;
    startTransition(async () => {
      await emitirNota(modalEmitir.id, data);
      setModalEmitir(null);
      router.refresh();
    });
  });

  const handleEnviarEmail = (id: string) => {
    startTransition(async () => {
      try {
        await enviarNotaPorEmail(id);
        toast.success("E-mail enviado com sucesso");
        router.refresh();
      } catch (e: unknown) { toast.error(e instanceof Error ? e.message : "Erro ao enviar e-mail"); }
    });
  };

  const handleSincronizarNfse = (id: string) => {
    startTransition(async () => {
      const r = await sincronizarNfse(id);
      if (!r.ok) return void toast.error(r.error);
      toast.success(r.cancelada ? "A NFS-e consta como cancelada na Sefin Nacional" : "NFS-e atualizada: ativa na Sefin Nacional");
      router.refresh();
    });
  };

  const handleConsultarNfse = (id: string) => {
    startTransition(async () => {
      try {
        const res = await consultarStatusNfse(id);
        toast.success(`NFS-e status: ${res.status}`);
        router.refresh();
      } catch (e: unknown) { toast.error(e instanceof Error ? e.message : "Erro ao consultar NFS-e"); }
    });
  };

  const handleConfirmar = () => {
    if (!confirmarAcao) return;
    startTransition(async () => {
      if (confirmarAcao.tipo === "baixar") await baixarNota(confirmarAcao.nota.id);
      if (confirmarAcao.tipo === "cancelar") await cancelarNota(confirmarAcao.nota.id);
      if (confirmarAcao.tipo === "excluir") await excluirNota(confirmarAcao.nota.id);
      setConfirmarAcao(null);
      router.refresh();
    });
  };

  const handleGerarRecebivel = (id: string) => {
    startTransition(async () => {
      await gerarRecebivel(id);
      router.refresh();
    });
  };

  const handleGerarNF = (recebivelId: string) => {
    startTransition(async () => {
      try {
        await gerarNFdeRecebivel(recebivelId);
        toast.success("Nota fiscal criada — edite e emita quando pronto");
        setAba("faturadas");
        router.refresh();
      } catch (e: unknown) {
        toast.error(e instanceof Error ? e.message : "Erro ao gerar nota fiscal");
      }
    });
  };

  const formRefaturarFatForm = useForm<FormRefaturarFat>({
    resolver: zodResolver(schemaRefaturarFat),
  });
  const jurosWatchFat = Number(formRefaturarFatForm.watch("juros_valor") ?? 0);
  const multaWatchFat = Number(formRefaturarFatForm.watch("multa_valor") ?? 0);
  const descontoWatchFat = Number(formRefaturarFatForm.watch("desconto_valor") ?? 0);
  const novoTotalFat = modalRefaturarFat
    ? modalRefaturarFat.valor + jurosWatchFat + multaWatchFat - descontoWatchFat
    : 0;

  const abrirRefaturarFat = (r: Recebivel) => {
    let jurosPreCalc = 0;
    let multaPreCalc = 0;
    if (r.contrato) {
      const diasAtraso = new Date(r.data_vencimento) < new Date()
        ? Math.floor((new Date().getTime() - new Date(r.data_vencimento).getTime()) / (1000 * 60 * 60 * 24))
        : 0;
      if (r.contrato.juros_ao_mes_percentual && diasAtraso > 0) {
        jurosPreCalc = Math.round(r.valor * (r.contrato.juros_ao_mes_percentual / 100) * (diasAtraso / 30) * 100) / 100;
      }
      if (r.contrato.multa_percentual) {
        multaPreCalc = Math.round(r.valor * (r.contrato.multa_percentual / 100) * 100) / 100;
      }
    }
    formRefaturarFatForm.reset({
      juros_valor: jurosPreCalc,
      multa_valor: multaPreCalc,
      desconto_valor: 0,
      nova_data_vencimento: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
      observacoes: "",
    });
    setModalRefaturarFat(r);
  };

  const onSubmitRefaturarFat = formRefaturarFatForm.handleSubmit((data) => {
    if (!modalRefaturarFat) return;
    startTransition(async () => {
      try {
        await refaturarRecebivel(modalRefaturarFat.id, data);
        toast.success("Recebível refaturado — o novo lançamento aparecerá na lista");
        setModalRefaturarFat(null);
        router.refresh();
      } catch (e: unknown) {
        toast.error(e instanceof Error ? e.message : "Erro ao refaturar");
      }
    });
  });

  const lote = useSelecaoEmLote(notas.filter((item) => item.status === "PENDENTE").map((item) => ({ id: item.id, nome: item.descricao })));

  const totalFaturado = notas
    .filter((n) => n.status !== "CANCELADA")
    .reduce((s, n) => s + n.valor, 0);

  return (
    <div className="p-6 space-y-6">
      {/* Cabeçalho */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Receipt className="size-5 text-primary" />
          <h1 className="text-2xl font-bold">Faturamento</h1>
          <div className="flex items-center gap-1 ml-2">
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => navMes(-1)}>
              <ChevronLeft className="size-4" />
            </Button>
            <span className="text-sm font-medium w-28 text-center">
              {MESES[mes]} {ano}
            </span>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => navMes(1)}>
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>
        <Button size="sm" onClick={abrirNova}>
          <Plus className="size-4 mr-1.5" />
          Nova Nota
        </Button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {(["PENDENTE", "EMITIDA", "PAGA", "CANCELADA"] as const).map((s) => (
          <div key={s} className="border border-border rounded-lg p-4 bg-card">
            <Badge className={`${STATUS_BADGE[s]} border-0 text-xs mb-2`} variant="outline">
              {STATUS_LABEL[s]}
            </Badge>
            <p className="text-xl font-bold">{fmtMoney(kpis[s]?.valor ?? 0)}</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {kpis[s]?.count ?? 0} nota{(kpis[s]?.count ?? 0) !== 1 ? "s" : ""}
            </p>
          </div>
        ))}
      </div>

      {nfse.configurado && nfse.certificadoValidade && cert.alerta && (
        <div className={`flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm ${cert.vencido ? "border-red-200 bg-red-50 text-red-800" : "border-amber-200 bg-amber-50 text-amber-800"}`}>
          <AlertCircle className="size-4 shrink-0" />
          <span>
            {cert.vencido
              ? "O certificado digital venceu — a emissão de NFS-e está bloqueada."
              : `O certificado digital vence em ${cert.dias} dia${cert.dias === 1 ? "" : "s"}.`}{" "}
            <Link href="/tributacao" className="underline font-medium">Enviar o certificado renovado</Link>
          </span>
        </div>
      )}

      {/* Abas flutuantes */}
      <div className="flex gap-1 border-b border-border">
        <button
          onClick={() => setAba("a-faturar")}
          className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
            aba === "a-faturar"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Clock className="size-4" />
          A Faturar
          {recebiveis.length > 0 && (
            <span className="ml-1 inline-flex items-center justify-center rounded-full bg-amber-100 text-amber-700 text-xs font-semibold px-1.5 py-0.5 min-w-[1.25rem]">
              {recebiveis.length}
            </span>
          )}
        </button>
        <button
          onClick={() => setAba("faturadas")}
          className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
            aba === "faturadas"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Receipt className="size-4" />
          Faturadas
          {notas.length > 0 && (
            <span className="ml-1 inline-flex items-center justify-center rounded-full bg-slate-100 text-slate-600 text-xs font-semibold px-1.5 py-0.5 min-w-[1.25rem]">
              {notas.length}
            </span>
          )}
        </button>
      </div>

      {/* ── ABA: A Faturar ──────────────────────────────────────────────── */}
      {aba === "a-faturar" && (
        <div className="space-y-4">
          {recebiveis.length === 0 ? (
            <div className="border border-border rounded-lg p-12 text-center bg-card">
              <CheckCircle className="size-10 text-emerald-500 mx-auto mb-3" />
              <p className="font-medium text-foreground">Tudo faturado!</p>
              <p className="text-sm text-muted-foreground mt-1">
                Nenhum recebível pendente de NF neste mês.
              </p>
            </div>
          ) : (
            <div className="border border-border rounded-lg overflow-hidden bg-card">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40">
                    <th className="text-left px-4 py-3 font-medium text-muted-foreground">Cliente</th>
                    <th className="text-left px-4 py-3 font-medium text-muted-foreground">Descrição / Contrato</th>
                    <th className="text-left px-4 py-3 font-medium text-muted-foreground">Parcela</th>
                    <th className="text-left px-4 py-3 font-medium text-muted-foreground">Vencimento</th>
                    <th className="text-right px-4 py-3 font-medium text-muted-foreground">Valor</th>
                    <th className="text-left px-4 py-3 font-medium text-muted-foreground">Status</th>
                    <th className="w-28" />
                  </tr>
                </thead>
                <tbody>
                  {recebiveis.map((r) => (
                    <tr key={r.id} className="border-b border-border last:border-0 hover:bg-muted/20 transition-colors">
                      <td className="px-4 py-3 font-medium">{r.cliente.nome}</td>
                      <td className="px-4 py-3 text-muted-foreground">
                        <span className="block">{r.descricao}</span>
                        {r.contrato && (
                          <span className="text-xs text-primary/70">{r.contrato.titulo}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {r.numero_parcela
                          ? `${r.numero_parcela}${r.total_parcelas ? `/${r.total_parcelas}` : ""}`
                          : "—"}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {new Date(r.data_vencimento).toLocaleDateString("pt-BR")}
                        {new Date(r.data_vencimento) < new Date() && (
                          <AlertCircle className="size-3.5 text-destructive inline ml-1" />
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-medium">{fmtMoney(r.valor)}</td>
                      <td className="px-4 py-3">
                        {(() => {
                          const isVenc = r.status === "VENCIDO" || new Date(r.data_vencimento) < new Date();
                          return (
                            <Badge variant="outline" className={isVenc ? "bg-red-50 text-red-700 border-0 text-xs" : "bg-slate-50 text-slate-600 border-0 text-xs"}>
                              {isVenc ? "Vencido" : "Pendente"}
                            </Badge>
                          );
                        })()}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex gap-1">
                          <Button
                            size="sm"
                            className="h-7 text-xs gap-1"
                            disabled={isPending}
                            onClick={() => handleGerarNF(r.id)}
                          >
                            <FilePlus2 className="size-3.5" />
                            Gerar NF
                          </Button>
                          {(r.status === "VENCIDO" || new Date(r.data_vencimento) < new Date()) && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs gap-1 text-amber-600 border-amber-300 hover:bg-amber-50"
                              disabled={isPending}
                              onClick={() => abrirRefaturarFat(r)}
                            >
                              <RefreshCw className="size-3.5" />
                              Refaturar
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="px-4 py-3 border-t border-border bg-muted/20 flex justify-between items-center text-sm">
                <span className="text-muted-foreground">{recebiveis.length} recebível{recebiveis.length !== 1 ? "s" : ""} a faturar</span>
                <span className="font-semibold">
                  Total: {fmtMoney(recebiveis.reduce((s, r) => s + r.valor, 0))}
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── ABA: Faturadas ──────────────────────────────────────────────── */}
      {aba === "faturadas" && (
        <div className="space-y-4">

      {/* Filtros */}
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label className="text-xs">Cliente</Label>
          <Select value={filtroCliente} onValueChange={(v) => setFiltroCliente(v ?? "")}>
            <SelectTrigger className="w-44 h-8 text-sm">
              <SelectValue placeholder="Todos">
                {(value: string | null) => value ? (clientes.find((c) => c.id === value)?.nome ?? value) : undefined}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">Todos</SelectItem>
              {clientes.map((c) => (
                <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Status</Label>
          <Select value={filtroStatus} onValueChange={(v) => setFiltroStatus(v ?? "")}>
            <SelectTrigger className="w-36 h-8 text-sm">
              <SelectValue placeholder="Todos">
                {(value: string | null) => value ? (STATUS_LABEL[value] ?? value) : undefined}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">Todos</SelectItem>
              <SelectItem value="PENDENTE">Pendente</SelectItem>
              <SelectItem value="EMITIDA">Emitida</SelectItem>
              <SelectItem value="PAGA">Paga</SelectItem>
              <SelectItem value="CANCELADA">Cancelada</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button size="sm" className="h-8" onClick={aplicarFiltros}>Filtrar</Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-8"
          onClick={() => {
            setFiltroCliente("");
            setFiltroStatus("");
            router.push(`/faturamento?mes=${mes}&ano=${ano}`);
          }}
        >
          Limpar
        </Button>
        <div className="ml-auto text-sm text-muted-foreground">
          Total: <span className="font-semibold">{fmtMoney(totalFaturado)}</span>
        </div>
      </div>

      {/* Tabela */}
      <BarraSelecaoEmLote quantidade={lote.selecionados.length} limpar={lote.limpar}>
        <BotaoExclusaoEmLote tipo="notasFiscais" itens={lote.selecionados} onConcluido={lote.remover} />
      </BarraSelecaoEmLote>
      <div className="border border-border rounded-lg overflow-hidden">
        {notas.length === 0 ? (
          <div className="py-16 text-center text-sm text-muted-foreground">
            Nenhuma nota fiscal neste período.
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-muted text-xs text-muted-foreground">
              <tr>
                <th className="w-8 pl-3">{lote.selecionarTodos}</th>
                <th className="px-4 py-2.5 text-left font-medium">NF / Descrição</th>
                <th className="px-4 py-2.5 text-left font-medium">Cliente</th>
                <th className="px-4 py-2.5 text-left font-medium">Competência</th>
                <th className="px-4 py-2.5 text-left font-medium">Valor</th>
                <th className="px-4 py-2.5 text-left font-medium">Status</th>
                <th className="px-4 py-2.5 text-left font-medium">Vencimento</th>
                <th className="px-3 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {notas.map((nota) => (
                <tr
                  key={nota.id}
                  className="hover:bg-muted/40 cursor-pointer"
                  onClick={() => nota.status === "PENDENTE" && abrirEditar(nota)}
                >
                  <td className="w-8 pl-3" onClick={(event) => event.stopPropagation()}>{lote.seletor(nota.id, nota.descricao)}</td>
                  <td className="px-4 py-2.5">
                    <p className="font-medium">{nota.descricao}</p>
                    {nota.numero && (
                      <p className="text-xs text-muted-foreground">NF {nota.numero}</p>
                    )}
                    {nota.status === "PENDENTE" && nota.nfse_rejeicao && (
                      <p className="text-xs text-red-600 line-clamp-1" title={nota.nfse_rejeicao}>NFS-e não emitida: {nota.nfse_rejeicao}</p>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-muted-foreground">{nota.cliente.nome}</td>
                  <td className="px-4 py-2.5 text-muted-foreground">
                    {MESES[new Date(nota.competencia).getMonth()]}{" "}
                    {new Date(nota.competencia).getFullYear()}
                  </td>
                  <td className="px-4 py-2.5 font-semibold tabular-nums">
                    {fmtMoney(nota.valor)}
                  </td>
                  <td className="px-4 py-2.5">
                    <Badge
                      className={`${STATUS_BADGE[nota.status]} border-0 text-xs`}
                      variant="outline"
                    >
                      {STATUS_LABEL[nota.status]}
                    </Badge>
                  </td>
                  <td className="px-4 py-2.5 text-muted-foreground text-xs">
                    {nota.data_vencimento
                      ? new Date(nota.data_vencimento).toLocaleDateString("pt-BR")
                      : "—"}
                  </td>
                  <td
                    className="px-3 py-2.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center gap-1">
                      {nota.status === "PENDENTE" && nfse.configurado && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-xs text-primary hover:text-primary"
                          disabled={isPending}
                          title="Emitir NFS-e pelo Emissor Nacional"
                          onClick={() => setModalNfse(nota)}
                        >
                          <FileCheck2 className="size-3.5 mr-1" />
                          NFS-e
                        </Button>
                      )}
                      {nota.status === "PENDENTE" && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-xs text-blue-600 hover:text-blue-700"
                          disabled={isPending}
                          onClick={() => {
                            formEmitir.reset({
                              numero: "",
                              data_emissao: "",
                              data_vencimento: "",
                              codigo_servico: nota.codigo_servico ?? configFiscal.codigo_servico_padrao ?? "",
                              aliquota_iss: nota.aliquota_iss ?? configFiscal.aliquota_iss_padrao ?? undefined,
                            });
                            setModalEmitir(nota);
                          }}
                        >
                          <SendHorizonal className="size-3.5 mr-1" />
                          Emitir
                        </Button>
                      )}
                      {nota.status === "EMITIDA" && (
                        <>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs text-emerald-600 hover:text-emerald-700"
                            disabled={isPending}
                            onClick={() => setConfirmarAcao({ tipo: "baixar", nota })}
                          >
                            <CheckCircle className="size-3.5 mr-1" />
                            Pagar
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs"
                            disabled={isPending}
                            onClick={() => handleGerarRecebivel(nota.id)}
                          >
                            <ArrowDownCircle className="size-3.5 mr-1" />
                            Recebível
                          </Button>
                          {nota.pdf_url && (
                            <a href={nota.pdf_url} target="_blank" rel="noopener noreferrer">
                              <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-primary hover:text-primary">
                                <FileDown className="size-3.5 mr-1" /> PDF
                              </Button>
                            </a>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            className={`h-7 px-2 text-xs ${nota.email_enviado ? "text-green-600" : "text-muted-foreground hover:text-foreground"}`}
                            disabled={isPending}
                            title={nota.email_enviado ? "E-mail já enviado" : "Enviar por e-mail"}
                            onClick={() => handleEnviarEmail(nota.id)}
                          >
                            <Mail className="size-3.5 mr-1" />
                            {nota.email_enviado ? "Reenviar e-mail" : "E-mail"}
                          </Button>
                          {nota.nfsio_id && (
                            <Button
                              size="sm" variant="ghost" className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                              disabled={isPending} title="Atualizar status NFS-e"
                              onClick={() => handleConsultarNfse(nota.id)}
                            >
                              <RefreshCw className="size-3.5" />
                            </Button>
                          )}
                        </>
                      )}
                      {nota.status === "PAGA" && nota.nfse_provider === "nacional" && nota.tem_xml_nfse && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className={`h-7 px-2 text-xs ${nota.email_enviado ? "text-green-600" : "text-muted-foreground hover:text-foreground"}`}
                          disabled={isPending}
                          title={nota.email_enviado ? "E-mail já enviado" : "Enviar NFS-e por e-mail"}
                          onClick={() => handleEnviarEmail(nota.id)}
                        >
                          <Mail className="size-3.5 mr-1" />
                          {nota.email_enviado ? "Reenviar e-mail" : "E-mail"}
                        </Button>
                      )}
                      {nota.status !== "PENDENTE" && nota.tem_xml_nfse && (
                        <>
                          {nota.nfse_provider === "nacional" && (
                            <a href={`/api/nfse/${nota.id}/danfse`} target="_blank" rel="noopener noreferrer" title="DANFSe em PDF">
                              <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-primary hover:text-primary">
                                <FileDown className="size-3.5 mr-1" /> DANFSe
                              </Button>
                            </a>
                          )}
                          <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-primary hover:text-primary"
                            disabled={isPending} onClick={() => baixarXml(nota.id)} title="Baixar XML da NFS-e">
                            <FileCode2 className="size-3.5 mr-1" /> XML
                          </Button>
                        </>
                      )}
                      {nota.status !== "PENDENTE" && nota.nfse_provider === "nacional" && nota.nfse_chave_acesso && (
                        <Button
                          size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-foreground"
                          disabled={isPending} title="Consultar situação na Sefin Nacional"
                          onClick={() => handleSincronizarNfse(nota.id)}
                        >
                          <RefreshCw className="size-3.5" />
                        </Button>
                      )}
                      {nota.status !== "PAGA" && nota.status !== "CANCELADA" && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                          disabled={isPending}
                          title={nota.status === "PENDENTE" ? "Excluir" : nota.nfse_provider === "nacional" ? "Cancelar NFS-e" : "Cancelar"}
                          onClick={() =>
                            nota.status === "EMITIDA" && nota.nfse_provider === "nacional" && nota.nfse_chave_acesso
                              ? setCancelarNfse(nota)
                              : setConfirmarAcao({ tipo: nota.status === "PENDENTE" ? "excluir" : "cancelar", nota })
                          }
                        >
                          {nota.status === "PENDENTE" ? (
                            <Trash2 className="size-3.5" />
                          ) : (
                            <XCircle className="size-3.5" />
                          )}
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      </div>
      )}

      {/* Modal criar/editar nota */}
      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{notaEditando ? "Editar Nota" : "Nova Nota Fiscal"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSalvar} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1 col-span-2">
                <Label>Descrição / Serviço *</Label>
                <Input {...formCreate.register("descricao")} placeholder="Ex: Consultoria financeira" />
                {formCreate.formState.errors.descricao && (
                  <p className="text-xs text-destructive">{formCreate.formState.errors.descricao.message}</p>
                )}
              </div>
              <div className="space-y-1 col-span-2">
                <Label>Cliente *</Label>
                <Select
                  value={formCreate.watch("cliente_id") ?? ""}
                  onValueChange={(v) => formCreate.setValue("cliente_id", v ?? "")}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione">
                      {(value: string | null) => value ? (clientes.find((c) => c.id === value)?.nome ?? value) : undefined}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {clientes.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {formCreate.formState.errors.cliente_id && (
                  <p className="text-xs text-destructive">{formCreate.formState.errors.cliente_id.message}</p>
                )}
              </div>
              <div className="space-y-1">
                <Label>Contrato</Label>
                <Select
                  value={formCreate.watch("contrato_id") ?? ""}
                  onValueChange={(v) => formCreate.setValue("contrato_id", v ?? undefined)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Nenhum">
                      {(value: string | null) => value ? (contratos.find((c) => c.id === value)?.titulo ?? value) : undefined}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">Nenhum</SelectItem>
                    {contratos.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.titulo}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Competência *</Label>
                <Input type="month" {...formCreate.register("competencia")} />
                {formCreate.formState.errors.competencia && (
                  <p className="text-xs text-destructive">{formCreate.formState.errors.competencia.message}</p>
                )}
              </div>
              <div className="space-y-1">
                <Label>Valor (R$) *</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="0,00"
                  {...formCreate.register("valor")}
                />
                {formCreate.formState.errors.valor && (
                  <p className="text-xs text-destructive">{formCreate.formState.errors.valor.message}</p>
                )}
              </div>
              <div className="space-y-1">
                <Label>Número NF</Label>
                <Input placeholder="Ex: 00123" {...formCreate.register("numero")} />
              </div>
              <div className="space-y-1">
                <Label>Data de Emissão</Label>
                <Input type="date" {...formCreate.register("data_emissao")} />
              </div>
              <div className="space-y-1">
                <Label>Vencimento</Label>
                <Input type="date" {...formCreate.register("data_vencimento")} />
              </div>
              <div className="space-y-1 col-span-2">
                <Label>Observações</Label>
                <Textarea rows={2} {...formCreate.register("observacoes")} />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalAberto(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={isPending}>
                {notaEditando ? "Salvar" : "Criar"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal emitir NF */}
      <Dialog open={!!modalEmitir} onOpenChange={() => setModalEmitir(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Emitir Nota Fiscal</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleEmitir} className="space-y-4">
            <div className="space-y-1">
              <Label>Número da NF</Label>
              <Input placeholder="Ex: 00124" {...formEmitir.register("numero")} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Data de Emissão *</Label>
                <Input type="date" {...formEmitir.register("data_emissao")} />
                {formEmitir.formState.errors.data_emissao && (
                  <p className="text-xs text-destructive">{formEmitir.formState.errors.data_emissao.message}</p>
                )}
              </div>
              <div className="space-y-1">
                <Label>Vencimento</Label>
                <Input type="date" {...formEmitir.register("data_vencimento")} />
              </div>
            </div>

            {/* Emissão eletrônica */}
            <div className="rounded-md border p-3 space-y-3">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Emissão eletrônica de NFS-e</p>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="usar_nfsio"
                  className="accent-primary"
                  {...formEmitir.register("usar_nfsio")}
                  onChange={(e) => {
                    formEmitir.setValue("usar_nfsio", e.target.checked);
                    if (e.target.checked) formEmitir.setValue("usar_asaas", false);
                  }}
                />
                <label htmlFor="usar_nfsio" className="text-sm font-medium cursor-pointer">
                  Emitir NFS-e via NFSe.io
                </label>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="usar_asaas"
                  className="accent-primary"
                  {...formEmitir.register("usar_asaas")}
                  onChange={(e) => {
                    formEmitir.setValue("usar_asaas", e.target.checked);
                    if (e.target.checked) formEmitir.setValue("usar_nfsio", false);
                  }}
                />
                <label htmlFor="usar_asaas" className="text-sm font-medium cursor-pointer">
                  Emitir NFS-e via Asaas
                </label>
              </div>

              {(formEmitir.watch("usar_nfsio") || formEmitir.watch("usar_asaas")) && (
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1">
                    <Label className="text-xs">Código do serviço (LC 116)</Label>
                    <Input {...formEmitir.register("codigo_servico")} placeholder="Ex.: 17.01" className="h-8 text-sm" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Alíquota ISS (%)</Label>
                    <Input {...formEmitir.register("aliquota_iss")} type="number" step="0.01" placeholder="5.00" className="h-8 text-sm" />
                  </div>
                </div>
              )}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalEmitir(null)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={isPending}>
                <SendHorizonal className="size-4 mr-1.5" />
                Emitir
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal refaturar */}
      <Dialog open={!!modalRefaturarFat} onOpenChange={(v) => !v && setModalRefaturarFat(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Refaturar recebível vencido</DialogTitle>
          </DialogHeader>
          <form onSubmit={onSubmitRefaturarFat} className="space-y-3">
            {modalRefaturarFat && (
              <div className="rounded-lg bg-muted/40 border px-3 py-2 text-sm space-y-0.5">
                <p className="font-medium truncate">{modalRefaturarFat.descricao}</p>
                <p className="text-muted-foreground text-xs">
                  Valor original: <strong>{fmtMoney(modalRefaturarFat.valor)}</strong> · Vencido em: {new Date(modalRefaturarFat.data_vencimento).toLocaleDateString("pt-BR")}
                </p>
              </div>
            )}
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Juros (R$)</Label>
                <Input type="number" step="0.01" min={0} placeholder="0,00" {...formRefaturarFatForm.register("juros_valor")} className="h-8 text-sm" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Multa (R$)</Label>
                <Input type="number" step="0.01" min={0} placeholder="0,00" {...formRefaturarFatForm.register("multa_valor")} className="h-8 text-sm" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Desconto (R$)</Label>
                <Input type="number" step="0.01" min={0} placeholder="0,00" {...formRefaturarFatForm.register("desconto_valor")} className="h-8 text-sm" />
              </div>
            </div>
            {modalRefaturarFat && (
              <div className="rounded-lg bg-primary/5 border border-primary/20 px-3 py-2 text-sm flex justify-between items-center">
                <span className="text-muted-foreground">Novo total:</span>
                <span className={`font-bold text-base ${novoTotalFat <= 0 ? "text-destructive" : "text-primary"}`}>
                  {fmtMoney(Math.max(0, novoTotalFat))}
                </span>
              </div>
            )}
            <div className="space-y-1">
              <Label>Nova data de vencimento *</Label>
              <Input type="date" {...formRefaturarFatForm.register("nova_data_vencimento")} />
              {formRefaturarFatForm.formState.errors.nova_data_vencimento && (
                <p className="text-xs text-destructive">{formRefaturarFatForm.formState.errors.nova_data_vencimento.message}</p>
              )}
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Observações</Label>
              <Input placeholder="Opcional" {...formRefaturarFatForm.register("observacoes")} className="h-8 text-sm" />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalRefaturarFat(null)}>Cancelar</Button>
              <Button type="submit" disabled={isPending || novoTotalFat <= 0}>
                {isPending ? "Refaturando..." : "Refaturar"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal confirmar ação */}
      <Dialog open={!!confirmarAcao} onOpenChange={() => setConfirmarAcao(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {confirmarAcao?.tipo === "excluir" && "Excluir nota?"}
              {confirmarAcao?.tipo === "cancelar" && "Cancelar nota?"}
              {confirmarAcao?.tipo === "baixar" && "Marcar como paga?"}
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {confirmarAcao?.tipo === "excluir" &&
              "A nota será removida permanentemente."}
            {confirmarAcao?.tipo === "cancelar" &&
              "A nota será marcada como cancelada. Esta ação não pode ser desfeita."}
            {confirmarAcao?.tipo === "baixar" &&
              `Confirmar pagamento de ${confirmarAcao ? fmtMoney(confirmarAcao.nota.valor) : ""}?`}
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmarAcao(null)}>
              Cancelar
            </Button>
            <Button
              variant={confirmarAcao?.tipo === "baixar" ? "default" : "destructive"}
              onClick={handleConfirmar}
              disabled={isPending}
            >
              Confirmar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <EmitirNfseDialog nota={modalNfse} config={nfse} onClose={() => setModalNfse(null)} />
      <CancelarNfseDialog nota={cancelarNfse} onClose={() => setCancelarNfse(null)} />
    </div>
  );
}
