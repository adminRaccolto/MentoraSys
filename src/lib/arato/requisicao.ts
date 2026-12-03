import "server-only";

export async function lerDadosArato(request: Request, limite: number) {
  const origem = request.headers.get("origin");
  if (origem && origem !== new URL(request.url).origin) {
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
