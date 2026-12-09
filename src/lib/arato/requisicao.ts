import "server-only";

export async function lerDadosArato(request: Request, limite: number) {
  const origem = request.headers.get("origin");
  const url = new URL(request.url);
  const host = request.headers.get("host");
  const origemDestino = host ? `${url.protocol}//${host}` : url.origin;
  if (origem && origem !== origemDestino) {
    return { erro: Response.json({ erro: "Origem não permitida." }, { status: 403 }) };
  }
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return { erro: Response.json({ erro: "Formato inválido." }, { status: 415 }) };
  }
  try {
    const texto = await request.text();
    if (Buffer.byteLength(texto) > limite) {
      return { erro: Response.json({ erro: "Dados muito longos." }, { status: 413 }) };
    }
    return { dados: JSON.parse(texto) as unknown };
  } catch {
    return { erro: Response.json({ erro: "Dados inválidos." }, { status: 400 }) };
  }
}
