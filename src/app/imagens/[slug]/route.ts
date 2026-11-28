import { getEventBySlug } from "@/lib/data";

const USER_AGENT = "Mozilla/5.0 (compatible; RadarTechATPG/1.0; +https://atpg.net.br)";
const ALLOWED_TYPES = /^image\/(jpeg|jpg|png|webp|gif|avif)/i;

/**
 * Serves an event's promotional image from our own origin so next/image can optimize it
 * as a local image. Only URLs recorded for that event are fetched, so this is not an open proxy.
 */
export async function GET(_request: Request, { params }: RouteContext<"/imagens/[slug]">) {
  const { slug } = await params;
  const url = getEventBySlug(slug)?.media.primary_event_image_url;
  if (!url?.startsWith("https://")) return new Response("Imagem não encontrada", { status: 404 });

  let upstream: Response;
  try {
    upstream = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "image/avif,image/webp,image/png,image/jpeg,image/*" },
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return new Response("Imagem indisponível", { status: 502 });
  }
  const type = upstream.headers.get("content-type") ?? "";
  if (!upstream.ok || !upstream.body || !ALLOWED_TYPES.test(type)) {
    return new Response("Imagem indisponível", { status: 502 });
  }

  return new Response(upstream.body, {
    headers: {
      "Content-Type": type,
      "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
