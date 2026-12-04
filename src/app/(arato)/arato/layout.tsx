import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import NavegacaoArato from "./navegacao";
import styles from "./navegacao.module.css";

export const metadata: Metadata = {
  title: { default: "Gestão Arato", template: "%s | Gestão Arato" },
  robots: { index: false, follow: false },
};

export default async function AratoLayout({ children }: { children: React.ReactNode }) {
  const empresa = await exigirAcessoArato();

  return (
    <div className={styles.ambiente}>
      <a href="#gestao-arato-conteudo" className={styles.atalho}>Ir para o conteúdo</a>
      <header className={styles.contexto}>
        <div className="min-w-0">
          <p className="text-sm font-semibold">Gestão Arato</p>
          <p className="truncate text-xs text-[#435b52]" title={empresa.nome}>{empresa.nome}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2 sm:gap-4">
          <Link href="/dashboard" aria-label="Voltar ao MentoraSys" className="whitespace-nowrap rounded-lg border border-[#c5d9d4] bg-white px-2.5 py-2 text-xs font-medium hover:bg-[#edf5f1] sm:px-3 sm:text-sm">
            <span className="hidden sm:inline">Voltar ao </span>MentoraSys
          </Link>
          <Link href="/arato" aria-label="Gestão Arato — visão geral">
            <Image src="/arato/marca.webp" alt="" width={76} height={37} className="h-auto" />
          </Link>
        </div>
      </header>
      <main id="gestao-arato-conteudo" tabIndex={-1} className={styles.superficie}>
        {children}
      </main>
      <NavegacaoArato />
    </div>
  );
}
