import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { identificarAcesso, linkApresentacaoArato } from "@/lib/arato/acesso-video";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function RedirecionarApresentacao({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!identificarAcesso(token)) notFound();

  redirect(linkApresentacaoArato(token));
}
