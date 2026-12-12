"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formasArato, rotuloFormaArato } from "@/lib/arato/financeiro";
import { moedaArato } from "@/lib/arato/apresentacao";

export default function BaixarTitulo({ id, versao, descricao, valor, tipo, hoje, conta, forma, contas, voltar, estorno = false }: {
  id: string; versao: string; descricao: string; valor: number; tipo: "PAGAR" | "RECEBER"; hoje: string;
  conta: string | null; forma: string | null; contas: { id: string; nome: string }[]; voltar: string; estorno?: boolean;
}) {
  const router = useRouter();
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  function fechar() { router.replace(voltar, { scroll: false }); }
  async function confirmar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const dados = Object.fromEntries(new FormData(evento.currentTarget));
    setSalvando(true); setErro("");
    try {
      const resposta = await fetch("/api/arato/financeiro/baixa", {
        method: estorno ? "DELETE" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...dados, id, versao }),
      });
      const resultado = await resposta.json();
      if (!resposta.ok || !resultado.ok) setErro(resultado.erro ?? "Não foi possível confirmar a operação.");
      else { fechar(); router.refresh(); }
    } catch { setErro("Não foi possível confirmar a baixa. Atualize a página para conferir."); }
    finally { setSalvando(false); }
  }
  const campo = "min-h-10 rounded-md border border-[#cedbd1] bg-white px-3";
  return (
    <Dialog open onOpenChange={aberto => { if (!aberto && !salvando) fechar(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{estorno ? "Estornar baixa" : tipo === "PAGAR" ? "Registrar pagamento" : "Registrar recebimento"}</DialogTitle>
          <DialogDescription>{descricao} · {moedaArato.format(valor)}</DialogDescription>
        </DialogHeader>
        <form onSubmit={confirmar}>
          {estorno ? (
            <div className="grid gap-3">
              <p className="text-sm">O valor voltará aos títulos em aberto.</p>
              <button type="submit" disabled={salvando} className="justify-self-end rounded-md bg-[#234d43] px-4 py-2 text-sm text-white">{salvando ? "Estornando…" : "Confirmar estorno"}</button>
            </div>
          ) : <fieldset disabled={salvando || contas.length === 0} className="grid gap-3">
            <label className="grid gap-1 text-sm">Conta financeira
              <select required name="conta_id" defaultValue={conta && contas.some(item => item.id === conta) ? conta : ""} className={campo}>
                <option value="">Selecione a conta</option>{contas.map(item => <option key={item.id} value={item.id}>{item.nome}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-sm">Forma de pagamento
              <select required name="forma" defaultValue={forma === "CREDITO" ? "" : forma ?? ""} className={campo}>
                <option value="">Selecione</option>{formasArato.filter(item => item !== "CREDITO").map(item => <option key={item} value={item}>{rotuloFormaArato[item]}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-sm">Data
              <input type="date" name="data" required max={hoje} defaultValue={hoje} className={campo} />
            </label>
            <button type="submit" className="justify-self-end rounded-md bg-[#234d43] px-4 py-2 text-sm text-white">{salvando ? "Registrando…" : "Confirmar baixa"}</button>
          </fieldset>}
          {!estorno && contas.length === 0 && <Link className="mt-2 block text-sm underline" href="/arato/financeiro/cadastros?aba=contas">Cadastre uma conta financeira ativa</Link>}
          {erro && <p role="alert" className="mt-2 text-sm text-red-700">{erro}</p>}
        </form>
      </DialogContent>
    </Dialog>
  );
}
