import { videosPublicosArato } from "@/lib/arato/videos-publicos";

export async function GET() {
  return Response.json({ videos: await videosPublicosArato() });
}
