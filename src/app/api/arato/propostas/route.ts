import { revalidatePath } from "next/cache";
import { avancarFaseCrm } from "@/lib/arato/avancar-crm";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { consultarCatalogoArato } from "@/lib/arato/catalogo";
import { esquemaPropostaArato, totalMensalProposta } from "@/lib/arato/propostas";
import { lerDadosArato } from "@/lib/arato/requisicao";
import { prisma } from "@/lib/prisma";

async function salvarProposta(request: Request, editar: boolean) {
  const empresa = await exigirAcessoArato();

  const entrada = await lerDadosArato(request, 8192);
  if (entrada.erro) return entrada.erro;

  const resultado = esquemaPropostaArato.safeParse(entrada.dados);
  if (!resultado.success) return Response.json({ erro: "Confira os valores e os itens da proposta." }, { status: 422 });

  const proposta = resultado.data;
  if (editar && !proposta.versao) return Response.json({ erro: "Reabra a proposta antes de editar." }, { status: 422 });
  const escopo = { id: proposta.id, empresa_id: empresa.id, oportunidade_id: proposta.oportunidade_id };
  if (!editar && await prisma.aratoProposta.findFirst({ where: escopo, select: { id: true } })) {
    return Response.json({ ok: true, id: proposta.id });
  }

  const oportunidade = await prisma.aratoOportunidade.findFirst({
    where: { id: proposta.oportunidade_id, empresa_id: empresa.id },
    select: { id: true },
  });
  if (!oportunidade) return Response.json({ erro: "Oportunidade não encontrada." }, { status: 404 });

  const catalogo = await consultarCatalogoArato();
  if (catalogo.estado !== "ok") return Response.json({ erro: "Catálogo do Arato indisponível. Tente novamente." }, { status: 503 });

  const pacote = catalogo.dados.pacotes.find(item => item.id === proposta.pacote_id);
  if (!pacote) return Response.json({ erro: "Escolha um pacote do catálogo." }, { status: 422 });

  const vendaveis = new Map(catalogo.dados.add_ons
    .filter(item => !item.em_breve && !item.venda_suspensa && !item.incluido_em.includes(pacote.id))
    .map(item => [item.id, item]));
  const adicionais = [];
  for (const item of proposta.adicionais) {
    const referencia = vendaveis.get(item.id);
    const quantidade = item.quantidade ?? 1;
    if (!referencia || (!referencia.por_quantidade && quantidade !== 1)) {
      return Response.json({ erro: "Confira os adicionais disponíveis e suas quantidades." }, { status: 422 });
    }
    const valorUnitario = referencia.preco_mensal ?? item.mensalidade;
    adicionais.push({
      id: item.id, nome: referencia.nome, quantidade, valor_unitario: valorUnitario,
      mensalidade: Math.round(valorUnitario * 100) * quantidade / 100,
    });
  }

  const dados = {
    pacote_id: pacote.id,
    pacote_nome: pacote.nome,
    mensalidade: proposta.mensalidade,
    adicionais,
    total_mensal: totalMensalProposta(proposta.mensalidade, adicionais),
    observacoes: proposta.observacoes || null,
  };

  if (editar) {
    const alteradas = await prisma.aratoProposta.updateMany({
      where: { ...escopo, atualizado_em: new Date(proposta.versao!), aceite_registrado_em: null, publicada_em: null },
      data: dados,
    });
    if (alteradas.count !== 1) {
      const atual = await prisma.aratoProposta.findFirst({ where: escopo, select: { aceite_registrado_em: true } });
      if (atual?.aceite_registrado_em) {
        return Response.json({ erro: "A proposta aceita está disponível para consulta em Contratos." }, { status: 409 });
      }
      return atual
        ? Response.json({ erro: "O rascunho mudou. Feche e reabra para editar a versão atual." }, { status: 409 })
        : Response.json({ erro: "Proposta não encontrada." }, { status: 404 });
    }
  } else {
    const [inseridas] = await prisma.$transaction([
      prisma.aratoProposta.createMany({ data: { ...escopo, ...dados }, skipDuplicates: true }),
      avancarFaseCrm(prisma, { empresa_id: empresa.id, id: oportunidade.id, propostas: { some: { id: proposta.id } } }, "PROPOSTA"),
    ]);
    if (inseridas.count === 0 && !(await prisma.aratoProposta.findFirst({ where: escopo, select: { id: true } }))) {
      return Response.json({ erro: "Este rascunho não pode ser salvo. Abra uma nova proposta." }, { status: 409 });
    }
  }

  revalidatePath("/arato/propostas");
  revalidatePath("/arato/crm");
  return Response.json({ ok: true, id: proposta.id });
}

export function POST(request: Request) {
  return salvarProposta(request, false);
}

export function PATCH(request: Request) {
  return salvarProposta(request, true);
}
