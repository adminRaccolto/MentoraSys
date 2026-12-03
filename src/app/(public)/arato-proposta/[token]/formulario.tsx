"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";

type Dados = { cliente_nome: string; cliente_email: string; cliente_documento: string; fazenda_nome: string; aceite: boolean };
const campo = "w-full rounded-md border border-slate-300 px-3 py-2";

export default function Aceite({ token }: { token: string }) {
  const [aceita, setAceita] = useState(false);
  const { register, handleSubmit, setError, formState } = useForm<Dados>();
  async function salvar(dados: Dados) {
    try {
      const resposta = await fetch("/api/webhooks/arato/aceite", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...dados, token }),
      });
      const resultado = await resposta.json();
      if (!resposta.ok || !resultado.ok) {
        setError("root", { message: resultado.erro ?? "Não foi possível registrar o aceite." });
        return;
      }
      setAceita(true);
    } catch {
      setError("root", { message: "Não foi possível registrar o aceite. Tente novamente." });
    }
  }
  if (aceita) return <p className="rounded-md bg-emerald-50 p-4 font-semibold" role="status">Aceite registrado. A equipe dará continuidade ao contrato.</p>;
  return (
    <form className="grid gap-4" onSubmit={handleSubmit(salvar)}>
      <h2 className="text-lg font-semibold">Aceitar proposta</h2>
      <label className="grid gap-1">Nome do responsável<input autoComplete="name" required maxLength={150} className={campo} {...register("cliente_nome")} /></label>
      <label className="grid gap-1">E-mail<input type="email" autoComplete="email" required className={campo} {...register("cliente_email")} /></label>
      <label className="grid gap-1">CPF ou CNPJ<input inputMode="numeric" required maxLength={22} className={campo} {...register("cliente_documento")} /></label>
      <label className="grid gap-1">Nome da fazenda ou empresa<input autoComplete="organization" required maxLength={150} className={campo} {...register("fazenda_nome")} /></label>
      <label className="flex items-start gap-2"><input type="checkbox" required className="mt-1" {...register("aceite")} />Estou de acordo com os valores e itens desta proposta.</label>
      {formState.errors.root?.message && <p className="text-red-700" role="alert">{formState.errors.root.message}</p>}
      <button disabled={formState.isSubmitting} className="rounded-md bg-[#234d43] px-4 py-3 font-semibold text-white">{formState.isSubmitting ? "Registrando…" : "Aceitar proposta"}</button>
    </form>
  );
}
