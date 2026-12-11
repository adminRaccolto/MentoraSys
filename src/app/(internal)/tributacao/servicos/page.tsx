import { prisma } from "@/lib/prisma";
import { obterEmpresaAtiva } from "@/lib/permissoes";
import { PARAMETROS_LP_PADRAO, cargaFederalLP } from "@/lib/regime-tributario";
import ServicosClient, { type PerfilLinha } from "./servicos-client";

const txt = (v: { toString(): string } | null | undefined) => (v == null ? "" : v.toString());

export default async function ServicosTributacaoPage() {
  const empresaId = await obterEmpresaAtiva();
  const [perfis, config] = await Promise.all([prisma.perfilTributario.findMany({
    where: { empresa_id: empresaId },
    orderBy: [{ padrao: "desc" }, { ativo: "desc" }, { nome: "asc" }],
    include: { _count: { select: { notas_fiscais: true } } },
  }), prisma.configFiscal.findUnique({ where: { empresa_id: empresaId } })]);

  const lp = {
    aliqPis: Number(config?.lp_aliq_pis ?? PARAMETROS_LP_PADRAO.aliqPis),
    aliqCofins: Number(config?.lp_aliq_cofins ?? PARAMETROS_LP_PADRAO.aliqCofins),
    presuncaoIrpj: Number(config?.lp_presuncao_irpj ?? PARAMETROS_LP_PADRAO.presuncaoIrpj),
    presuncaoCsll: Number(config?.lp_presuncao_csll ?? PARAMETROS_LP_PADRAO.presuncaoCsll),
    aliqIrpj: Number(config?.lp_aliq_irpj ?? PARAMETROS_LP_PADRAO.aliqIrpj),
    aliqIrpjAdicional: Number(config?.lp_aliq_irpj_adicional ?? PARAMETROS_LP_PADRAO.aliqIrpjAdicional),
    limiteAdicionalMensal: Number(config?.lp_limite_adicional_mensal ?? PARAMETROS_LP_PADRAO.limiteAdicionalMensal),
    aliqCsll: Number(config?.lp_aliq_csll ?? PARAMETROS_LP_PADRAO.aliqCsll),
  };

  const linhas: PerfilLinha[] = perfis.map((p) => ({
    id: p.id,
    notas: p._count.notas_fiscais,
    form: {
      nome: p.nome,
      padrao: p.padrao,
      ativo: p.ativo,
      codigo_trib_nacional: p.codigo_trib_nacional,
      codigo_trib_municipal: p.codigo_trib_municipal ?? "",
      codigo_nbs: p.codigo_nbs ?? "",
      descricao_servico: p.descricao_servico ?? "",
      trib_issqn: p.trib_issqn as PerfilLinha["form"]["trib_issqn"],
      aliquota_iss: txt(p.aliquota_iss),
      ret_issqn: p.ret_issqn as PerfilLinha["form"]["ret_issqn"],
      cst_pis_cofins: p.cst_pis_cofins ?? "",
      aliquota_pis: txt(p.aliquota_pis),
      aliquota_cofins: txt(p.aliquota_cofins),
      ret_pis_cofins: (p.ret_pis_cofins ?? "") as PerfilLinha["form"]["ret_pis_cofins"],
      ret_pis: txt(p.ret_pis),
      ret_cofins: txt(p.ret_cofins),
      ret_irrf: txt(p.ret_irrf),
      ret_csll: txt(p.ret_csll),
      ret_inss: txt(p.ret_inss),
      ibscbs_cst: p.ibscbs_cst ?? "",
      ibscbs_class_trib: p.ibscbs_class_trib ?? "",
      ibscbs_ind_operacao: p.ibscbs_ind_operacao ?? "",
      ibscbs_ind_final: p.ibscbs_ind_final as PerfilLinha["form"]["ibscbs_ind_final"],
      ibscbs_tp_oper: (p.ibscbs_tp_oper ?? "") as PerfilLinha["form"]["ibscbs_tp_oper"],
      aliq_ref_cbs: txt(p.aliq_ref_cbs),
      aliq_ref_ibs_uf: txt(p.aliq_ref_ibs_uf),
      aliq_ref_ibs_mun: txt(p.aliq_ref_ibs_mun),
      p_tot_trib_fed: txt(p.p_tot_trib_fed),
      p_tot_trib_est: txt(p.p_tot_trib_est),
      p_tot_trib_mun: txt(p.p_tot_trib_mun),
    },
  }));

  return (
    <ServicosClient
      perfis={linhas}
      regime={config?.regime_tributario ?? "SIMPLES_NACIONAL"}
      sugestaoLP={{ aliqPis: lp.aliqPis, aliqCofins: lp.aliqCofins, cargaFederal: cargaFederalLP(lp) }}
    />
  );
}
