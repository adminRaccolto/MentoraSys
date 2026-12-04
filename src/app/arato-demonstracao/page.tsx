import type { Metadata } from "next";
import { videosPublicosArato } from "@/lib/arato/videos-publicos";

export const metadata: Metadata = {
  title: "Demonstração do Arato",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function VideosDemonstracao() {
  const videos = await videosPublicosArato();
  return (
    <main className="min-h-dvh bg-[#edf4fb] px-4 py-10 text-[#0b2d50]">
      <div className="mx-auto max-w-3xl">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Demonstração do Arato</h1>
        {videos.length ? (
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {videos.map(video => (
              <li id={video.id} key={video.id} className="rounded-xl border border-[#dce6ef] bg-white p-4">
                <h2 className="font-semibold">{video.nome}</h2>
                <a href={video.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-sm font-medium text-[#194b76] underline">
                  Assistir · {video.nome}
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-[#496278]">Os vídeos de demonstração estão sendo preparados.</p>
        )}
      </div>
    </main>
  );
}
