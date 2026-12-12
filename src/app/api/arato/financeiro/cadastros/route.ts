import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { lerDadosArato } from "@/lib/arato/requisicao";
import { prisma } from "@/lib/prisma";

const base = { id: z.uuid(), nome: z.string().trim().min(2).max(120), ativo: z.boolean() };
const texto = (max: number) => z.string().trim().max(max).transform(valor => valor || null);
const dia = z.number().int().min(1).max(31);
const cadastro = z.discriminatedUnion("cadastro", [
  z.object({ ...base, cadastro: z.literal("fornecedores"), documento: texto(22), email: z.email().or(z.literal("")).transform(valor => valor || null), telefone: texto(30) }),
  z.object({ ...base, cadastro: z.literal("contas"), tipo: z.enum(["BANCO", "CAIXA", "DIGITAL"]), saldo_inicial: z.number().min(-100_000_000).max(100_000_000).multipleOf(0.01), banco: texto(80), agencia: texto(20), numero: texto(30) }),
  z.object({ ...base, cadastro: z.literal("cartoes"), quatro_digitos: z.string().regex(/^(\d{4})?$/).transform(valor => valor || null),
    dia_fechamento: dia, dia_vencimento: dia, conta_financeira_id: z.uuid() }),
]);

export async function PUT(req: Request) {
  const empresa = await exigirAcessoArato();
  const entrada = await lerDadosArato(req, 4096);
  if (entrada.erro) return entrada.erro;
  const resultado = cadastro.safeParse(entrada.dados);
  if (!resultado.success) return Response.json({ erro: "Confira o nome, os campos do cadastro e os dias do cartão." }, { status: 422 });

  const d = resultado.data;
  const chave = { empresa_id: empresa.id, id: d.id };
  const where = { empresa_id_id: chave };
  try {
    if (d.cadastro === "fornecedores") {
      const update = { nome: d.nome, documento: d.documento, email: d.email, telefone: d.telefone, ativo: d.ativo };
      await prisma.aratoFornecedor.upsert({ where, create: { ...chave, ...update }, update });
    } else if (d.cadastro === "contas") {
      const update = { nome: d.nome, tipo: d.tipo, banco: d.banco, agencia: d.agencia, numero: d.numero, saldo_inicial: d.saldo_inicial, ativo: d.ativo };
      await prisma.aratoContaFinanceira.upsert({ where, create: { ...chave, ...update }, update });
    } else {
      const conta = await prisma.aratoContaFinanceira.findFirst({
        where: { empresa_id: empresa.id, id: d.conta_financeira_id, ativo: true }, select: { id: true },
      });
      if (!conta) return Response.json({ erro: "Escolha a conta ativa usada para pagar este cartão." }, { status: 422 });
      const update = { nome: d.nome, quatro_digitos: d.quatro_digitos, dia_fechamento: d.dia_fechamento,
        dia_vencimento: d.dia_vencimento, conta_financeira_id: conta.id, ativo: d.ativo };
      await prisma.aratoCartao.upsert({ where, create: { ...chave, ...update }, update });
    }
  } catch {
    return Response.json({ erro: "Não foi possível salvar o cadastro. Confira os dados antes de repetir." }, { status: 409 });
  }
  revalidatePath("/arato/financeiro");
  revalidatePath("/arato/financeiro/cadastros");
  return Response.json({ ok: true });
}
