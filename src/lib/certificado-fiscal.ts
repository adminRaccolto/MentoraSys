import "server-only";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { registrar } from "@/lib/auditoria";
import { criptografar } from "@/lib/cripto";
import { lerCertificadoA1 } from "@/lib/certificado-a1";
import { EXTENSAO_CERTIFICADO_A1, LIMITE_CERTIFICADO_A1 } from "@/lib/certificado-a1-limite";

const dataCuiaba = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Cuiaba" });

async function excluirArquivoFiscal(path: string | null) {
  if (!path) return;
  try {
    const { error } = await supabaseAdmin.storage.from("certificados").remove([path]);
    if (error) console.error("[certificado-fiscal] Falha ao limpar arquivo substituído.");
  } catch {
    console.error("[certificado-fiscal] Falha ao limpar arquivo substituído.");
  }
}

export async function gravarCertificadoFiscal(empresaId: string, formData: FormData) {
  const file = formData.get("file");
  const senha = formData.get("senha");
  if (!(file instanceof File) || !file.size) return { ok: false as const, status: 422, error: "Selecione o arquivo do certificado A1." };
  if (!EXTENSAO_CERTIFICADO_A1.test(file.name)) return { ok: false as const, status: 422, error: "Use um certificado A1 no formato .pfx ou .p12." };
  if (file.size > LIMITE_CERTIFICADO_A1) return { ok: false as const, status: 413, error: "O certificado deve ter até 1 MB." };
  if (typeof senha !== "string" || !senha || senha.length > 1024) return { ok: false as const, status: 422, error: "Confira a senha do certificado A1." };

  const buffer = Buffer.from(await file.arrayBuffer());
  let cert;
  try {
    cert = lerCertificadoA1(buffer, senha);
  } catch (erro) {
    return { ok: false as const, status: 422, error: erro instanceof Error ? erro.message : "Certificado inválido." };
  }
  const agora = new Date();
  if (cert.validade <= agora) return { ok: false as const, status: 422, error: `Certificado vencido em ${dataCuiaba.format(cert.validade)}.` };
  if (cert.inicioValidade > agora) {
    return { ok: false as const, status: 422, error: `O certificado só é válido a partir de ${dataCuiaba.format(cert.inicioValidade)}.` };
  }

  const empresa = await prisma.empresa.findUnique({ where: { id: empresaId }, select: { cnpj: true } });
  const cnpjEmpresa = (empresa?.cnpj ?? "").replace(/\D/g, "");
  if (cert.cnpj && cnpjEmpresa && cert.cnpj !== cnpjEmpresa) {
    return { ok: false as const, status: 422, error: "O CNPJ do certificado é diferente do CNPJ da empresa ativa." };
  }

  const anterior = await prisma.configFiscal.upsert({
    where: { empresa_id: empresaId }, create: { empresa_id: empresaId }, update: {}, select: { certificado_path: true },
  });
  const path = `${empresaId}/${randomUUID()}.pfx`;
  const dados = {
    certificado_path: path,
    certificado_senha: criptografar(senha),
    certificado_titular: cert.titular,
    certificado_cnpj: cert.cnpj,
    certificado_validade: cert.validade,
  };

  const { error } = await supabaseAdmin.storage.from("certificados")
    .upload(path, buffer, { upsert: false, contentType: "application/x-pkcs12" });
  if (error) return { ok: false as const, status: 503, error: "O armazenamento do certificado está indisponível. Tente novamente." };

  const salvo = await prisma.configFiscal.updateMany({
    where: { empresa_id: empresaId, certificado_path: anterior.certificado_path }, data: dados,
  });
  if (!salvo.count) {
    await excluirArquivoFiscal(path);
    return { ok: false as const, status: 409, error: "O certificado da empresa mudou em outra sessão. Recarregue a página antes de tentar novamente." };
  }

  await excluirArquivoFiscal(anterior.certificado_path);
  await registrar({ recurso: "tributacao", acao: "enviar_certificado", registroId: empresaId, detalhes: { validade: cert.validade } });
  revalidatePath("/tributacao");
  return {
    ok: true as const,
    certificado: { titular: cert.titular, cnpj: cert.cnpj, validade: cert.validade.toISOString() },
  };
}

export async function excluirCertificadoFiscal(empresaId: string) {
  const atual = await prisma.configFiscal.findUnique({ where: { empresa_id: empresaId }, select: { certificado_path: true } });
  const path = atual?.certificado_path;
  if (!path) return { ok: true as const };

  const removido = await prisma.configFiscal.updateMany({
    where: { empresa_id: empresaId, certificado_path: path },
    data: { certificado_path: null, certificado_senha: null, certificado_titular: null, certificado_cnpj: null, certificado_validade: null },
  });
  if (!removido.count) return { ok: false as const };

  await excluirArquivoFiscal(path);
  await registrar({ recurso: "tributacao", acao: "remover_certificado", registroId: empresaId });
  revalidatePath("/tributacao");
  return { ok: true as const };
}
