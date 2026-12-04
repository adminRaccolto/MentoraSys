export const fasesCrmArato = ["LEAD_RECEBIDO", "DEMONSTRACAO", "PROPOSTA", "CONTRATO", "KICK_OFF", "IMPLANTACAO"] as const;

export type FaseCrmArato = (typeof fasesCrmArato)[number];

export const nomesFasesCrmArato: Record<FaseCrmArato, string> = {
  LEAD_RECEBIDO: "Lead recebido",
  DEMONSTRACAO: "Demonstração",
  PROPOSTA: "Proposta",
  CONTRATO: "Contrato",
  KICK_OFF: "Kick-off",
  IMPLANTACAO: "Implantação",
};

export function fasesAnteriores(fase: FaseCrmArato) {
  return fasesCrmArato.slice(0, fasesCrmArato.indexOf(fase));
}
