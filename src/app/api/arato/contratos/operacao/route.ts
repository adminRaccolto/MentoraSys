import { revalidatePath } from "next/cache";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { acaoOperacionalArato, ajustesContratoArato } from "@/lib/arato/fluxo-cliente";
import { ativarContratoArato, bloquearContratoArato, FalhaOperacaoArato, sincronizarAssinaturaArato, solicitarAssinaturaArato } from "@/lib/arato/operacao";
import { lerDadosArato } from "@/lib/arato/requisicao";
import { prisma } from "@/lib/prisma";

export async function PUT(request: Request) {
  const empresa = await exigirAcessoArato();
  const entrada = await lerDadosArato(request, 4096);
  if (entrada.erro) return entrada.erro;
  const valido = ajustesContratoArato.safeParse(entrada.dados);
  if (!valido.success) return Response.json({ erro: "Confira os dados do contratante e da recorrência." }, { status: 422 });
  const { id, versao, ...data } = valido.data;
  const contrato = await prisma.aratoContrato.findFirst({ where: { id, empresa_id: empresa.id }, select: {
    cliente_nome: true, cliente_email: true, cliente_documento: true, fazenda_nome: true,
    assinatura_solicitada_em: true, provisionamento_solicitado_em: true,
  } });
  if (!contrato) return Response.json({ erro: "Contrato não encontrado." }, { status: 404 });
  const identidadeProvisoria = contrato.assinatura_solicitada_em || contrato.provisionamento_solicitado_em;
  if (identidadeProvisoria && (contrato.cliente_nome !== data.cliente_nome || contrato.cliente_email !== data.cliente_email
    || contrato.cliente_documento !== data.cliente_documento || contrato.fazenda_nome !== data.fazenda_nome)) {
    return Response.json({ erro: "Os dados usados na assinatura ou no cadastro já foram registrados." }, { status: 409 });
  }
  const alterados = await prisma.aratoContrato.updateMany({
    where: { id, empresa_id: empresa.id, atualizado_em: new Date(versao) }, data,
  });
  if (!alterados.count) return Response.json({ erro: "O contrato mudou. Reabra as configurações." }, { status: 409 });
  revalidatePath("/arato/contratos");
  return Response.json({ ok: true });
}

export async function POST(request: Request) {
  const empresa = await exigirAcessoArato();
  const entrada = await lerDadosArato(request, 4096);
  if (entrada.erro) return entrada.erro;
  const valido = acaoOperacionalArato.safeParse(entrada.dados);
  if (!valido.success) return Response.json({ erro: "Confira o contrato e a ação." }, { status: 422 });
  try {
    const { id, acao } = valido.data;
    if (acao === "ASSINAR") await solicitarAssinaturaArato(empresa.id, id);
    if (acao === "SINCRONIZAR_ASSINATURA") await sincronizarAssinaturaArato(empresa.id, id);
    if (acao === "ATIVAR") await ativarContratoArato(empresa.id, id, empresa.usuarioId);
    if (acao === "BLOQUEAR") await bloquearContratoArato(empresa.id, id);
  } catch (erro) {
    if (erro instanceof FalhaOperacaoArato) return Response.json({ erro: erro.message }, { status: erro.status });
    return Response.json({ erro: "A integração não confirmou a operação. Confira o registro antes de repetir." }, { status: 503 });
  }
  revalidatePath("/arato/contratos");
  revalidatePath("/arato/clientes");
  revalidatePath("/arato/crm");
  return Response.json({ ok: true });
}
