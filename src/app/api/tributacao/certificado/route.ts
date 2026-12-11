import { LIMITE_CERTIFICADO_A1 } from "@/lib/certificado-a1-limite";
import { gravarCertificadoFiscal } from "@/lib/certificado-fiscal";
import { obterEmpresaAtiva, verificarPermissao } from "@/lib/permissoes";

export const runtime = "nodejs";

const maxCorpo = LIMITE_CERTIFICADO_A1 + 16 * 1024;

export async function POST(req: Request) {
  const url = new URL(req.url);
  const host = req.headers.get("host") ?? url.host;
  const origem = req.headers.get("origin");
  if (!origem || origem !== `${url.protocol}//${host}`) {
    return Response.json({ error: "Origem do envio inválida. Reabra a página e tente novamente." }, { status: 403 });
  }

  let empresaId;
  try {
    await verificarPermissao("configuracoes", "editar");
    empresaId = await obterEmpresaAtiva();
  } catch (erro) {
    const mensagem = erro instanceof Error ? erro.message : "";
    if (mensagem === "Não autenticado") return Response.json({ error: "Sua sessão expirou. Entre novamente." }, { status: 401 });
    if (mensagem === "Acesso negado" || mensagem === "Nenhuma empresa selecionada" || mensagem.startsWith("Sem permissão")) {
      return Response.json({ error: "Você precisa de permissão para editar os dados fiscais da empresa ativa." }, { status: 403 });
    }
    return Response.json({ error: "Não foi possível conferir seu acesso à empresa. Tente novamente." }, { status: 503 });
  }

  const tipo = req.headers.get("content-type");
  if (!tipo?.toLowerCase().startsWith("multipart/form-data;") || !req.body) {
    return Response.json({ error: "Selecione o certificado e tente novamente." }, { status: 415 });
  }
  const arquivoGrande = () => Response.json({ error: "O certificado deve ter até 1 MB." }, { status: 413 });
  if (Number(req.headers.get("content-length")) > maxCorpo) return arquivoGrande();

  let dados;
  let recebidos = 0;
  const partes: Uint8Array[] = [];
  const leitor = req.body.getReader();
  try {
    for (let parte = await leitor.read(); !parte.done; parte = await leitor.read()) {
      recebidos += parte.value.byteLength;
      if (recebidos > maxCorpo) return arquivoGrande();
      partes.push(parte.value);
    }
    const bytes = new Uint8Array(Buffer.concat(partes, recebidos));
    dados = await new Response(bytes, { headers: { "content-type": tipo } }).formData();
  } catch {
    return Response.json({ error: "O envio do arquivo foi interrompido. Selecione novamente o certificado." }, { status: 400 });
  } finally {
    leitor.releaseLock();
  }

  try {
    const resultado = await gravarCertificadoFiscal(empresaId, dados);
    return resultado.ok ? Response.json(resultado) : Response.json({ error: resultado.error }, { status: resultado.status });
  } catch {
    console.error("[certificado-fiscal] Falha ao registrar o certificado após o envio.");
    return Response.json({ error: "O servidor não confirmou o cadastro do certificado. Recarregue a página para conferir." }, { status: 503 });
  }
}
