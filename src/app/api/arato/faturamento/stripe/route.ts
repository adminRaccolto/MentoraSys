import { z } from "zod";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import { lerDadosArato } from "@/lib/arato/requisicao";
import { emitirCobrancaStripeArato, FalhaStripeArato, stripeCobrancasArato } from "@/lib/arato/stripe-cobrancas";

export async function POST(req: Request) {
  const empresa = await exigirAcessoArato();
  const config = stripeCobrancasArato();
  if (!config) return Response.json({ erro: "A cobrança Stripe está indisponível." }, { status: 503 });
  const entrada = await lerDadosArato(req, 2048);
  if (entrada.erro) return entrada.erro;
  const dados = z.object({ titulo_id: z.uuid() }).safeParse(entrada.dados);
  if (!dados.success) return Response.json({ erro: "Mensalidade inválida." }, { status: 422 });

  try {
    await emitirCobrancaStripeArato(config.stripe, empresa.id, dados.data.titulo_id);
    return Response.json({ ok: true });
  } catch (erro) {
    if (erro instanceof FalhaStripeArato) return Response.json({ erro: erro.message }, { status: erro.status });
    return Response.json({ erro: "A Stripe não confirmou a operação. Consulte a mesma mensalidade para retomar." }, { status: 502 });
  }
}
