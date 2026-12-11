export const REGIMES_TRIBUTARIOS = ["SIMPLES_NACIONAL", "MEI", "LUCRO_PRESUMIDO", "LUCRO_REAL"] as const;
export type RegimeTributario = (typeof REGIMES_TRIBUTARIOS)[number];

export const ROTULO_REGIME: Record<RegimeTributario, string> = {
  SIMPLES_NACIONAL: "Simples Nacional (ME/EPP)",
  MEI: "MEI",
  LUCRO_PRESUMIDO: "Lucro Presumido",
  LUCRO_REAL: "Lucro Real",
};

// opSimpNac da DPS: 1 não optante · 2 MEI · 3 ME/EPP
export const OP_SIMPLES_POR_REGIME: Record<RegimeTributario, "1" | "2" | "3"> = {
  SIMPLES_NACIONAL: "3",
  MEI: "2",
  LUCRO_PRESUMIDO: "1",
  LUCRO_REAL: "1",
};

export const optanteSimples = (r: string) => r === "SIMPLES_NACIONAL" || r === "MEI";

export interface ParametrosLucroPresumido {
  aliqPis: number;
  aliqCofins: number;
  presuncaoIrpj: number;
  presuncaoCsll: number;
  aliqIrpj: number;
  aliqIrpjAdicional: number;
  limiteAdicionalMensal: number;
  aliqCsll: number;
}

// Percentuais (ex.: 0.65 = 0,65%), iguais aos defaults do banco
export const PARAMETROS_LP_PADRAO: ParametrosLucroPresumido = {
  aliqPis: 0.65,
  aliqCofins: 3,
  presuncaoIrpj: 32,
  presuncaoCsll: 32,
  aliqIrpj: 15,
  aliqIrpjAdicional: 10,
  limiteAdicionalMensal: 20000,
  aliqCsll: 9,
};

// Carga federal efetiva sobre o faturamento no Lucro Presumido (PIS + COFINS + IRPJ + CSLL, sem adicional)
export function cargaFederalLP(p: ParametrosLucroPresumido): number {
  const v = p.aliqPis + p.aliqCofins + (p.presuncaoIrpj * p.aliqIrpj) / 100 + (p.presuncaoCsll * p.aliqCsll) / 100;
  return Math.round(v * 100) / 100;
}
