import { editarPacotesArato, esquemaEdicaoPacotesArato } from "@/lib/arato/catalogo";
import { exigirAcessoArato } from "@/lib/arato/empresa";

export async function PUT(req: Request) {
  const empresa = await exigirAcessoArato();
  const dados = esquemaEdicaoPacotesArato.safeParse(await req.json().catch(() => null));
  if (!dados.success) return Response.json({ erro: "Revise os recursos escolhidos." }, { status: 422 });
  const resultado = await editarPacotesArato(dados.data, empresa.usuarioId);
  if (resultado.estado === "recusado") {
    return Response.json({ erro: "O catálogo mudou ou a edição foi recusada pelo Arato. Recarregue a página." }, { status: 409 });
  }
  if (resultado.estado !== "ok") return Response.json({ erro: "O Arato não confirmou a alteração. Confira o catálogo antes de tentar novamente." }, { status: 503 });
  return Response.json(resultado.dados);
}
