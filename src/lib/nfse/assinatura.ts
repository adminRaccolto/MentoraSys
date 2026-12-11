import { createHash, createSign } from "node:crypto";
import { NS_NFSE, VERSAO_DPS } from "./dps";

const NS_DSIG = "http://www.w3.org/2000/09/xmldsig#";
const C14N_EXCLUSIVA = "http://www.w3.org/2001/10/xml-exc-c14n#";

// Assina o <infDPS> (perfil aceito pela Sefin Nacional: C14N exclusiva + RSA-SHA256) e devolve a DPS completa.
// infDps e SignedInfo já estão na forma canônica exclusiva, então o digest é calculado direto sobre as strings.
export function assinarDps(infDps: string, id: string, chavePem: string, certificadoBase64: string): string {
  const digest = createHash("sha256").update(infDps, "utf8").digest("base64");

  const signedInfo =
    `<SignedInfo xmlns="${NS_DSIG}">` +
    `<CanonicalizationMethod Algorithm="${C14N_EXCLUSIVA}"></CanonicalizationMethod>` +
    `<SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#rsa-sha256"></SignatureMethod>` +
    `<Reference URI="#${id}">` +
    "<Transforms>" +
    `<Transform Algorithm="${NS_DSIG}enveloped-signature"></Transform>` +
    `<Transform Algorithm="${C14N_EXCLUSIVA}"></Transform>` +
    "</Transforms>" +
    `<DigestMethod Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"></DigestMethod>` +
    `<DigestValue>${digest}</DigestValue>` +
    "</Reference>" +
    "</SignedInfo>";

  const assinatura = createSign("RSA-SHA256").update(signedInfo, "utf8").sign(chavePem, "base64");

  return (
    '<?xml version="1.0" encoding="UTF-8"?>' +
    `<DPS xmlns="${NS_NFSE}" versao="${VERSAO_DPS}">` +
    infDps +
    `<Signature xmlns="${NS_DSIG}">` +
    signedInfo +
    `<SignatureValue>${assinatura}</SignatureValue>` +
    `<KeyInfo><X509Data><X509Certificate>${certificadoBase64}</X509Certificate></X509Data></KeyInfo>` +
    "</Signature>" +
    "</DPS>"
  );
}
