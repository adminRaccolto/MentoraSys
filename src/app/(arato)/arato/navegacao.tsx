"use client";

import {
  ChevronLeft, CircleDollarSign, ClipboardCheck, FilePenLine, FileSignature,
  House, Package, ReceiptText, Users, Waypoints,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import styles from "./navegacao.module.css";

const destinos = [
  { href: "/arato", nome: "Visão geral", icone: House, cor: "#5287aa" },
  { href: "/arato/crm", nome: "CRM", icone: Waypoints, cor: "#5d8c65" },
  { href: "/arato/propostas", nome: "Propostas", icone: FilePenLine, cor: "#806caa" },
  { href: "/arato/contratos", nome: "Contratos", icone: FileSignature, cor: "#a66d83" },
  { href: "/arato/pacotes", nome: "Pacotes", icone: Package, cor: "#9c754a" },
  { href: "/arato/clientes", nome: "Clientes", icone: Users, cor: "#50839a" },
  { href: "/arato/implantacao", nome: "Implantação", icone: ClipboardCheck, cor: "#657f75" },
  { href: "/arato/financeiro", nome: "Financeiro", icone: CircleDollarSign, cor: "#37877d" },
  { href: "/arato/faturamento", nome: "Faturamento", icone: ReceiptText, cor: "#8d736a" },
] as const;

export default function NavegacaoArato() {
  const pathname = usePathname();
  const [recolhido, setRecolhido] = useState(false);
  const menuId = useId();
  const menu = useRef<HTMLElement>(null);
  const alternador = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const barra = menu.current;
    const atual = barra?.querySelector<HTMLElement>('[aria-current="page"]');
    if (recolhido || !barra || !atual || barra.scrollWidth <= barra.clientWidth) return;

    const limites = barra.getBoundingClientRect();
    const link = atual.getBoundingClientRect();
    if (link.left < limites.left) barra.scrollLeft += link.left - limites.left - 6;
    else if (link.right > limites.right) barra.scrollLeft += link.right - limites.right + 6;
  }, [pathname, recolhido]);

  function navegarComTeclado(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape") {
      setRecolhido(true);
      alternador.current?.focus();
      return;
    }
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;

    const links = Array.from(event.currentTarget.querySelectorAll<HTMLAnchorElement>("a"));
    const atual = links.findIndex(link => link === document.activeElement);
    if (atual === -1) return;

    event.preventDefault();
    const passo = event.key === "ArrowRight" ? 1 : -1;
    const posicao = event.key === "Home" ? 0 : event.key === "End" ? links.length - 1
      : (atual + passo + links.length) % links.length;
    links[posicao].focus();
  }

  return (
    <div className={styles.navegacao}>
      <button type="button" ref={alternador} className={styles.alternador}
        aria-label={recolhido ? "Expandir navegação" : "Recolher navegação"}
        aria-expanded={!recolhido} aria-controls={menuId}
        onClick={() => setRecolhido(valor => !valor)}>
        <ChevronLeft aria-hidden="true" />
      </button>
      <nav id={menuId} ref={menu} aria-label="Módulos da Gestão Arato" hidden={recolhido}
        className={styles.barra} onKeyDown={navegarComTeclado}>
        {destinos.map(({ href, nome, icone: Icone, cor }) => (
          <Link key={href} href={href} prefetch={false}
            aria-current={pathname === href || (href !== "/arato" && pathname.startsWith(href + "/")) ? "page" : undefined}>
            <span className={styles.icone} style={{ backgroundColor: cor }}><Icone aria-hidden="true" size={23} /></span>
            <span>{nome}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
