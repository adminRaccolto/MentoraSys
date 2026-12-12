"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { moedaArato } from "@/lib/arato/apresentacao";

type Cadastro = "fornecedores" | "contas" | "cartoes";
type Registro = {
  id: string; nome: string; ativo: boolean;
  documento?: string | null; email?: string | null; telefone?: string | null;
  saldo_inicial?: number; saldo_registrado?: number;
  tipo?: string; banco?: string | null; agencia?: string | null; numero?: string | null;
  quatro_digitos?: string | null; dia_fechamento?: number; dia_vencimento?: number; conta_financeira_id?: string;
};
const campo = "min-h-10 rounded-md border border-[#cedbd1] bg-white px-3";
const rotulo = "grid gap-1 text-sm";

export default function CadastrosFinanceiros({ cadastro, registros, contas }: {
  cadastro: Cadastro; registros: Registro[]; contas: Registro[];
}) {
  const router = useRouter();
  const [registro, setRegistro] = useState<Registro | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  async function salvar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!registro) return;
    const campos = Object.fromEntries(new FormData(evento.currentTarget));
    const dados = {
      ...campos, id: registro.id, cadastro, ativo: campos.ativo === "on",
      saldo_inicial: Number(campos.saldo_inicial),
      dia_fechamento: Number(campos.dia_fechamento), dia_vencimento: Number(campos.dia_vencimento),
    };
    setErro(""); setSalvando(true);
    try {
      const resposta = await fetch("/api/arato/financeiro/cadastros", {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(dados),
      });
      const resultado = await resposta.json();
      if (!resposta.ok || !resultado.ok) {
        setErro(resultado.erro ?? "Não foi possível salvar.");
        return;
      }
      setRegistro(null); router.refresh();
    } catch { setErro("Não foi possível confirmar o cadastro."); }
    finally { setSalvando(false); }
  }

  return (
    <section className="rounded-xl border bg-white p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">{cadastro === "contas" ? "Contas financeiras" : cadastro === "cartoes" ? "Cartões cadastrados" : "Fornecedores cadastrados"}</h2>
        <button type="button" className="rounded-md bg-[#234d43] px-3 py-2 text-sm text-white" disabled={salvando}
          onClick={() => { setErro(""); setRegistro({ id: crypto.randomUUID(), nome: "", ativo: true }); }}>Novo cadastro</button>
      </div>
      {registro && (
        <form key={registro.id} onSubmit={salvar} className="mt-4 rounded-md border p-4">
          <fieldset disabled={salvando} className="grid gap-3 sm:grid-cols-2">
            <legend className="mb-3 font-medium">{registro.nome ? "Editar cadastro" : "Novo cadastro"}</legend>
            <label className={rotulo}>Nome<input name="nome" required minLength={2} maxLength={120} defaultValue={registro.nome} className={campo} /></label>
            {cadastro === "fornecedores" && <>
              <label className={rotulo}>CPF ou CNPJ<input name="documento" maxLength={22} defaultValue={registro.documento ?? ""} className={campo} /></label>
              <label className={rotulo}>E-mail<input name="email" type="email" defaultValue={registro.email ?? ""} className={campo} /></label>
              <label className={rotulo}>Telefone<input name="telefone" type="tel" maxLength={30} defaultValue={registro.telefone ?? ""} className={campo} /></label>
            </>}
            {cadastro === "contas" && <>
              <label className={rotulo}>Tipo<select name="tipo" className={campo} defaultValue={registro.tipo ?? "BANCO"}>
                <option value="BANCO">Conta bancária</option><option value="CAIXA">Caixa</option><option value="DIGITAL">Conta digital</option>
              </select></label>
              <label className={rotulo}>Instituição<input name="banco" maxLength={80} defaultValue={registro.banco ?? ""} className={campo} /></label>
              <label className={rotulo}>Agência<input name="agencia" maxLength={20} defaultValue={registro.agencia ?? ""} className={campo} /></label>
              <label className={rotulo}>Saldo inicial (R$)<input name="saldo_inicial" type="number" required min={-100000000} max={100000000} step="0.01" defaultValue={registro.saldo_inicial ?? 0} className={campo} /></label>
              <label className={rotulo}>Número e dígito<input name="numero" maxLength={30} defaultValue={registro.numero ?? ""} className={campo} /></label>
            </>}
            {cadastro === "cartoes" && <>
              <label className={rotulo}>Últimos quatro dígitos<input name="quatro_digitos" maxLength={4} inputMode="numeric" pattern="[0-9]{4}" defaultValue={registro.quatro_digitos ?? ""} className={campo} /></label>
              <label className={rotulo}>Dia do fechamento<input name="dia_fechamento" type="number" min={1} max={31} required defaultValue={registro.dia_fechamento} className={campo} /></label>
              <label className={rotulo}>Dia do vencimento<input name="dia_vencimento" type="number" min={1} max={31} required defaultValue={registro.dia_vencimento} className={campo} /></label>
              <label className={rotulo}>Conta que paga a fatura<select className={campo} name="conta_financeira_id" required defaultValue={registro.conta_financeira_id ?? ""}>
                <option value="">Selecione</option>{contas.filter(conta => conta.ativo).map(conta => <option value={conta.id} key={conta.id}>{conta.nome}</option>)}
              </select></label>
              {!contas.some(conta => conta.ativo) && <p className="text-sm">Cadastre uma conta financeira ativa para vincular o cartão.</p>}
            </>}
            <label className="flex items-center gap-2 text-sm"><input name="ativo" type="checkbox" defaultChecked={registro.ativo} /> Cadastro ativo</label>
            <div className="flex gap-3 sm:col-span-2">
              <button className="rounded-md bg-[#234d43] px-3 py-2 text-sm text-white" type="submit">{salvando ? "Salvando…" : "Salvar"}</button>
              <button className="px-3 py-2 text-sm underline" type="button" onClick={() => setRegistro(null)}>Cancelar</button>
            </div>
          </fieldset>
          {erro && <p className="mt-3 text-sm text-red-700" role="alert">{erro}</p>}
        </form>
      )}
      <ul className="mt-4 divide-y">
        {registros.map(item => (
          <li key={item.id} className="flex justify-between gap-3 py-3 text-sm">
            <div>
              <strong>{item.nome}</strong> {!item.ativo && <span className="text-slate-500">· Inativo</span>}
              {cadastro === "fornecedores" && <p>{[item.documento, item.email, item.telefone].filter(Boolean).join(" · ")}</p>}
              {cadastro === "contas" && <><p>{[item.banco, item.agencia, item.numero].filter(Boolean).join(" · ")}</p><p>Saldo registrado {moedaArato.format(item.saldo_registrado ?? 0)}</p></>}
              {cadastro === "cartoes" && <p>{item.quatro_digitos && `Final ${item.quatro_digitos} · `}Fecha dia {item.dia_fechamento} · Vence dia {item.dia_vencimento}</p>}
            </div>
            <button type="button" disabled={salvando} className="underline" onClick={() => { setErro(""); setRegistro(item); }}>Editar</button>
          </li>
        ))}
      </ul>
      {!registros.length && <p className="mt-3 text-sm text-slate-500">Nenhum cadastro.</p>}
    </section>
  );
}
