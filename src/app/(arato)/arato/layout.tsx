import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { exigirAcessoArato } from "@/lib/arato/empresa";
import NavegacaoArato from "./navegacao";

export const metadata: Metadata = {
  title: { default: "Gestão Arato", template: "%s | Gestão Arato" },
  robots: { index: false, follow: false },
};

export default async function AratoLayout({ children }: { children: React.ReactNode }) {
  await exigirAcessoArato();

  return (
    <div className="min-h-dvh bg-[#f4f7f3] text-[#17342e]">
      <header className="border-b border-[#dbe5de] bg-white">
        <div className="flex w-full flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:gap-x-6 sm:px-7 xl:flex-nowrap 2xl:px-10">
          <Link href="/arato" aria-label="Gestão Arato — visão geral" className="inline-flex shrink-0 items-center gap-2 sm:gap-3">
            <Image src="/arato/marca.webp" alt="" width={76} height={37} className="h-auto" />
            <span className="border-l border-[#dbe5de] pl-3 text-sm font-semibold">Gestão Arato</span>
          </Link>
          <NavegacaoArato />
          <Link href="/dashboard" aria-label="Voltar ao MentoraSys" className="ml-auto shrink-0 whitespace-nowrap rounded-md border border-[#cedbd1] px-3 py-2 text-sm font-medium hover:bg-[#edf3ee]">
            <span className="hidden sm:inline">Voltar ao </span>MentoraSys
          </Link>
        </div>
      </header>
      <main className="w-full px-4 py-6 sm:px-7 lg:py-8 2xl:px-10">
        {children}
      </main>
    </div>
  );
}
