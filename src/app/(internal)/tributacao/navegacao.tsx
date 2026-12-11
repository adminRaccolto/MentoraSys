"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Scale } from "lucide-react";

const ABAS = [
  { href: "/tributacao", label: "Dados fiscais e certificado" },
  { href: "/tributacao/servicos", label: "Serviços e tributação" },
];

export function CabecalhoTributacao({ descricao }: { descricao: string }) {
  const pathname = usePathname();
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-foreground flex items-center gap-2">
          <Scale className="size-5 text-primary" />
          Contabilidade e Tributação
        </h1>
        <p className="text-sm text-muted-foreground mt-0.5">{descricao}</p>
      </div>
      <nav className="flex gap-1 border-b">
        {ABAS.map((a) => (
          <Link
            key={a.href}
            href={a.href}
            className={`px-3 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
              pathname === a.href ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {a.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

export const classeSelect =
  "h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50";
