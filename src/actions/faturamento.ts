"use server";
import { parseLocalDate } from "@/lib/date";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { verificarPermissao, obterEmpresaAtiva } from "@/lib/permissoes";
import { createClient } from "@/lib/supabase/server";
import { registrar } from "@/lib/auditoria";
import { nfsioEmitirNota, nfsioConsultarNota, nfsioCancelarNota } from "@/lib/nfsio";
import { asaasGetOrCreateCustomer, asaasEmitirNFSe, asaasConsultarNFSe, asaasCancelarNFSe, obterChaveAsaas } from "@/lib/asaas";
import { enviarLembrete, enviarNfse } from "@/lib/email";
import { danfseDaNota, urlConsultaPublica } from "@/lib/nfse/danfse";

const schemaCreate = z.object({
  cliente_id: z.string().min(1, "Cliente obrigatório"),
  contrato_id: z.string().optional(),
  numero: z.string().optional(),
  competencia: z.string().min(1, "Competência obrigatória"),
  valor: z.coerce.number().positive("Valor deve ser positivo"),
  descricao: z.string().min(1, "Descrição obrigatória"),
  data_emissao: z.string().optional(),
  data_vencimento: z.string().optional(),
  observacoes: z.string().optional(),
});

const schemaEmitir = z.object({
  numero: z.string().optional(),
  data_emissao: z.string().min(1, "Data de emissão obrigatória"),
  data_vencimento: z.string().optional(),
  codigo_servico: z.string().optional(),
  aliquota_iss: z.coerce.number().optional(),
  usar_nfsio: z.boolean().optional(),
  usar_asaas: z.boolean().optional(),
});

type InputCreate = z.input<typeof schemaCreate>;
type InputEmitir = z.input<typeof schemaEmitir>;

export async function criarNota(input: InputCreate) {
  await verificarPermissao("faturamento", "criar");
  const empresaId = await obterEmpresaAtiva();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const data = schemaCreate.parse(input);

  const nota = await prisma.notaFiscal.create({
    data: {
      empresa_id: empresaId,
      criado_por: user?.id,
      cliente_id: data.cliente_id,
      contrato_id: data.contrato_id || null,
      numero: data.numero || null,
      competencia: parseLocalDate(data.competencia),
      valor: data.valor,
      descricao: data.descricao,
      data_emissao: data.data_emissao ? parseLocalDate(data.data_emissao) : null,
      data_vencimento: data.data_vencimento ? parseLocalDate(data.data_vencimento) : null,
      observacoes: data.observacoes || null,
    },
  });

  await registrar({ recurso: "faturamento", acao: "criar", registroId: nota.id });
  revalidatePath("/faturamento");
  return { ok: true, id: nota.id };
}

export async function editarNota(id: string, input: InputCreate) {
  await verificarPermissao("faturamento", "editar");
  const empresaId = await obterEmpresaAtiva();
  const data = schemaCreate.parse(input);

  await prisma.notaFiscal.updateMany({
    where: { id, empresa_id: empresaId },
    data: {
      cliente_id: data.cliente_id,
      contrato_id: data.contrato_id || null,
      numero: data.numero || null,
      competencia: parseLocalDate(data.competencia),
      valor: data.valor,
      descricao: data.descricao,
      data_emissao: data.data_emissao ? parseLocalDate(data.data_emissao) : null,
      data_vencimento: data.data_vencimento ? parseLocalDate(data.data_vencimento) : null,
      observacoes: data.observacoes || null,
    },
  });

  await registrar({ recurso: "faturamento", acao: "editar", registroId: id });
  revalidatePath("/faturamento");
  return { ok: true };
}

