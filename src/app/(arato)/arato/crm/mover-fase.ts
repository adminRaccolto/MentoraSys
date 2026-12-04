import type { FaseCrmArato } from "@/lib/arato/fases-crm";

export async function moverFase(id: string, faseAtual: FaseCrmArato, novaFase: FaseCrmArato) {
  try {
    const resposta = await fetch("/api/arato/crm/fase", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, faseAtual, novaFase }),
    });
    if (resposta.ok) return { ok: true } as const;
    const dados = await resposta.json().catch(() => null);
    return {
      ok: false,
      mensagem: typeof dados?.erro === "string" ? dados.erro : "Não foi possível alterar a fase.",
      conflito: resposta.status === 409,
    } as const;
  } catch {
    return { ok: false, mensagem: "Falha de conexão. Tente novamente.", conflito: false } as const;
  }
}
