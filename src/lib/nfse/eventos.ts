import { NS_NFSE, VERSAO_APLICATIVO, dataHoraBrasilia, textoSimples, type Ambiente } from "./dps";

export const MOTIVOS_CANCELAMENTO = {
  "1": "Erro na emissão",
  "2": "Serviço não prestado",
  "9": "Outros",
} as const;
export type MotivoCancelamento = keyof typeof MOTIVOS_CANCELAMENTO;

// Pedido de registro do evento 101101 (cancelamento de NFS-e), leiaute 1.01.
// Id = "PRE" + chave de acesso (50) + código do evento (6)
export function montarPedidoCancelamento(p: {
  ambiente: Ambiente;
  chaveAcesso: string;
  cnpjAutor: string;
  motivo: MotivoCancelamento;
  justificativa: string;
}): { id: string; infPedReg: string } {
  const id = `PRE${p.chaveAcesso}101101`;
  const justificativa = textoSimples(p.justificativa, 255)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const infPedReg =
    `<infPedReg xmlns="${NS_NFSE}" Id="${id}">` +
    `<tpAmb>${p.ambiente === "PRODUCAO" ? "1" : "2"}</tpAmb>` +
    `<verAplic>${VERSAO_APLICATIVO}</verAplic>` +
    `<dhEvento>${dataHoraBrasilia(new Date(Date.now() - 60_000))}</dhEvento>` +
    `<CNPJAutor>${p.cnpjAutor.replace(/\D/g, "")}</CNPJAutor>` +
    `<chNFSe>${p.chaveAcesso}</chNFSe>` +
    "<e101101>" +
    "<xDesc>Cancelamento de NFS-e</xDesc>" +
    `<cMotivo>${p.motivo}</cMotivo>` +
    `<xMotivo>${justificativa}</xMotivo>` +
    "</e101101>" +
    "</infPedReg>";
  return { id, infPedReg };
}
