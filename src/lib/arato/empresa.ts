import { cache } from "react";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";

const CNPJS_AGB = ["49578526000142", "49.578.526/0001-42"];

export const buscarEmpresaArato = cache(async () => {
  const empresas = await prisma.empresa.findMany({
    where: { cnpj: { in: CNPJS_AGB }, status: "ATIVA" },
    select: { id: true, nome: true },
    take: 2,
  });

  return empresas.length === 1 ? empresas[0] : null;
});

export async function verificarVinculoArato(usuarioId: string, empresaAtiva: string) {
  const empresa = await buscarEmpresaArato();
  if (!empresa || empresa.id !== empresaAtiva) return null;

  const membro = await prisma.membroEmpresa.findUnique({
    where: { usuario_id_empresa_id: { usuario_id: usuarioId, empresa_id: empresa.id } },
    select: { ativo: true },
  });

  return membro?.ativo ? empresa : null;
}

export const exigirAcessoArato = cache(async () => {
  const empresaAtiva = (await cookies()).get("empresa_ativa")?.value;
  if (!empresaAtiva) notFound();

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) notFound();

  const empresa = await verificarVinculoArato(user.id, empresaAtiva);
  if (!empresa) notFound();

  return { ...empresa, usuarioId: user.id };
});
