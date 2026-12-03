"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const destinos = [
  { href: "/arato", nome: "Visão geral" },
  { href: "/arato/crm", nome: "CRM" },
  { href: "/arato/propostas", nome: "Propostas" },
  { href: "/arato/contratos", nome: "Contratos" },
  { href: "/arato/pacotes", nome: "Pacotes" },
  { href: "/arato/clientes", nome: "Clientes" },
  { href: "/arato/implantacao", nome: "Implantação" },
  { href: "/arato/financeiro", nome: "Financeiro" },
  { href: "/arato/faturamento", nome: "Faturamento" },
];

export default function NavegacaoArato() {
  const pathname = usePathname();

  return (
    <nav aria-label="Gestão Arato" className="order-last flex w-full flex-wrap items-center gap-x-5 gap-y-2 text-sm font-medium">
      {destinos.map(item => (
        <Link key={item.href} href={item.href} aria-current={pathname === item.href ? "page" : undefined}
          className="rounded-md py-1.5 text-[#435b52] hover:text-[#17342e] hover:underline aria-[current=page]:font-semibold aria-[current=page]:text-[#17342e] aria-[current=page]:underline aria-[current=page]:underline-offset-4">
          {item.nome}
        </Link>
      ))}
    </nav>
  );
}