export async function emitirNota(id: string, input: InputEmitir) {
  await verificarPermissao("faturamento", "editar");
  const empresaId = await obterEmpresaAtiva();
  const data = schemaEmitir.parse(input);

  const nota = await prisma.notaFiscal.findFirst({
    where: { id, empresa_id: empresaId },
    include: { cliente: true },
  });
  if (!nota) throw new Error("Nota não encontrada");

  let nfsioId: string | null = null;
  let asaasInvoiceId: string | null = null;
  let nfseProvider: string | null = null;
  let numeroNfse: string | null = null;
  let pdfUrl: string | null = null;
  let xmlUrl: string | null = null;

  if (data.usar_nfsio && process.env.NFSIO_API_KEY && process.env.NFSIO_EMPRESA_ID) {
    const nfse = await nfsioEmitirNota({
      tomadorNome:       nota.cliente.nome,
      tomadorCpfCnpj:    nota.cliente.cpf_cnpj ?? undefined,
      tomadorEmail:      nota.cliente.email ?? undefined,
      valorServico:      Number(nota.valor),
      descricaoServico:  nota.descricao,
      codigoServico:     data.codigo_servico ?? "6.02",
      aliquotaIss:       data.aliquota_iss ?? 5,
    });
    nfsioId    = nfse.id;
    nfseProvider = "nfsio";
    numeroNfse = nfse.number ?? null;
    pdfUrl     = nfse.pdfUrl ?? null;
    xmlUrl     = nfse.xmlUrl ?? null;
  } else if (data.usar_asaas) {
    const apiKey = await obterChaveAsaas(empresaId);
    const customer = await asaasGetOrCreateCustomer(
      nota.cliente.nome,
      nota.cliente.cpf_cnpj ?? undefined,
      nota.cliente.email ?? undefined,
      apiKey,
    );
    const invoice = await asaasEmitirNFSe({
      customerId:    customer.id,
      valor:         Number(nota.valor),
      descricao:     nota.descricao,
      codigoServico: data.codigo_servico || undefined,
    }, apiKey);
    asaasInvoiceId = invoice.id;
    nfseProvider   = "asaas";
    numeroNfse     = invoice.number ?? null;
    pdfUrl         = invoice.pdf ?? null;
    xmlUrl         = invoice.xml ?? null;
  }

  await prisma.notaFiscal.update({
    where: { id },
    data: {
      status:           "EMITIDA",
      numero:           data.numero || numeroNfse || null,
      data_emissao:     parseLocalDate(data.data_emissao),
      data_vencimento:  data.data_vencimento ? parseLocalDate(data.data_vencimento) : null,
      codigo_servico:   data.codigo_servico || null,
      aliquota_iss:     data.aliquota_iss ?? null,
      nfsio_id:         nfsioId,
      asaas_invoice_id: asaasInvoiceId,
      nfse_provider:    nfseProvider,
      numero_nfse:      numeroNfse,
      pdf_url:          pdfUrl,
      xml_url:          xmlUrl,
    },
  });

  await registrar({ recurso: "faturamento", acao: "emitir", registroId: id, detalhes: { provider: nfseProvider } });
  revalidatePath("/faturamento");
  return { ok: true, nfsioId, asaasInvoiceId, pdfUrl };
}

export async function consultarStatusNfse(id: string) {
  await verificarPermissao("faturamento", "editar");
  const empresaId = await obterEmpresaAtiva();

  const nota = await prisma.notaFiscal.findFirst({ where: { id, empresa_id: empresaId } });
  if (!nota) throw new Error("Nota não encontrada");

  if (nota.nfse_provider === "asaas" && nota.asaas_invoice_id) {
    const apiKey = await obterChaveAsaas(empresaId);
    const invoice = await asaasConsultarNFSe(nota.asaas_invoice_id, apiKey);
    await prisma.notaFiscal.update({
      where: { id },
      data: {
        numero_nfse: invoice.number ?? nota.numero_nfse,
        pdf_url:     invoice.pdf    ?? nota.pdf_url,
        xml_url:     invoice.xml    ?? nota.xml_url,
      },
    });
    revalidatePath("/faturamento");
    return { ok: true, status: invoice.status, pdfUrl: invoice.pdf };
  }

  if (!nota.nfsio_id) throw new Error("Esta nota não tem NFS-e emitida via NFSe.io");

  const nfse = await nfsioConsultarNota(nota.nfsio_id);
  await prisma.notaFiscal.update({
    where: { id },
    data: {
      numero_nfse: nfse.number ?? nota.numero_nfse,
      pdf_url:     nfse.pdfUrl ?? nota.pdf_url,
      xml_url:     nfse.xmlUrl ?? nota.xml_url,
    },
  });

  revalidatePath("/faturamento");
  return { ok: true, status: nfse.status, pdfUrl: nfse.pdfUrl };
}

export async function cancelarNotaNfsio(id: string) {
  await verificarPermissao("faturamento", "editar");
  const empresaId = await obterEmpresaAtiva();

  const nota = await prisma.notaFiscal.findFirst({ where: { id, empresa_id: empresaId } });
  if (!nota) throw new Error("Nota não encontrada");

  if (nota.nfse_provider === "asaas" && nota.asaas_invoice_id) {
    const apiKey = await obterChaveAsaas(empresaId);
    try { await asaasCancelarNFSe(nota.asaas_invoice_id, apiKey); } catch { /* ignora */ }
  } else if (nota.nfsio_id) {
    try { await nfsioCancelarNota(nota.nfsio_id); } catch { /* ignora */ }
  }

  await prisma.notaFiscal.update({
    where: { id },
    data: { status: "CANCELADA" },
  });

  await registrar({ recurso: "faturamento", acao: "cancelar_nfse", registroId: id });
  revalidatePath("/faturamento");
  return { ok: true };
}

