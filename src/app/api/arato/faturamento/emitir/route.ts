import { exigirAcessoArato } from "@/lib/arato/empresa";

export async function POST() {
  await exigirAcessoArato();
  return Response.json({ erro: "A emissão de novas cobranças está indisponível." }, { status: 503 });
}
