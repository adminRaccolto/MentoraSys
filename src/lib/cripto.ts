import "server-only";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "crypto";

// Chave derivada de um segredo que só existe no servidor. Se NFSE_CHAVE_CRIPTOGRAFIA não estiver
// definida, usa a service role do Supabase (trocar essa chave exige reinformar a senha do certificado).
function chave(): Buffer {
  const segredo = process.env.NFSE_CHAVE_CRIPTOGRAFIA || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!segredo) throw new Error("Segredo de criptografia não configurado no servidor");
  return Buffer.from(hkdfSync("sha256", segredo, "mentorasys", "senha-certificado-nfse", 32));
}

export function criptografar(texto: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", chave(), iv);
  const dados = Buffer.concat([cipher.update(texto, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64"), cipher.getAuthTag().toString("base64"), dados.toString("base64")].join(":");
}

export function descriptografar(valor: string): string {
  const [versao, iv, tag, dados] = valor.split(":");
  if (versao !== "v1" || !iv || !tag || !dados) throw new Error("Formato de dado criptografado inválido");
  const decipher = createDecipheriv("aes-256-gcm", chave(), Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(dados, "base64")), decipher.final()]).toString("utf8");
}
