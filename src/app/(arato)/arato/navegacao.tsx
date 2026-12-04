"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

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
  const menu = useRef<HTMLElement>(null);

  useEffect(() => {
    const nav = menu.current;
    const atual = nav?.querySelector('[aria-current="page"]');
    if (!nav || !atual || nav.scrollWidth <= nav.clientWidth) return;
    const limites = nav.getBoundingClientRect();
    const link = atual.getBoundingClientRect();
    if (link.left < limites.left) nav.scrollLeft += link.left - limites.left;
    if (link.right > limites.right) nav.scrollLeft += link.right - limites.right;
  }, [pathname]);

  return (
    <nav ref={menu} aria-label="Gestão Arato" className="order-last flex w-full items-center gap-x-4 overflow-x-auto p-0.5 text-sm font-medium xl:order-none xl:w-auto xl:gap-x-5">
      {destinos.map(item => (
        <Link key={item.href} href={item.href} aria-current={pathname === item.href ? "page" : undefined}
          className="whitespace-nowrap rounded-md py-1.5 text-[#435b52] hover:text-[#17342e] hover:underline aria-[current=page]:font-semibold aria-[current=page]:text-[#17342e] aria-[current=page]:underline aria-[current=page]:underline-offset-4">
          {item.nome}
        </Link>
      ))}
    </nav>
  );
}
