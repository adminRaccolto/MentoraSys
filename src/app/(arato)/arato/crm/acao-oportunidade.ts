import type { FaseCrmArato } from "@/lib/arato/fases-crm";

export function acaoOportunidade(id: string, fase: FaseCrmArato, conta: string | null) {
  if (fase === "KICK_OFF" || fase === "IMPLANTACAO") {
    if (!conta) return { href: "/arato/contratos", nome: "Vincular conta em Contratos" };
    return {
      href: `/arato/implantacao?conta=${encodeURIComponent(conta)}`,
      nome: fase === "IMPLANTACAO" ? "Abrir implantação" : "Encaminhar à implantação",
    };
  }
  if (fase === "CONTRATO") return { href: "/arato/contratos", nome: "Abrir contratos" };
  return { href: `/arato/propostas?nova=${id}`, nome: "Criar rascunho" };
}
