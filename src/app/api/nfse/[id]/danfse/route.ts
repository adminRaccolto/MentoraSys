import { NextResponse } from "next/server";
import { verificarPermissao, obterEmpresaAtiva } from "@/lib/permissoes";
import { danfseDaNota } from "@/lib/nfse/danfse";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await verificarPermissao("faturamento", "editar");
  } catch {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }
  const empresaId = await obterEmpresaAtiva();
  const { id } = await params;

  const r = await danfseDaNota(id, empresaId);
  if (!r) return NextResponse.json({ error: "XML da NFS-e não disponível" }, { status: 404 });

  const nome = `NFSe-${r.nfse.numero ?? r.nfse.chaveAcesso}.pdf`;
  const baixar = new URL(req.url).searchParams.has("download");
  return new NextResponse(new Uint8Array(r.pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${baixar ? "attachment" : "inline"}; filename="${nome}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
