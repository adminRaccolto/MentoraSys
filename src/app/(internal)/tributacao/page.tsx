import { prisma } from "@/lib/prisma";
import { obterEmpresaAtiva } from "@/lib/permissoes";
import { PARAMETROS_LP_PADRAO } from "@/lib/regime-tributario";
import DadosFiscaisClient, { type DadosFiscais } from "./dados-fiscais-client";

const pct = (v: { toString(): string } | null | undefined, padrao: number) =>
  Number(v ?? padrao).toFixed(2).replace(".", ",");

export default async function TributacaoPage() {
  const empresaId = await obterEmpresaAtiva();
  const [empresa, config] = await Promise.all([
    prisma.empresa.findUnique({ where: { id: empresaId }, select: { nome: true, cnpj: true, configuracoes: true } }),
    prisma.configFiscal.findUnique({ where: { empresa_id: empresaId } }),
  ]);
  const cfg = (empresa?.configuracoes as Record<string, string | undefined> | null) ?? {};

  return (
    <DadosFiscaisClient
      empresa={{ nome: empresa?.nome ?? "", cnpj: empresa?.cnpj ?? "", cidade: cfg.cidade ?? "", estado: cfg.estado ?? "" }}
      dados={{
        inscricao_municipal: config?.inscricao_municipal ?? "",
        municipio_ibge: config?.municipio_ibge ?? "",
        regime_tributario: (config?.regime_tributario ?? (cfg.regime_tributario as string | undefined) ?? "SIMPLES_NACIONAL") as DadosFiscais["regime_tributario"],
        regime_apuracao_sn: (config?.regime_apuracao_sn ?? "1") as "1" | "2" | "3",
        convenio_ativo: config?.convenio_ativo ?? true,
        regime_especial: (config?.regime_especial ?? "0") as DadosFiscais["regime_especial"],
        aliquota_simples: config?.aliquota_simples != null ? String(config.aliquota_simples) : "",
        ambiente: (config?.ambiente ?? "HOMOLOGACAO") as "HOMOLOGACAO" | "PRODUCAO",
        versao_leiaute: "1.01",
        serie_dps: config?.serie_dps ?? "1",
        proximo_dps_homologacao: String(config?.proximo_dps_homologacao ?? 1),
        proximo_dps_producao: String(config?.proximo_dps_producao ?? 1),
        lp_aliq_pis: pct(config?.lp_aliq_pis, PARAMETROS_LP_PADRAO.aliqPis),
        lp_aliq_cofins: pct(config?.lp_aliq_cofins, PARAMETROS_LP_PADRAO.aliqCofins),
        lp_presuncao_irpj: pct(config?.lp_presuncao_irpj, PARAMETROS_LP_PADRAO.presuncaoIrpj),
        lp_presuncao_csll: pct(config?.lp_presuncao_csll, PARAMETROS_LP_PADRAO.presuncaoCsll),
        lp_aliq_irpj: pct(config?.lp_aliq_irpj, PARAMETROS_LP_PADRAO.aliqIrpj),
        lp_aliq_irpj_adicional: pct(config?.lp_aliq_irpj_adicional, PARAMETROS_LP_PADRAO.aliqIrpjAdicional),
        lp_limite_adicional_mensal: Number(config?.lp_limite_adicional_mensal ?? PARAMETROS_LP_PADRAO.limiteAdicionalMensal)
          .toLocaleString("pt-BR", { maximumFractionDigits: 2 }),
        lp_aliq_csll: pct(config?.lp_aliq_csll, PARAMETROS_LP_PADRAO.aliqCsll),
      }}
      certificado={
        config?.certificado_path
          ? {
              titular: config.certificado_titular ?? "",
              cnpj: config.certificado_cnpj ?? "",
              validade: config.certificado_validade?.toISOString() ?? "",
            }
          : null
      }
    />
  );
}
