import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { criarNotificacao } from "@/lib/notificacoes";

export async function GET(req: Request) {
  const secret = req.headers.get("authorization")?.replace("Bearer ", "");
  if (secret !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const agora = new Date();
  const em3Dias = new Date(agora.getTime() + 3 * 24 * 60 * 60 * 1000);
  const em7Dias = new Date(agora.getTime() + 7 * 24 * 60 * 60 * 1000);
  const em24h = new Date(agora.getTime() + 24 * 60 * 60 * 1000);

  // Recebíveis vencendo em até 3 dias
  const recebiveisVencendo = await prisma.recebivel.findMany({
    where: {
      status: "PENDENTE",
      data_vencimento: { gte: agora, lte: em3Dias },
    },
    select: { id: true, empresa_id: true, descricao: true, valor: true, data_vencimento: true },
  });

  for (const r of recebiveisVencendo) {
    const chave = `recebivel_vencendo:${r.id}`;
    const jaExiste = await prisma.notificacao.findFirst({
      where: { empresa_id: r.empresa_id, tipo: chave },
    });
    if (!jaExiste) {
      await criarNotificacao({
        empresa_id: r.empresa_id,
        tipo: chave,
        titulo: "Recebível vencendo em breve",
        mensagem: `"${r.descricao}" vence em ${r.data_vencimento.toLocaleDateString("pt-BR")}.`,
        url: "/financeiro/recebiveis",
      });
    }
  }

  // Contratos vencendo em até 7 dias
  const contratosVencendo = await prisma.contrato.findMany({
    where: {
      status: { not: "CANCELADO" },
      data_fim: { gte: agora, lte: em7Dias },
    },
    select: { id: true, empresa_id: true, titulo: true, data_fim: true },
  });

  for (const c of contratosVencendo) {
    const chave = `contrato_vencendo:${c.id}`;
    const jaExiste = await prisma.notificacao.findFirst({
      where: { empresa_id: c.empresa_id, tipo: chave },
    });
    if (!jaExiste) {
      await criarNotificacao({
        empresa_id: c.empresa_id,
        tipo: chave,
        titulo: "Contrato próximo do vencimento",
        mensagem: `"${c.titulo}" vence em ${c.data_fim!.toLocaleDateString("pt-BR")}.`,
        url: "/contratos",
      });
    }
  }

  // Eventos nas próximas 24h
  const eventosProximos = await prisma.evento.findMany({
    where: {
      inicio: { gte: agora, lte: em24h },
    },
    select: { id: true, empresa_id: true, titulo: true, inicio: true, responsavel_id: true },
  });

  for (const ev of eventosProximos) {
    const chave = `evento_proximo:${ev.id}`;
    const jaExiste = await prisma.notificacao.findFirst({
      where: { empresa_id: ev.empresa_id, tipo: chave },
    });
    if (!jaExiste) {
      await criarNotificacao({
        empresa_id: ev.empresa_id,
        usuario_id: ev.responsavel_id,
        tipo: chave,
        titulo: "Evento em breve",
        mensagem: `"${ev.titulo}" começa às ${ev.inicio.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}.`,
        url: "/agenda",
      });
    }
  }

  // Certificado A1 da NFS-e vencendo (avisos aos 30, 15, 7 e 1 dia) ou vencido
  const em30Dias = new Date(agora.getTime() + 30 * 24 * 60 * 60 * 1000);
  const certificados = await prisma.configFiscal.findMany({
    where: { certificado_path: { not: null }, certificado_validade: { lte: em30Dias } },
    select: { empresa_id: true, certificado_validade: true },
  });

  for (const c of certificados) {
    const validade = c.certificado_validade!;
    const dias = Math.ceil((validade.getTime() - agora.getTime()) / 86_400_000);
    const faixa = dias <= 0 ? "vencido" : [1, 7, 15, 30].find((f) => dias <= f)!;
    const chave = `certificado_nfse:${validade.toISOString().slice(0, 10)}:${faixa}`;
    const jaExiste = await prisma.notificacao.findFirst({ where: { empresa_id: c.empresa_id, tipo: chave } });
    if (!jaExiste) {
      await criarNotificacao({
        empresa_id: c.empresa_id,
        tipo: chave,
        titulo: dias <= 0 ? "Certificado digital vencido" : "Certificado digital vencendo",
        mensagem: dias <= 0
          ? `O certificado A1 venceu em ${validade.toLocaleDateString("pt-BR")}. A emissão de NFS-e está bloqueada até enviar o novo.`
          : `O certificado A1 vence em ${dias} dia${dias === 1 ? "" : "s"} (${validade.toLocaleDateString("pt-BR")}). Renove e envie o novo arquivo.`,
        url: "/tributacao",
      });
    }
  }

  return NextResponse.json({
    ok: true,
    certificadosVencendo: certificados.length,
    recebiveisVencendo: recebiveisVencendo.length,
    contratosVencendo: contratosVencendo.length,
    eventosProximos: eventosProximos.length,
  });
}
