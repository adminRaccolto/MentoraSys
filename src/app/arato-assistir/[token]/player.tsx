"use client";

import { useEffect, useRef } from "react";
import { segundosReproduzidos, urlVideoApresentacao } from "@/lib/arato/video-apresentacao";

export function PlayerApresentacao({ token }: { token: string }) {
  const player = useRef<HTMLVideoElement>(null);
  const proximoEnvio = useRef(0);

  useEffect(() => {
    const video = player.current;
    if (!video) return;
    const registrar = () => {
      const segundos = segundosReproduzidos(video.played);
      if (!segundos.length) return;
      proximoEnvio.current = Date.now() + 10_000;
      void fetch("/api/arato/publico/progresso-video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, segundos }),
        keepalive: true,
      }).catch(() => {});
    };
    const duranteReproducao = () => {
      if (Date.now() >= proximoEnvio.current) registrar();
    };
    const ocultar = () => {
      if (document.visibilityState === "hidden") registrar();
    };
    video.addEventListener("timeupdate", duranteReproducao);
    video.addEventListener("pause", registrar);
    video.addEventListener("ended", registrar);
    document.addEventListener("visibilitychange", ocultar);
    return () => {
      video.removeEventListener("timeupdate", duranteReproducao);
      video.removeEventListener("pause", registrar);
      video.removeEventListener("ended", registrar);
      document.removeEventListener("visibilitychange", ocultar);
    };
  }, [token]);

  return <video ref={player} aria-label="Apresentação do Arato" className="w-full rounded-xl bg-black" controls playsInline preload="metadata" src={urlVideoApresentacao} />;
}
