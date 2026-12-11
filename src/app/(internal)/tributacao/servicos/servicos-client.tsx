"use client";

import { useMemo, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, Star, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { salvarPerfilTributario, excluirPerfilTributario } from "@/actions/tributacao";
import listaServicos from "@/lib/nfse/tabelas/lista-servicos.json";
import tabelaNbs from "@/lib/nfse/tabelas/nbs.json";
import indOperacao from "@/lib/nfse/tabelas/ind-operacao.json";
import { ROTULO_REGIME, optanteSimples, type RegimeTributario } from "@/lib/regime-tributario";
import { CabecalhoTributacao, classeSelect } from "../navegacao";

const pct = z.string().trim().regex(/^(\d{1,3}([.,]\d{1,4})?)?$/, "Percentual inválido");
const digitos = (n: number, msg: string, obrigatorio = false) =>
  obrigatorio ? z.string().trim().regex(new RegExp(`^\\d{${n}}$`), msg) : z.string().trim().regex(new RegExp(`^(\\d{${n}})?$`), msg);

const schema = z
  .object({
    nome: z.string().trim().min(2, "Informe um nome").max(80),
    padrao: z.boolean(),
    ativo: z.boolean(),
    codigo_trib_nacional: digitos(6, "6 dígitos (item da lista de serviços)", true),
    codigo_trib_municipal: digitos(3, "3 dígitos"),
    codigo_nbs: digitos(9, "9 dígitos"),
    descricao_servico: z.string().max(2000),
    trib_issqn: z.enum(["1", "2", "3", "4"]),
    aliquota_iss: pct,
    ret_issqn: z.enum(["1", "2", "3"]),
    cst_pis_cofins: digitos(2, "2 dígitos"),
    aliquota_pis: pct,
    aliquota_cofins: pct,
    ret_pis_cofins: z.enum(["", "0", "1", "2", "3", "4", "5", "6", "7", "8", "9"]),
    ret_pis: pct,
    ret_cofins: pct,
    ret_irrf: pct,
    ret_csll: pct,
    ret_inss: pct,
    ibscbs_cst: digitos(3, "3 dígitos", true),
    ibscbs_class_trib: digitos(6, "6 dígitos", true),
    ibscbs_ind_operacao: digitos(6, "6 dígitos", true),
    ibscbs_ind_final: z.enum(["0", "1"]),
    ibscbs_tp_oper: z.enum(["", "1", "2", "3", "4", "5"]),
    aliq_ref_cbs: pct,
    aliq_ref_ibs_uf: pct,
    aliq_ref_ibs_mun: pct,
    p_tot_trib_fed: pct,
    p_tot_trib_est: pct,
    p_tot_trib_mun: pct,
  })
  .refine((d) => d.ibscbs_class_trib.startsWith(d.ibscbs_cst), {
    message: "Deve começar pelos 3 dígitos do CST",
    path: ["ibscbs_class_trib"],
  });
type Form = z.infer<typeof schema>;

export interface PerfilLinha {
  id: string;
  notas: number;
  form: Form;
}

const NOVO: Form = {
  nome: "Consultoria empresarial",
  padrao: false,
  ativo: true,
  codigo_trib_nacional: "170101",
  codigo_trib_municipal: "",
  codigo_nbs: "114011900",
  descricao_servico: "",
  trib_issqn: "1",
  aliquota_iss: "",
  ret_issqn: "1",
  cst_pis_cofins: "",
  aliquota_pis: "",
  aliquota_cofins: "",
  ret_pis_cofins: "",
  ret_pis: "",
  ret_cofins: "",
  ret_irrf: "",
  ret_csll: "",
  ret_inss: "",
  ibscbs_cst: "000",
  ibscbs_class_trib: "000001",
  ibscbs_ind_operacao: "100301",
  ibscbs_ind_final: "0",
  ibscbs_tp_oper: "",
  aliq_ref_cbs: "",
  aliq_ref_ibs_uf: "",
  aliq_ref_ibs_mun: "",
  p_tot_trib_fed: "",
  p_tot_trib_est: "",
  p_tot_trib_mun: "",
};

const TRIB_ISSQN: Record<string, string> = { "1": "Tributável", "2": "Imunidade", "3": "Exportação", "4": "Não incidência" };

const nomeServico = new Map(listaServicos.map((s) => [s.c, s.d]));
const nomeNbs = new Map(tabelaNbs.map((s) => [s.c, s.d]));
const nomeIndOp = new Map(indOperacao.map((s) => [s.c, `${s.tipo} — ${s.local}`]));
const virgula = (v: number) => v.toFixed(2).replace(".", ",");
const fmtPct = (v: string) => (v ? `${v.replace(".", ",")}%` : "—");
const somaPct = (...v: string[]) => v.reduce((s, x) => s + (Number(x.replace(",", ".")) || 0), 0);

function Campo({ label, erro, ajuda, className, children }: { label: string; erro?: string; ajuda?: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={`space-y-1 ${className ?? ""}`}>
      <Label className="text-xs">{label}</Label>
      {children}
      {erro ? <p className="text-xs text-destructive">{erro}</p> : ajuda ? <p className="text-xs text-muted-foreground line-clamp-2">{ajuda}</p> : null}
    </div>
  );
}

function Secao({ titulo, descricao, children }: { titulo: string; descricao?: string; children: React.ReactNode }) {
  return (
    <fieldset className="rounded-lg border px-4 pt-3 pb-4 space-y-3">
      <legend className="px-1 text-sm font-semibold">{titulo}</legend>
      {descricao && <p className="text-xs text-muted-foreground -mt-1">{descricao}</p>}
      {children}
    </fieldset>
  );
}

interface Props {
  perfis: PerfilLinha[];
  regime: string;
  sugestaoLP: { aliqPis: number; aliqCofins: number; cargaFederal: number };
}

export default function ServicosClient({ perfis, regime, sugestaoLP }: Props) {
  const [isPending, startTransition] = useTransition();
  const [editando, setEditando] = useState<{ id: string | null } | null>(null);
  const simples = optanteSimples(regime);

  const { register, handleSubmit, reset, watch, getValues, setValue, formState: { errors } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: NOVO,
  });
  const [cTribNac, nbs, indOp, issqnTrib, refCbs, refIbsUf, refIbsMun] = watch([
    "codigo_trib_nacional", "codigo_nbs", "ibscbs_ind_operacao", "trib_issqn", "aliq_ref_cbs", "aliq_ref_ibs_uf", "aliq_ref_ibs_mun",
  ]);
  const refTotal = useMemo(() => somaPct(refCbs, refIbsUf, refIbsMun), [refCbs, refIbsUf, refIbsMun]);

  const preencherPorRegime = () => {
    const opts = { shouldDirty: true, shouldValidate: true } as const;
    const set = (campo: keyof Form, valor: string) => setValue(campo, valor as never, opts);
    if (simples) {
      for (const c of ["cst_pis_cofins", "aliquota_pis", "aliquota_cofins", "ret_pis_cofins", "ret_pis", "ret_cofins", "ret_irrf", "ret_csll", "ret_inss",
        "p_tot_trib_fed", "p_tot_trib_est", "p_tot_trib_mun"] as const) set(c, "");
      toast.success("Federais em branco: no Simples eles são recolhidos no DAS");
      return;
    }
    set("cst_pis_cofins", "01");
    if (regime === "LUCRO_PRESUMIDO") {
      set("aliquota_pis", virgula(sugestaoLP.aliqPis));
      set("aliquota_cofins", virgula(sugestaoLP.aliqCofins));
      set("p_tot_trib_fed", virgula(sugestaoLP.cargaFederal));
    } else {
      set("aliquota_pis", "1,65");
      set("aliquota_cofins", "7,60");
    }
    set("ret_pis_cofins", "");
    set("ret_pis", "0,65");
    set("ret_cofins", "3,00");
    set("ret_irrf", "1,50");
    set("ret_csll", "1,00");
    set("ret_inss", "");
    set("p_tot_trib_est", "0,00");
    const iss = getValues("aliquota_iss");
    if (iss) set("p_tot_trib_mun", iss);
    toast.success(`Preenchido conforme ${ROTULO_REGIME[regime as RegimeTributario] ?? regime} — revise antes de salvar`);
  };

  const abrir = (p: PerfilLinha | null) => {
    reset(p ? p.form : { ...NOVO, padrao: perfis.length === 0 });
    setEditando({ id: p?.id ?? null });
  };

  const salvar = handleSubmit((d) => {
    const n = (v: string) => v.replace(",", ".");
    startTransition(async () => {
      const r = await salvarPerfilTributario(editando?.id ?? null, {
        ...d,
        aliquota_iss: n(d.aliquota_iss),
        aliquota_pis: n(d.aliquota_pis),
        aliquota_cofins: n(d.aliquota_cofins),
        ret_pis: n(d.ret_pis),
        ret_cofins: n(d.ret_cofins),
        ret_irrf: n(d.ret_irrf),
        ret_csll: n(d.ret_csll),
        ret_inss: n(d.ret_inss),
        aliq_ref_cbs: n(d.aliq_ref_cbs),
        aliq_ref_ibs_uf: n(d.aliq_ref_ibs_uf),
        aliq_ref_ibs_mun: n(d.aliq_ref_ibs_mun),
        p_tot_trib_fed: n(d.p_tot_trib_fed),
        p_tot_trib_est: n(d.p_tot_trib_est),
        p_tot_trib_mun: n(d.p_tot_trib_mun),
      });
      if (!r.ok) return void toast.error(r.error);
      toast.success(editando?.id ? "Serviço atualizado" : "Serviço cadastrado");
      setEditando(null);
    });
  });

  const excluir = (p: PerfilLinha) => {
    if (!confirm(`Excluir o serviço "${p.form.nome}"?`)) return;
    startTransition(async () => {
      const r = await excluirPerfilTributario(p.id);
      if (!r.ok) return void toast.error(r.error);
      toast.success("Serviço excluído");
    });
  };

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <CabecalhoTributacao descricao="Códigos e alíquotas usados em cada NFS-e — altere aqui sempre que a legislação mudar" />

      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Regime da empresa: <strong className="text-foreground">{ROTULO_REGIME[regime as RegimeTributario] ?? regime}</strong>.
          Cada serviço reúne a classificação da nota (ISS, federais e IBS/CBS); o marcado como padrão é sugerido no faturamento.
        </p>
        <Button onClick={() => abrir(null)}>
          <Plus className="size-4 mr-1.5" /> Novo serviço
        </Button>
      </div>

      <div className="rounded-xl border bg-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Serviço</TableHead>
              <TableHead>Cód. nacional</TableHead>
              <TableHead>ISS</TableHead>
              <TableHead>PIS / COFINS</TableHead>
              <TableHead>IBS/CBS (CST · cClassTrib)</TableHead>
              <TableHead className="text-right">Notas</TableHead>
              <TableHead className="w-20" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {perfis.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="text-center text-sm text-muted-foreground py-10">
                  Nenhum serviço cadastrado. Cadastre ao menos um para emitir NFS-e.
                </TableCell>
              </TableRow>
            )}
            {perfis.map((p) => (
              <TableRow key={p.id} className={`cursor-pointer ${p.form.ativo ? "" : "opacity-50"}`} onClick={() => abrir(p)}>
                <TableCell>
                  <div className="flex items-center gap-1.5 font-medium">
                    {p.form.padrao && <Star className="size-3.5 fill-accent text-accent" aria-label="Padrão" />}
                    {p.form.nome}
                    {!p.form.ativo && <span className="text-xs font-normal text-muted-foreground">(inativo)</span>}
                  </div>
                </TableCell>
                <TableCell className="text-sm" title={nomeServico.get(p.form.codigo_trib_nacional)}>{p.form.codigo_trib_nacional}</TableCell>
                <TableCell className="text-sm">
                  {p.form.trib_issqn === "1" ? fmtPct(p.form.aliquota_iss) : TRIB_ISSQN[p.form.trib_issqn]}
                  {p.form.ret_issqn !== "1" && <span className="ml-1 text-xs text-amber-700">retido</span>}
                </TableCell>
                <TableCell className="text-sm">{p.form.cst_pis_cofins ? `${fmtPct(p.form.aliquota_pis)} / ${fmtPct(p.form.aliquota_cofins)}` : "—"}</TableCell>
                <TableCell className="text-sm font-mono">{p.form.ibscbs_cst} · {p.form.ibscbs_class_trib}</TableCell>
                <TableCell className="text-right text-sm">{p.notas}</TableCell>
                <TableCell onClick={(e) => e.stopPropagation()}>
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="icon-sm" onClick={() => abrir(p)} aria-label="Editar"><Pencil className="size-3.5" /></Button>
                    <Button variant="ghost" size="icon-sm" className="text-destructive" onClick={() => excluir(p)} disabled={isPending || p.notas > 0} aria-label="Excluir"
                      title={p.notas > 0 ? "Já há notas com este serviço — desative em vez de excluir" : "Excluir"}>
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <datalist id="lista-servicos">{listaServicos.map((s) => <option key={s.c} value={s.c}>{s.d}</option>)}</datalist>
      <datalist id="lista-nbs">{tabelaNbs.map((s) => <option key={s.c} value={s.c}>{s.d}</option>)}</datalist>
      <datalist id="lista-ind-op">{indOperacao.map((s) => <option key={s.c} value={s.c}>{`${s.tipo} — ${s.local}`}</option>)}</datalist>

      <Dialog open={!!editando} onOpenChange={(v) => !v && setEditando(null)}>
        <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader className="flex-row items-center justify-between gap-3 pr-8">
            <DialogTitle>{editando?.id ? "Editar serviço" : "Novo serviço"}</DialogTitle>
            <Button type="button" variant="outline" size="sm" onClick={preencherPorRegime}>
              <Wand2 className="size-3.5 mr-1.5" /> Preencher conforme o regime
            </Button>
          </DialogHeader>

          <form id="form-perfil" onSubmit={salvar} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_auto] gap-4 items-end">
              <Campo label="Nome do serviço *" erro={errors.nome?.message}>
                <Input {...register("nome")} className="h-9" />
              </Campo>
              <label className="flex items-center gap-2 text-sm h-9">
                <input type="checkbox" {...register("padrao")} className="size-4 accent-primary" /> Padrão
              </label>
              <label className="flex items-center gap-2 text-sm h-9">
                <input type="checkbox" {...register("ativo")} className="size-4 accent-primary" /> Ativo
              </label>
            </div>

            <Secao titulo="Identificação do serviço">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Campo label="Código de tributação nacional *" erro={errors.codigo_trib_nacional?.message} ajuda={nomeServico.get(cTribNac) ?? "Item da lista da LC 116 (6 dígitos)"}>
                  <Input {...register("codigo_trib_nacional")} list="lista-servicos" inputMode="numeric" maxLength={6} className="h-9" />
                </Campo>
                <Campo label="Código de tributação municipal" erro={errors.codigo_trib_municipal?.message} ajuda="Só se o município exigir (3 dígitos)">
                  <Input {...register("codigo_trib_municipal")} inputMode="numeric" maxLength={3} className="h-9" />
                </Campo>
                <Campo label="Código NBS" erro={errors.codigo_nbs?.message} ajuda={nomeNbs.get(nbs) ?? "Nomenclatura Brasileira de Serviços (9 dígitos)"}>
                  <Input {...register("codigo_nbs")} list="lista-nbs" inputMode="numeric" maxLength={9} className="h-9" />
                </Campo>
              </div>
              <Campo label="Descrição padrão do serviço" ajuda="Texto sugerido na nota; pode ser complementado em cada emissão">
                <Textarea {...register("descricao_servico")} rows={2} />
              </Campo>
            </Secao>

            <Secao titulo="ISS (municipal)">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Campo label="Tributação do ISS">
                  <select {...register("trib_issqn")} className={classeSelect}>
                    {Object.entries(TRIB_ISSQN).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </Campo>
                <Campo label="Alíquota do ISS (%)" erro={errors.aliquota_iss?.message} ajuda={simples ? "Vai na nota só quando o ISS for retido (mín. 1,8%)" : "Informativa: com convênio ativo, vale a alíquota cadastrada pelo município"}>
                  <Input {...register("aliquota_iss")} inputMode="decimal" placeholder="Ex.: 3,00" disabled={issqnTrib !== "1"} className="h-9" />
                </Campo>
                <Campo label="Retenção do ISS">
                  <select {...register("ret_issqn")} className={classeSelect}>
                    <option value="1">Não retido</option>
                    <option value="2">Retido pelo tomador</option>
                    <option value="3">Retido pelo intermediário</option>
                  </select>
                </Campo>
              </div>
            </Secao>

            <Secao
              titulo="Tributos federais"
              descricao={simples
                ? "Optante do Simples: normalmente fica tudo em branco — os federais são recolhidos no DAS."
                : "PIS/COFINS destacados na nota. O tipo de retenção é definido automaticamente pelos percentuais preenchidos."}
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Campo label="CST PIS/COFINS" erro={errors.cst_pis_cofins?.message} ajuda="2 dígitos. Ex.: 01 tributável">
                  <Input {...register("cst_pis_cofins")} inputMode="numeric" maxLength={2} className="h-9" />
                </Campo>
                <Campo label="Alíquota PIS (%)" erro={errors.aliquota_pis?.message}>
                  <Input {...register("aliquota_pis")} inputMode="decimal" placeholder="Ex.: 0,65" className="h-9" />
                </Campo>
                <Campo label="Alíquota COFINS (%)" erro={errors.aliquota_cofins?.message}>
                  <Input {...register("aliquota_cofins")} inputMode="decimal" placeholder="Ex.: 3,00" className="h-9" />
                </Campo>
                <p className="sm:col-span-3 text-xs font-medium text-muted-foreground -mb-2">
                  Retenções na fonte — aplicadas só quando o tomador é pessoa jurídica e o total passa de R$ 10,00
                </p>
                <Campo label="PIS retido (%)" erro={errors.ret_pis?.message}>
                  <Input {...register("ret_pis")} inputMode="decimal" placeholder="Ex.: 0,65" className="h-9" />
                </Campo>
                <Campo label="COFINS retida (%)" erro={errors.ret_cofins?.message}>
                  <Input {...register("ret_cofins")} inputMode="decimal" placeholder="Ex.: 3,00" className="h-9" />
                </Campo>
                <div className="hidden sm:block" />
                <Campo label="IRRF retido (%)" erro={errors.ret_irrf?.message} ajuda={simples ? undefined : "Consultoria: 1,5%"}>
                  <Input {...register("ret_irrf")} inputMode="decimal" placeholder="Ex.: 1,50" className="h-9" />
                </Campo>
                <Campo label="CSLL retida (%)" erro={errors.ret_csll?.message}>
                  <Input {...register("ret_csll")} inputMode="decimal" placeholder="Ex.: 1,00" className="h-9" />
                </Campo>
                <Campo label="INSS retido (%)" erro={errors.ret_inss?.message} ajuda="Só cessão de mão de obra">
                  <Input {...register("ret_inss")} inputMode="decimal" placeholder="Ex.: 11,00" className="h-9" />
                </Campo>
              </div>
            </Secao>

            {!simples && (
              <Secao titulo="Carga tributária aproximada (Lei 12.741)" descricao="Percentuais informados na nota sobre o valor do serviço. Em branco, a nota sai sem esse detalhamento.">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Campo label="Federal (%)" erro={errors.p_tot_trib_fed?.message} ajuda={regime === "LUCRO_PRESUMIDO" ? `PIS + COFINS + IRPJ + CSLL ≈ ${virgula(sugestaoLP.cargaFederal)}%` : undefined}>
                    <Input {...register("p_tot_trib_fed")} inputMode="decimal" className="h-9" />
                  </Campo>
                  <Campo label="Estadual (%)" erro={errors.p_tot_trib_est?.message}>
                    <Input {...register("p_tot_trib_est")} inputMode="decimal" className="h-9" />
                  </Campo>
                  <Campo label="Municipal (%)" erro={errors.p_tot_trib_mun?.message} ajuda="Normalmente igual à alíquota do ISS">
                    <Input {...register("p_tot_trib_mun")} inputMode="decimal" className="h-9" />
                  </Campo>
                </div>
              </Secao>
            )}

            <Secao titulo="IBS e CBS (Reforma Tributária)" descricao="A Receita calcula os valores de IBS/CBS a partir da classificação abaixo. As alíquotas de referência servem só para estimativas no sistema.">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Campo label="CST IBS/CBS *" erro={errors.ibscbs_cst?.message} ajuda="Ex.: 000 tributação integral">
                  <Input {...register("ibscbs_cst")} inputMode="numeric" maxLength={3} className="h-9 font-mono" />
                </Campo>
                <Campo label="Classificação tributária (cClassTrib) *" erro={errors.ibscbs_class_trib?.message} ajuda="Começa pelo CST. Ex.: 000001">
                  <Input {...register("ibscbs_class_trib")} inputMode="numeric" maxLength={6} className="h-9 font-mono" />
                </Campo>
                <Campo label="Consumidor final?">
                  <select {...register("ibscbs_ind_final")} className={classeSelect}>
                    <option value="0">Não</option>
                    <option value="1">Sim</option>
                  </select>
                </Campo>
                <Campo label="Indicador da operação (cIndOp) *" erro={errors.ibscbs_ind_operacao?.message} ajuda={nomeIndOp.get(indOp) ?? "Define o local de incidência. Ex.: 100301 demais serviços onerosos"} className="sm:col-span-2">
                  <Input {...register("ibscbs_ind_operacao")} list="lista-ind-op" inputMode="numeric" maxLength={6} className="h-9 font-mono" />
                </Campo>
                <Campo label="Operação com ente governamental / imóvel">
                  <select {...register("ibscbs_tp_oper")} className={classeSelect}>
                    <option value="">Não se aplica</option>
                    <option value="1">Fornecimento com pagamento posterior</option>
                    <option value="2">Recebimento do pagamento com fornecimento já realizado</option>
                    <option value="3">Fornecimento com pagamento já realizado</option>
                    <option value="4">Recebimento do pagamento com fornecimento posterior</option>
                    <option value="5">Fornecimento e recebimento concomitantes</option>
                  </select>
                </Campo>
                <Campo label="Alíquota ref. CBS (%)" erro={errors.aliq_ref_cbs?.message}>
                  <Input {...register("aliq_ref_cbs")} inputMode="decimal" placeholder="Ex.: 0,90" className="h-9" />
                </Campo>
                <Campo label="Alíquota ref. IBS estadual (%)" erro={errors.aliq_ref_ibs_uf?.message}>
                  <Input {...register("aliq_ref_ibs_uf")} inputMode="decimal" placeholder="Ex.: 0,10" className="h-9" />
                </Campo>
                <Campo label="Alíquota ref. IBS municipal (%)" erro={errors.aliq_ref_ibs_mun?.message} ajuda={refTotal > 0 ? `Total estimado: ${refTotal.toFixed(2).replace(".", ",")}%` : undefined}>
                  <Input {...register("aliq_ref_ibs_mun")} inputMode="decimal" placeholder="Ex.: 0,00" className="h-9" />
                </Campo>
              </div>
            </Secao>
            <p className="text-xs text-muted-foreground">
              Os valores sugeridos (170101, NBS 114011900, CST 000 / cClassTrib 000001, cIndOp 100301) são um ponto de partida para consultoria — confirme com o contador.
            </p>
          </form>

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditando(null)} disabled={isPending}>Cancelar</Button>
            <Button type="submit" form="form-perfil" disabled={isPending}>{isPending ? "Salvando..." : "Salvar"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
