import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { emitirMensalidadeArato } from "@/lib/arato/recorrencia";
import { lerDadosArato } from "@/lib/arato/requisicao";

export async function POST(request: Request) {
  const empresa = await exigirAcessoArato();
  const entrada = await lerDadosArato(request, 4096);
  if (entrada.erro) return entrada.erro;
  const valido = z.object({ id: z.uuid() }).safeParse(entrada.dados);
  if (!valido.success) return Response.json({ erro: "Mensalidade inválida." }, { status: 422 });
  try {
    if (!await emitirMensalidadeArato(empresa.id, valido.data.id)) {
      return Response.json({ erro: "Confira o cadastro do cliente e a configuração do Asaas ou aguarde a solicitação em andamento." }, { status: 409 });
    }
  } catch {
    return Response.json({ erro: "O Asaas ainda não confirmou a emissão da cobrança." }, { status: 503 });
  }
  revalidatePath("/arato/faturamento");
  revalidatePath("/arato/financeiro");
  return Response.json({ ok: true });
}