export async function enviarNotaPorEmail(id: string) {
  await verificarPermissao("faturamento", "editar");
  const empresaId = await obterEmpresaAtiva();

  const nota = await prisma.notaFiscal.findFirst({
    where: { id, empresa_id: empresaId, status: { in: ["EMITIDA", "PAGA"] } },
    include: { cliente: true, empresa: { select: { nome: true } } },
  });
  const nacional = nota?.nfse_provider === "nacional" && !!nota.nfse_xml && !!nota.nfse_chave_acesso;
  if (!nota || (!nacional && nota.status !== "EMITIDA")) throw new Error("Nota não encontrada ou não emitida");

  const email = nota.cliente.email;
  if (!email) throw new Error("Cliente não possui e-mail cadastrado");

  if (nacional) {
    const danfse = await danfseDaNota(id, empresaId);
    if (!danfse) throw new Error("XML da NFS-e não disponível");
    await enviarNfse({
      para: email,
      clienteNome: nota.cliente.nome,
      empresaNome: nota.empresa.nome,
      numero: danfse.nfse.numero,
      competencia: danfse.nfse.competencia,
      valor: Number(nota.valor),
      descricao: nota.descricao,
      chaveAcesso: nota.nfse_chave_acesso!,
      linkConsulta: urlConsultaPublica(nota.nfse_chave_acesso!),
      pdf: danfse.pdf,
      xml: nota.nfse_xml!,
    });
  } else {
    await enviarLembrete(
      email,
      `NF ${nota.numero ?? nota.id.slice(0, 6)} — ${nota.descricao}`,
      nota.data_vencimento ?? nota.data_emissao ?? new Date(),
    );
  }

  await prisma.notaFiscal.update({
    where: { id },
    data: { email_enviado: true, email_enviado_em: new Date() },
  });

  await registrar({ recurso: "faturamento", acao: "enviar_email", registroId: id });
  revalidatePath("/faturamento");
  return { ok: true };
}

export async function baixarNota(id: string) {
  await verificarPermissao("faturamento", "editar");
  const empresaId = await obterEmpresaAtiva();

  await prisma.notaFiscal.updateMany({
    where: { id, empresa_id: empresaId, status: "EMITIDA" },
    data: { status: "PAGA" },
  });

  await registrar({ recurso: "faturamento", acao: "baixar", registroId: id });
  revalidatePath("/faturamento");
  return { ok: true };
}

export async function cancelarNota(id: string) {
  await verificarPermissao("faturamento", "editar");
  const empresaId = await obterEmpresaAtiva();

  await prisma.notaFiscal.updateMany({
    where: { id, empresa_id: empresaId, status: { not: "PAGA" } },
    data: { status: "CANCELADA" },
  });

  await registrar({ recurso: "faturamento", acao: "cancelar", registroId: id });
  revalidatePath("/faturamento");
  return { ok: true };
}

export async function excluirNota(id: string) {
  await verificarPermissao("faturamento", "excluir");
  const empresaId = await obterEmpresaAtiva();

  const { count } = await prisma.notaFiscal.deleteMany({
    where: { id, empresa_id: empresaId, status: "PENDENTE" },
  });
  if (!count) throw new Error("Somente notas pendentes podem ser excluídas.");

  await registrar({ recurso: "faturamento", acao: "excluir", registroId: id });
  revalidatePath("/faturamento");
  return { ok: true };
}

export async function gerarRecebivel(id: string) {
  await verificarPermissao("faturamento", "editar");
  const empresaId = await obterEmpresaAtiva();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const nota = await prisma.notaFiscal.findUnique({
    where: { id, empresa_id: empresaId },
  });
  if (!nota) throw new Error("Nota não encontrada");

  const recebivel = await prisma.recebivel.create({
    data: {
      empresa_id: empresaId,
      criado_por: user?.id,
      cliente_id: nota.cliente_id,
      contrato_id: nota.contrato_id,
      descricao: `NF ${nota.numero ?? nota.id.slice(0, 6)} — ${nota.descricao}`,
      valor: nota.valor,
      data_vencimento: nota.data_vencimento ?? nota.data_emissao ?? new Date(),
    },
  });

  await registrar({ recurso: "faturamento", acao: "gerar_recebivel", registroId: id });
  revalidatePath("/faturamento");
  revalidatePath("/financeiro/recebiveis");
  return { ok: true, recebivelId: recebivel.id };
}

export async function gerarNFdeRecebivel(recebivelId: string) {
  await verificarPermissao("faturamento", "criar");
  const empresaId = await obterEmpresaAtiva();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const recebivel = await prisma.recebivel.findFirst({
    where: { id: recebivelId, empresa_id: empresaId },
    include: { nota_fiscal: { select: { id: true } } },
  });
  if (!recebivel) throw new Error("Recebível não encontrado");
  if (recebivel.nota_fiscal) throw new Error("Este recebível já possui uma nota fiscal vinculada");
  if (!recebivel.cliente_id) throw new Error("Recebível sem cliente vinculado");

  const competencia = new Date(recebivel.data_vencimento);
  competencia.setDate(1);

  const nota = await prisma.notaFiscal.create({
    data: {
      empresa_id: empresaId,
      criado_por: user?.id,
      cliente_id: recebivel.cliente_id,
      contrato_id: recebivel.contrato_id ?? null,
      recebivel_id: recebivel.id,
      descricao: recebivel.descricao,
      valor: recebivel.valor,
      competencia,
      data_vencimento: recebivel.data_vencimento,
      observacoes: recebivel.numero_parcela
        ? `Parcela ${recebivel.numero_parcela}${recebivel.total_parcelas ? `/${recebivel.total_parcelas}` : ""}`
        : null,
    },
  });

  await registrar({ recurso: "faturamento", acao: "gerar_nf_recebivel", registroId: nota.id, detalhes: { recebivelId } });
  revalidatePath("/faturamento");
  return { ok: true, notaId: nota.id };
}
