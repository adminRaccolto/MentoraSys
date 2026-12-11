"use client";

import { useRef, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { FileKey2, ShieldCheck, ShieldAlert, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { salvarDadosFiscais, removerCertificadoFiscal } from "@/actions/tributacao";
import { REGIMES_TRIBUTARIOS, ROTULO_REGIME, optanteSimples, cargaFederalLP } from "@/lib/regime-tributario";
import { EXTENSAO_CERTIFICADO_A1, LIMITE_CERTIFICADO_A1 } from "@/lib/certificado-a1-limite";
import { CabecalhoTributacao, classeSelect } from "./navegacao";

const pct = z.string().trim().regex(/^\d{1,3}([.,]\d{1,2})?$/, "Percentual inválido");
const num = (v: string) => Number(v.replace(/\./g, "").replace(",", ".")) || 0;
const numPct = (v: string) => Number(v.replace(",", ".")) || 0;

const schema = z.object({
  inscricao_municipal: z.string().max(15, "Máximo 15 caracteres"),
  municipio_ibge: z.string().regex(/^\d{7}$/, "Código IBGE tem 7 dígitos"),
  regime_tributario: z.enum(REGIMES_TRIBUTARIOS),
  regime_apuracao_sn: z.enum(["1", "2", "3"]),
  regime_especial: z.enum(["0", "1", "2", "3", "4", "5", "6", "9"]),
  convenio_ativo: z.boolean(),
  aliquota_simples: z.string().regex(/^(\d{1,3}([.,]\d{1,2})?)?$/, "Percentual inválido"),
  ambiente: z.enum(["HOMOLOGACAO", "PRODUCAO"]),
  versao_leiaute: z.enum(["1.01"]),
  serie_dps: z.string().regex(/^\d{1,5}$/, "Série numérica de até 5 dígitos"),
  proximo_dps_homologacao: z.string().regex(/^[1-9]\d*$/, "Número inválido"),
  proximo_dps_producao: z.string().regex(/^[1-9]\d*$/, "Número inválido"),
  lp_aliq_pis: pct,
  lp_aliq_cofins: pct,
  lp_presuncao_irpj: pct,
  lp_presuncao_csll: pct,
  lp_aliq_irpj: pct,
  lp_aliq_irpj_adicional: pct,
  lp_limite_adicional_mensal: z.string().trim().regex(/^\d{1,3}(\.?\d{3})*(,\d{1,2})?$/, "Valor inválido"),
  lp_aliq_csll: pct,
});
type Form = z.infer<typeof schema>;
export type DadosFiscais = Form;

interface Props {
  empresa: { nome: string; cnpj: string; cidade: string; estado: string };
  dados: Form;
  certificado: { titular: string; cnpj: string; validade: string } | null;
}

const REGIMES_ESPECIAIS = [
  ["0", "Nenhum"], ["1", "Ato cooperado (cooperativa)"], ["2", "Estimativa"], ["3", "Microempresa municipal"],
  ["4", "Notário ou registrador"], ["5", "Profissional autônomo"], ["6", "Sociedade de profissionais"], ["9", "Outros"],
];

function Campo({ label, erro, ajuda, children }: { label: string; erro?: string; ajuda?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <Label className="text-xs">{label}</Label>
      {children}
      {erro ? <p className="text-xs text-destructive">{erro}</p> : ajuda ? <p className="text-xs text-muted-foreground">{ajuda}</p> : null}
    </div>
  );
}

export default function DadosFiscaisClient({ empresa, dados, certificado: certInicial }: Props) {
  const [isPending, startTransition] = useTransition();
  const [cert, setCert] = useState(certInicial);
  const [enviandoCert, setEnviandoCert] = useState(false);
  const [senhaCert, setSenhaCert] = useState("");
  const arquivoRef = useRef<HTMLInputElement>(null);

  const { register, handleSubmit, watch, formState: { errors, isDirty }, reset } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: dados,
  });
  const regime = watch("regime_tributario");
  const ambiente = watch("ambiente");
  const lp = watch(["lp_aliq_pis", "lp_aliq_cofins", "lp_presuncao_irpj", "lp_presuncao_csll", "lp_aliq_irpj", "lp_aliq_irpj_adicional", "lp_limite_adicional_mensal", "lp_aliq_csll"]);
  const cargaLP = cargaFederalLP({
    aliqPis: numPct(lp[0]), aliqCofins: numPct(lp[1]), presuncaoIrpj: numPct(lp[2]), presuncaoCsll: numPct(lp[3]),
    aliqIrpj: numPct(lp[4]), aliqIrpjAdicional: numPct(lp[5]), limiteAdicionalMensal: num(lp[6]), aliqCsll: numPct(lp[7]),
  });

  const salvar = handleSubmit((d) => {
    startTransition(async () => {
      const p = (v: string) => v.replace(",", ".");
      const r = await salvarDadosFiscais({
        ...d,
        aliquota_simples: p(d.aliquota_simples),
        lp_aliq_pis: p(d.lp_aliq_pis),
        lp_aliq_cofins: p(d.lp_aliq_cofins),
        lp_presuncao_irpj: p(d.lp_presuncao_irpj),
        lp_presuncao_csll: p(d.lp_presuncao_csll),
        lp_aliq_irpj: p(d.lp_aliq_irpj),
        lp_aliq_irpj_adicional: p(d.lp_aliq_irpj_adicional),
        lp_limite_adicional_mensal: String(num(d.lp_limite_adicional_mensal)),
        lp_aliq_csll: p(d.lp_aliq_csll),
      });
      if (!r.ok) return void toast.error(r.error);
      reset(d);
      toast.success("Dados fiscais salvos");
    });
  });

  const enviarCert = async () => {
    const arquivo = arquivoRef.current?.files?.[0];
    if (!arquivo?.size || !EXTENSAO_CERTIFICADO_A1.test(arquivo.name)) return void toast.error("Selecione um certificado A1 no formato .pfx ou .p12.");
    if (arquivo.size > LIMITE_CERTIFICADO_A1) return void toast.error("O certificado deve ter até 1 MB.");
    if (!senhaCert) return void toast.error("Informe a senha do certificado.");
    setEnviandoCert(true);
    try {
      let conteudo;
      try {
        conteudo = await arquivo.arrayBuffer();
      } catch {
        return void toast.error("O navegador não conseguiu ler o arquivo. Salve uma cópia local e selecione-a novamente.");
      }
      const fd = new FormData();
      fd.append("file", new Blob([conteudo], { type: "application/x-pkcs12" }), "certificado.pfx");
      fd.append("senha", senhaCert);
      const resposta = await fetch("/api/tributacao/certificado", { method: "POST", redirect: "manual", body: fd });
      if (resposta.type === "opaqueredirect" || resposta.status === 401 || resposta.status === 307) return void toast.error("Sua sessão expirou. Entre novamente.");
      if (resposta.status === 413) return void toast.error("O certificado deve ter até 1 MB.");
      const r = await resposta.json().catch(() => null);
      if (!resposta.ok || !r?.ok) return void toast.error(r?.error ?? "O servidor não confirmou o envio. Recarregue a página para conferir.");
      setCert({ titular: r.certificado.titular, cnpj: r.certificado.cnpj ?? "", validade: r.certificado.validade });
      setSenhaCert("");
      if (arquivoRef.current) arquivoRef.current.value = "";
      toast.success("Certificado validado e guardado");
    } catch {
      toast.error("A conexão foi interrompida durante o envio. Recarregue a página para conferir o certificado.");
    } finally {
      setEnviandoCert(false);
    }
  };

  const removerCert = () => {
    if (!confirm("Remover o certificado digital? A emissão de NFS-e ficará indisponível até enviar outro.")) return;
    startTransition(async () => {
      const r = await removerCertificadoFiscal();
      if (!r.ok) return void toast.error("Erro ao remover o certificado");
      setCert(null);
      toast.success("Certificado removido");
    });
  };

  const validade = cert?.validade ? new Date(cert.validade) : null;
  const diasRestantes = validade ? Math.ceil((validade.getTime() - Date.now()) / 86_400_000) : null;

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <CabecalhoTributacao descricao="Dados da empresa usados na emissão de NFS-e pelo Emissor Nacional" />

      <form onSubmit={salvar} className="rounded-xl border bg-card">
        <div className="px-6 py-4 border-b">
          <h2 className="font-semibold">Dados fiscais — {empresa.nome}</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            CNPJ {empresa.cnpj || "não informado"} · {[empresa.cidade, empresa.estado].filter(Boolean).join(" – ") || "cidade não informada"}
          </p>
        </div>

        <div className="px-6 py-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Campo label="Inscrição municipal" erro={errors.inscricao_municipal?.message}>
            <Input {...register("inscricao_municipal")} className="h-9" />
          </Campo>
          <Campo label="Código IBGE do município *" erro={errors.municipio_ibge?.message} ajuda="7 dígitos. Ex.: Nova Mutum 5106224, Cuiabá 5103403">
            <Input {...register("municipio_ibge")} inputMode="numeric" maxLength={7} className="h-9" />
          </Campo>

          <Campo label="Regime tributário *">
            <select {...register("regime_tributario")} className={classeSelect}>
              {REGIMES_TRIBUTARIOS.map((r) => <option key={r} value={r}>{ROTULO_REGIME[r]}</option>)}
            </select>
          </Campo>
          <Campo label="Regime especial de tributação (ISS)">
            <select {...register("regime_especial")} className={classeSelect}>
              {REGIMES_ESPECIAIS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Campo>

          <label className="sm:col-span-2 flex items-start gap-2 text-sm">
            <input type="checkbox" {...register("convenio_ativo")} className="size-4 mt-0.5 accent-primary" />
            <span>
              Município com convênio ativo no Sistema Nacional NFS-e
              <span className="block text-xs text-muted-foreground">
                Com convênio ativo, a Receita aplica a alíquota de ISS cadastrada pelo município e a nota não leva a alíquota (exceto Simples com ISS retido).
              </span>
            </span>
          </label>

          {regime === "SIMPLES_NACIONAL" && (
            <Campo label="Regime de apuração no Simples">
              <select {...register("regime_apuracao_sn")} className={classeSelect}>
                <option value="1">Tributos federais e ISS pelo Simples</option>
                <option value="2">Federais pelo Simples, ISS fora (sublimite)</option>
                <option value="3">Federais e ISS fora do Simples</option>
              </select>
            </Campo>
          )}
          {optanteSimples(regime) && (
            <Campo label="Alíquota efetiva do Simples (%)" erro={errors.aliquota_simples?.message} ajuda="Percentual total aproximado de tributos informado na nota (faixa atual do Simples)">
              <Input {...register("aliquota_simples")} inputMode="decimal" placeholder="Ex.: 6,00" className="h-9" />
            </Campo>
          )}
        </div>

        {regime === "LUCRO_PRESUMIDO" && (
          <div className="px-6 pb-5">
            <h3 className="text-sm font-semibold">Parâmetros do Lucro Presumido</h3>
            <p className="text-xs text-muted-foreground mb-3">
              Usados nas previsões de Financeiro → Impostos e como sugestão nos serviços. Ajuste aqui quando a legislação mudar.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <Campo label="PIS (%)" erro={errors.lp_aliq_pis?.message}><Input {...register("lp_aliq_pis")} inputMode="decimal" className="h-9" /></Campo>
              <Campo label="COFINS (%)" erro={errors.lp_aliq_cofins?.message}><Input {...register("lp_aliq_cofins")} inputMode="decimal" className="h-9" /></Campo>
              <Campo label="Presunção IRPJ (%)" erro={errors.lp_presuncao_irpj?.message}><Input {...register("lp_presuncao_irpj")} inputMode="decimal" className="h-9" /></Campo>
              <Campo label="Presunção CSLL (%)" erro={errors.lp_presuncao_csll?.message}><Input {...register("lp_presuncao_csll")} inputMode="decimal" className="h-9" /></Campo>
              <Campo label="IRPJ (%)" erro={errors.lp_aliq_irpj?.message}><Input {...register("lp_aliq_irpj")} inputMode="decimal" className="h-9" /></Campo>
              <Campo label="Adicional IRPJ (%)" erro={errors.lp_aliq_irpj_adicional?.message}><Input {...register("lp_aliq_irpj_adicional")} inputMode="decimal" className="h-9" /></Campo>
              <Campo label="Limite do adicional (R$/mês)" erro={errors.lp_limite_adicional_mensal?.message}><Input {...register("lp_limite_adicional_mensal")} inputMode="decimal" className="h-9" /></Campo>
              <Campo label="CSLL (%)" erro={errors.lp_aliq_csll?.message}><Input {...register("lp_aliq_csll")} inputMode="decimal" className="h-9" /></Campo>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              Carga federal sobre o faturamento (sem o adicional): <strong>{cargaLP.toFixed(2).replace(".", ",")}%</strong> — PIS + COFINS + IRPJ + CSLL.
            </p>
          </div>
        )}
        {regime === "LUCRO_REAL" && (
          <p className="mx-6 mb-5 text-xs text-muted-foreground bg-muted/40 border rounded-md px-3 py-2">
            No Lucro Real o PIS/COFINS é não cumulativo e a apuração do IRPJ/CSLL depende do resultado contábil — configure as alíquotas da nota em cada serviço e faça a apuração com o contador.
          </p>
        )}

        <div className="px-6 pb-5">
          <h3 className="text-sm font-semibold mb-3">Emissão</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Campo label="Ambiente">
              <select {...register("ambiente")} className={classeSelect}>
                <option value="HOMOLOGACAO">Homologação (testes, sem valor fiscal)</option>
                <option value="PRODUCAO">Produção (notas válidas)</option>
              </select>
            </Campo>
            <Campo label="Versão do leiaute">
              <select {...register("versao_leiaute")} className={classeSelect}>
                <option value="1.01">1.01 (em produção)</option>
              </select>
            </Campo>
            <Campo label="Série da DPS" erro={errors.serie_dps?.message}>
              <Input {...register("serie_dps")} inputMode="numeric" maxLength={5} className="h-9" />
            </Campo>
            <Campo label="Próximo número — homologação" erro={errors.proximo_dps_homologacao?.message}>
              <Input {...register("proximo_dps_homologacao")} inputMode="numeric" className="h-9" />
            </Campo>
            <Campo label="Próximo número — produção" erro={errors.proximo_dps_producao?.message} ajuda="Só altere se já emitiu DPS por outro sistema">
              <Input {...register("proximo_dps_producao")} inputMode="numeric" className="h-9" />
            </Campo>
          </div>
          {ambiente === "PRODUCAO" && (
            <p className="mt-3 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
              Em produção as notas emitidas têm valor fiscal e só podem ser desfeitas por cancelamento.
            </p>
          )}
        </div>

        <div className="px-6 py-4 border-t bg-muted/20 flex justify-end">
          <Button type="submit" disabled={isPending || !isDirty}>{isPending ? "Salvando..." : "Salvar dados fiscais"}</Button>
        </div>
      </form>

      <section className="rounded-xl border bg-card">
        <div className="px-6 py-4 border-b flex items-center gap-2">
          <FileKey2 className="size-4 text-primary" />
          <h2 className="font-semibold">Certificado digital A1</h2>
        </div>
        <div className="px-6 py-5 space-y-4">
          {cert ? (
            <div className={`flex flex-wrap items-start justify-between gap-3 rounded-lg border px-4 py-3 ${diasRestantes != null && diasRestantes <= 30 ? "border-amber-300 bg-amber-50" : "border-green-200 bg-green-50"}`}>
              <div className="flex gap-3">
                {diasRestantes != null && diasRestantes <= 30
                  ? <ShieldAlert className="size-5 text-amber-600 mt-0.5" />
                  : <ShieldCheck className="size-5 text-green-600 mt-0.5" />}
                <div className="text-sm">
                  <p className="font-medium">{cert.titular}</p>
                  <p className="text-xs text-muted-foreground">
                    {cert.cnpj ? `CNPJ ${cert.cnpj} · ` : ""}válido até {validade?.toLocaleDateString("pt-BR")}
                    {diasRestantes != null && diasRestantes <= 30 && ` (vence em ${diasRestantes} dia${diasRestantes === 1 ? "" : "s"})`}
                  </p>
                </div>
              </div>
              <Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={removerCert} disabled={isPending}>
                <Trash2 className="size-3.5 mr-1" /> Remover
              </Button>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Nenhum certificado enviado. Sem ele não é possível emitir NFS-e.</p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-[1fr_200px_auto] gap-3 items-end">
            <Campo label={cert ? "Substituir por outro arquivo (.pfx/.p12)" : "Arquivo do certificado (.pfx/.p12)"}>
              <Input ref={arquivoRef} type="file" accept=".pfx,.p12" className="h-9" />
            </Campo>
            <Campo label="Senha do certificado">
              <Input type="password" autoComplete="new-password" value={senhaCert} onChange={(e) => setSenhaCert(e.target.value)} className="h-9" />
            </Campo>
            <Button type="button" onClick={enviarCert} disabled={enviandoCert}>
              <Upload className="size-4 mr-1.5" /> {enviandoCert ? "Validando..." : "Enviar"}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            O arquivo é validado com a senha antes de ser guardado. A senha fica criptografada e nunca é exibida de volta.
          </p>
        </div>
      </section>
    </div>
  );
}
