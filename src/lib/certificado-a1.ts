import "server-only";
import forge from "node-forge";

export interface CertificadoA1 {
  chavePem: string;
  certificadoPem: string;
  // Titular + cadeia intermediária, para a conexão mTLS
  cadeiaPem: string;
  // Corpo em base64 (sem cabeçalhos), usado no <X509Certificate> da assinatura XML
  certificadoBase64: string;
  titular: string;
  cnpj: string | null;
  validade: Date;
  inicioValidade: Date;
}

// CNPJ do titular no padrão ICP-Brasil: no CN ("NOME:CNPJ") ou na extensão otherName 2.16.76.1.3.3
function extrairCnpj(cert: forge.pki.Certificate): string | null {
  const cn = String(cert.subject.getField("CN")?.value ?? "");
  const doCn = cn.match(/:(\d{14})$/);
  if (doCn) return doCn[1];
  const ext = cert.getExtension("subjectAltName") as { altNames?: { type: number; value: unknown }[] } | undefined;
  for (const alt of ext?.altNames ?? []) {
    const txt = typeof alt.value === "string" ? alt.value : "";
    const m = txt.match(/\d{14}/);
    if (m) return m[0];
  }
  return null;
}

export function lerCertificadoA1(pfx: Buffer, senha: string): CertificadoA1 {
  let p12: forge.pkcs12.Pkcs12Pfx;
  try {
    const asn1 = forge.asn1.fromDer(forge.util.createBuffer(pfx.toString("binary")));
    p12 = forge.pkcs12.pkcs12FromAsn1(asn1, false, senha);
  } catch {
    throw new Error("Não foi possível abrir o certificado: confira a senha e se o arquivo é um A1 (.pfx/.p12)");
  }

  const chaves = p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[forge.pki.oids.pkcs8ShroudedKeyBag] ?? [];
  const chave = chaves[0]?.key ?? p12.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag]?.[0]?.key;
  if (!chave) throw new Error("O arquivo não contém a chave privada do certificado");

  // O certificado do titular é o que corresponde à chave privada (os demais são da cadeia)
  const certs = (p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] ?? [])
    .map((b) => b.cert)
    .filter((c): c is forge.pki.Certificate => !!c);
  const modulo = (chave as forge.pki.rsa.PrivateKey).n.toString(16);
  const cert = certs.find((c) => (c.publicKey as forge.pki.rsa.PublicKey).n.toString(16) === modulo) ?? certs[0];
  if (!cert) throw new Error("O arquivo não contém o certificado do titular");

  const certificadoPem = forge.pki.certificateToPem(cert);
  const cadeiaPem = [cert, ...certs.filter((c) => c !== cert)].map((c) => forge.pki.certificateToPem(c)).join("");
  return {
    chavePem: forge.pki.privateKeyToPem(chave),
    certificadoPem,
    cadeiaPem,
    certificadoBase64: certificadoPem.replace(/-----(BEGIN|END) CERTIFICATE-----|\s/g, ""),
    titular: String(cert.subject.getField("CN")?.value ?? ""),
    cnpj: extrairCnpj(cert),
    validade: cert.validity.notAfter,
    inicioValidade: cert.validity.notBefore,
  };
}
