import { prisma } from "@/lib/prisma";
import { obterEmpresaAtiva } from "@/lib/permissoes";
import FaturamentoClient from "./faturamento-client";

export default async function FaturamentoPage({
  searchParams,
}: {
  searchParams: Promise<{
    cliente_id?: string;
    status?: string;
    mes?: string;
    ano?: string;
  }>;
}) {
  const empresaId = await obterEmpresaAtiva();
  const params = await searchParams;

  const hoje = new Date();
  const ano = params.ano ? parseInt(params.ano) : hoje.getFullYear();
  const mes = params.mes ? parseInt(params.mes) : hoje.getMonth();

  const inicioMes = new Date(ano, mes, 1);
  const fimMes = new Date(ano, mes + 1, 0, 23, 59, 59);

  const where: Record<string, unknown> = {
    empresa_id: empresaId,
    competencia: { gte: inicioMes, lte: fimMes },
  };
  if (params.cliente_id) where.cliente_id = params.cliente_id;
  if (params.status) where.status = params.status;

  const [notas, recebiveis, clientes, contratos, kpis, empresa, perfilPadrao, configFiscal, perfis] = await Promise.all([
    prisma.notaFiscal.findMany({
      where,
      include: {
        cliente: { select: { id: true, nome: true } },
        contrato: { select: { id: true, titulo: true } },
      },
      orderBy: { criado_em: "desc" },
    }),
    // recebíveis com vencimento no mês que ainda não têm NF
    prisma.recebivel.findMany({
      where: {
        empresa_id: empresaId,
        data_vencimento: { gte: inicioMes, lte: fimMes },
        status: { in: ["PENDENTE", "VENCIDO", "PARCIAL"] },
        nota_fiscal: null,
        cliente_id: { not: null },
      },
      include: {
        cliente: { select: { id: true, nome: true } },
        contrato: { select: { id: true, titulo: true, juros_ao_mes_percentual: true, multa_percentual: true } },
      },
      orderBy: { data_vencimento: "asc" },
    }),
    prisma.cliente.findMany({
      where: { empresa_id: empresaId, status: "ATIVO" },
      select: { id: true, nome: true },
      orderBy: { nome: "asc" },
    }),
    prisma.contrato.findMany({
      where: { empresa_id: empresaId },
      select: { id: true, titulo: true },
      orderBy: { titulo: "asc" },
    }),
    prisma.notaFiscal.groupBy({
      by: ["status"],
      where: { empresa_id: empresaId, competencia: { gte: inicioMes, lte: fimMes } },
      _sum: { valor: true },
      _count: { id: true },
    }),
    prisma.empresa.findUnique({
      where: { id: empresaId },
      select: { configuracoes: true },
    }),
    prisma.perfilTributario.findFirst({
      where: { empresa_id: empresaId, padrao: true, ativo: true },
      select: { codigo_trib_nacional: true, aliquota_iss: true },
    }),
    prisma.configFiscal.findUnique({
      where: { empresa_id: empresaId },
      select: { municipio_ibge: true, ambiente: true, regime_tributario: true, certificado_path: true, certificado_validade: true },
    }),
    prisma.perfilTributario.findMany({
      where: { empresa_id: empresaId, ativo: true },
      select: { id: true, nome: true, padrao: true, descricao_servico: true, ret_issqn: true },
      orderBy: [{ padrao: "desc" }, { nome: "asc" }],
    }),
  ]);

  const kpiMap = Object.fromEntries(
    kpis.map((k) => [k.status, { valor: Number(k._sum.valor ?? 0), count: k._count.id }])
  );

  const config = (empresa?.configuracoes as Record<string, unknown>) ?? {};

  return (
    <FaturamentoClient
      notas={notas.map(({ nfse_xml, ...n }) => ({
        ...n,
        tem_xml_nfse: !!nfse_xml,
        valor: Number(n.valor),
        aliquota_iss: n.aliquota_iss ? Number(n.aliquota_iss) : null,
        competencia: n.competencia.toISOString(),
        data_emissao: n.data_emissao?.toISOString() ?? null,
        data_vencimento: n.data_vencimento?.toISOString() ?? null,
        criado_em: n.criado_em.toISOString(),
        atualizado_em: n.atualizado_em.toISOString(),
        numero_nfse: n.numero_nfse ?? null,
        nfsio_id: n.nfsio_id ?? null,
        asaas_invoice_id: n.asaas_invoice_id ?? null,
        nfse_provider: n.nfse_provider ?? null,
        pdf_url: n.pdf_url ?? null,
        email_enviado: n.email_enviado,
        recebivel_id: n.recebivel_id ?? null,
        nfse_chave_acesso: n.nfse_chave_acesso ?? null,
        nfse_rejeicao: n.nfse_rejeicao ?? null,
      }))}
      nfse={{
        configurado: !!configFiscal?.municipio_ibge && perfis.length > 0,
        ambiente: (configFiscal?.ambiente ?? "HOMOLOGACAO") as "HOMOLOGACAO" | "PRODUCAO",
        foraDoSimples: configFiscal?.regime_tributario === "LUCRO_PRESUMIDO" || configFiscal?.regime_tributario === "LUCRO_REAL",
        certificadoValidade: configFiscal?.certificado_path ? (configFiscal.certificado_validade?.toISOString() ?? null) : null,
        perfis: perfis.map((p) => ({ id: p.id, nome: p.nome, padrao: p.padrao, descricao: p.descricao_servico ?? "", issRetido: p.ret_issqn === "2" })),
      }}
      recebiveis={recebiveis.map((r) => ({
        id: r.id,
        descricao: r.descricao,
        valor: Number(r.valor),
        data_vencimento: r.data_vencimento.toISOString(),
        status: r.status,
        numero_parcela: r.numero_parcela,
        total_parcelas: r.total_parcelas,
        cliente_id: r.cliente_id!,
        contrato_id: r.contrato_id ?? null,
        cliente: r.cliente!,
        contrato: r.contrato ? {
          id: r.contrato.id,
          titulo: r.contrato.titulo,
          juros_ao_mes_percentual: r.contrato.juros_ao_mes_percentual != null ? Number(r.contrato.juros_ao_mes_percentual) : null,
          multa_percentual: r.contrato.multa_percentual != null ? Number(r.contrato.multa_percentual) : null,
        } : null,
      }))}
      clientes={clientes}
      contratos={contratos}
      kpis={kpiMap}
      mes={mes}
      ano={ano}
      filtros={{
        cliente_id: params.cliente_id ?? "",
        status: params.status ?? "",
      }}
      configFiscal={{
        codigo_servico_padrao: perfilPadrao
          ? `${perfilPadrao.codigo_trib_nacional.slice(0, 2)}.${perfilPadrao.codigo_trib_nacional.slice(2, 4)}`
          : ((config.codigo_servico_padrao as string) ?? ""),
        aliquota_iss_padrao: perfilPadrao?.aliquota_iss != null
          ? Number(perfilPadrao.aliquota_iss)
          : config.aliquota_iss_padrao != null ? Number(config.aliquota_iss_padrao) : null,
      }}
    />
  );
}
