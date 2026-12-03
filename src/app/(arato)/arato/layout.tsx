import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { exigirAcessoArato } from "@/lib/arato/empresa";

export const metadata: Metadata = {
  title: { default: "Gestão Arato", template: "%s | Gestão Arato" },
  robots: { index: false, follow: false },
};

export default async function AratoLayout({ children }: { children: React.ReactNode }) {
  await exigirAcessoArato();

  return (
    <div className="min-h-dvh bg-[#f4f7f3] text-[#17342e]">
      <header className="border-b border-[#dbe5de] bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-3 px-5 py-4 sm:px-8">
          <Link href="/arato" aria-label="Gestão Arato — visão geral" className="inline-flex shrink-0 items-center gap-3">
            <Image src="/arato/marca.webp" alt="" width={76} height={37} className="h-auto" />
            <span className="border-l border-[#dbe5de] pl-3 text-sm font-semibold">Gestão Arato</span>
          </Link>
          <nav aria-label="Gestão Arato" className="order-last flex w-full items-center gap-6 text-sm font-medium sm:order-none sm:w-auto">
            <Link href="/arato" className="hover:underline">Visão geral</Link>
            <Link href="/arato/crm" className="hover:underline">CRM</Link>
          </nav>
          <Link href="/dashboard" className="ml-auto rounded-md border border-[#cedbd1] px-3 py-2 text-sm font-medium hover:bg-[#edf3ee]">
            Voltar ao MentoraSys
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
        {children}
      </main>
    </div>
  );
}
