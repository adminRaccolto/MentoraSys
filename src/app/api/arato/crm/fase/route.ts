import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { fasesCrmArato } from "@/lib/arato/fases-crm";
import { lerDadosArato } from "@/lib/arato/requisicao";
import { prisma } from "@/lib/prisma";

const fase = z.enum(fasesCrmArato);
const mudancaDeFase = z.object({
  id: z.string().regex(/^[a-f0-9]{64}$/),
  faseAtual: fase.exclude(["IMPLANTACAO"]),
  novaFase: fase.exclude(["IMPLANTACAO"]),
});

export async function PATCH(request: Request) {
  const empresa = await exigirAcessoArato();
  const entrada = await lerDadosArato(request, 2048);
  if (entrada.erro) return entrada.erro;

  const validacao = mudancaDeFase.safeParse(entrada.dados);
  if (!validacao.success) return Response.json({ erro: "Confira a fase selecionada." }, { status: 422 });

  const { id, faseAtual, novaFase } = validacao.data;
  const escopo = { id, empresa_id: empresa.id };
  const resultado = await prisma.aratoOportunidade.updateMany({
    where: { ...escopo, fase: faseAtual },
    data: { fase: novaFase },
  });
  if (!resultado.count) {
    const atual = await prisma.aratoOportunidade.findFirst({ where: escopo, select: { fase: true } });
    if (!atual) return Response.json({ erro: "Oportunidade não encontrada." }, { status: 404 });
    if (atual.fase !== novaFase) {
      return Response.json({ erro: "A fase mudou. Atualize o CRM e tente novamente." }, { status: 409 });
    }
  }
  revalidatePath("/arato/crm");
  return Response.json({ ok: true });
}
