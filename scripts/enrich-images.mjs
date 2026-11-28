// Finds a promotional image for each event from the page the agent already verified
// (official website first, then the registration page) by reading its Open Graph /
// Twitter card metadata. No AI involved: results are validated and written to
// data/enrichment/images.json, keyed by event_id, without touching the run file.
//
// Usage: npm run data:images [-- <run.json>]
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const runsDir = join(root, "data", "runs");
const outDir = join(root, "data", "enrichment");
const outFile = join(outDir, "images.json");

const USER_AGENT = "Mozilla/5.0 (compatible; RadarTechATPG/1.0; +https://atpg.net.br)";
const PAGE_TIMEOUT_MS = 12_000;
const IMAGE_TIMEOUT_MS = 12_000;
const MAX_HTML_BYTES = 600_000;
const MAX_IMAGE_BYTES = 8_000_000;
const MIN_IMAGE_BYTES = 4_000;
const MIN_WIDTH = 300;
const CONCURRENCY = 8;

// Social networks block bots and only expose generic profile images.
const SKIP_HOSTS = /(^|\.)(instagram\.com|facebook\.com|linkedin\.com|x\.com|twitter\.com|youtube\.com|tiktok\.com|wa\.me)$/i;
const GENERIC_IMAGE = /(favicon|apple-touch-icon|\/icons?\/|placeholder|default[-_]?(og|share|image)|blank\.(png|jpe?g|gif))/i;

function latestRunFile() {
  const files = readdirSync(runsDir).filter((file) => file.endsWith(".json"));
  let best = null;
  for (const file of files) {
    const meta = JSON.parse(readFileSync(join(runsDir, file), "utf8")).run_metadata ?? {};
    const key = `${meta.execution_date ?? ""}|${meta.execution_datetime ?? `${meta.execution_date}T00:00:00`}|${file}`;
    if (!best || key > best.key) best = { file, key };
  }
  if (!best) throw new Error("Nenhuma execução em data/runs");
  return join(runsDir, best.file);
}

async function fetchWithTimeout(url, ms, accept) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, {
      redirect: "follow",
      signal: controller.signal,
      headers: { "User-Agent": USER_AGENT, Accept: accept, "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.6" },
    });
  } finally {
    clearTimeout(timer);
  }
}

async function readLimited(response, limit) {
  const reader = response.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks = [];
  let size = 0;
  while (size < limit) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.length;
  }
  reader.cancel().catch(() => {});
  const buffer = new Uint8Array(Math.min(size, limit));
  let offset = 0;
  for (const chunk of chunks) {
    const slice = chunk.subarray(0, Math.max(0, buffer.length - offset));
    buffer.set(slice, offset);
    offset += slice.length;
    if (offset >= buffer.length) break;
  }
  return buffer;
}

function decodeEntities(text) {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

function metaTags(html) {
  const tags = {};
  for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = match[0];
    const key = (tag.match(/\b(?:property|name|itemprop)\s*=\s*["']([^"']+)["']/i) ?? [])[1]?.toLowerCase();
    const content = (tag.match(/\bcontent\s*=\s*["']([^"']*)["']/i) ?? [])[1];
    if (key && content && !(key in tags)) tags[key] = decodeEntities(content.trim());
  }
  return tags;
}

// Reads pixel dimensions from PNG, GIF, JPEG and WebP headers.
function imageSize(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length > 24 && bytes[0] === 0x89 && bytes[1] === 0x50) {
    return { format: "png", width: view.getUint32(16), height: view.getUint32(20) };
  }
  if (bytes.length > 10 && bytes[0] === 0x47 && bytes[1] === 0x49) {
    return { format: "gif", width: view.getUint16(6, true), height: view.getUint16(8, true) };
  }
  if (bytes.length > 30 && bytes[0] === 0x52 && bytes[8] === 0x57 && bytes[9] === 0x45) {
    const chunk = String.fromCharCode(...bytes.subarray(12, 16));
    if (chunk === "VP8X") return { format: "webp", width: 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16)), height: 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16)) };
    if (chunk === "VP8 ") return { format: "webp", width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff };
    if (chunk === "VP8L") {
      const b = bytes.subarray(21, 25);
      return { format: "webp", width: 1 + (((b[1] & 0x3f) << 8) | b[0]), height: 1 + (((b[3] & 0xf) << 10) | (b[2] << 2) | ((b[1] & 0xc0) >> 6)) };
    }
  }
  if (bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      const marker = bytes[offset + 1];
      const length = view.getUint16(offset + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { format: "jpeg", height: view.getUint16(offset + 5), width: view.getUint16(offset + 7) };
      }
      offset += 2 + length;
    }
  }
  return null;
}

async function findImage(pageUrl) {
  let host;
  try {
    host = new URL(pageUrl).hostname;
  } catch {
    return { reason: "invalid_url" };
  }
  if (SKIP_HOSTS.test(host)) return { reason: "social_network" };

  let response;
  try {
    response = await fetchWithTimeout(pageUrl, PAGE_TIMEOUT_MS, "text/html,application/xhtml+xml");
  } catch {
    return { reason: "page_unreachable" };
  }
  if (!response.ok) return { reason: `page_http_${response.status}` };
  if (!/html/i.test(response.headers.get("content-type") ?? "")) return { reason: "not_html" };
  const html = new TextDecoder("utf-8").decode(await readLimited(response, MAX_HTML_BYTES));
  const tags = metaTags(html);
  const raw = tags["og:image:secure_url"] ?? tags["og:image"] ?? tags["og:image:url"] ?? tags["twitter:image"] ?? tags["twitter:image:src"];
  if (!raw) return { reason: "no_og_image" };

  let imageUrl;
  try {
    imageUrl = new URL(raw, response.url).toString();
  } catch {
    return { reason: "bad_image_url" };
  }
  if (!imageUrl.startsWith("https://")) return { reason: "not_https" };
  if (GENERIC_IMAGE.test(imageUrl)) return { reason: "generic_image" };

  let image;
  try {
    image = await fetchWithTimeout(imageUrl, IMAGE_TIMEOUT_MS, "image/avif,image/webp,image/png,image/jpeg,image/*");
  } catch {
    return { reason: "image_unreachable" };
  }
  if (!image.ok) return { reason: `image_http_${image.status}` };
  const type = image.headers.get("content-type") ?? "";
  if (!/^image\/(jpeg|jpg|png|webp|gif|avif)/i.test(type)) return { reason: "not_image" };
  const bytes = await readLimited(image, MAX_IMAGE_BYTES);
  if (bytes.length < MIN_IMAGE_BYTES) return { reason: "image_too_small_bytes" };
  const size = imageSize(bytes) ?? {
    format: type.split("/")[1]?.split(";")[0] ?? null,
    width: Number(tags["og:image:width"]) || null,
    height: Number(tags["og:image:height"]) || null,
  };
  if (size.width && size.width < MIN_WIDTH) return { reason: "image_too_narrow" };
  if (size.width && size.height) {
    const ratio = size.width / size.height;
    if (ratio < 0.5 || ratio > 4) return { reason: "odd_aspect_ratio" };
  }

  return {
    image: {
      url: imageUrl,
      source_page: response.url,
      width: size.width ?? null,
      height: size.height ?? null,
      format: size.format ?? null,
      alt: tags["og:image:alt"] ?? tags["twitter:image:alt"] ?? null,
      page_title: tags["og:title"] ?? null,
    },
  };
}

async function pool(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await worker(items[index], index);
      }
    }),
  );
  return results;
}

const runPath = process.argv[2] ? resolve(process.argv[2]) : latestRunFile();
const run = JSON.parse(readFileSync(runPath, "utf8"));
const candidates = run.events.filter((event) => !event.primary_image_url && (event.official_website || event.registration_url));
console.log(`Buscando imagens para ${candidates.length} eventos de ${runPath.split(/[\\/]/).pop()}…`);

let done = 0;
const found = await pool(candidates, CONCURRENCY, async (event) => {
  const pages = [...new Set([event.official_website, event.registration_url].filter(Boolean))];
  const reasons = [];
  for (const page of pages) {
    const result = await findImage(page);
    if (result.image) {
      done += 1;
      return { event, image: result.image, reasons };
    }
    reasons.push(result.reason);
  }
  done += 1;
  if (done % 25 === 0) console.log(`  ${done}/${candidates.length}`);
  return { event, image: null, reasons };
});

// An image reused by several events is almost always a site-wide banner, not an event image.
const usage = new Map();
for (const item of found) if (item.image) usage.set(item.image.url, (usage.get(item.image.url) ?? 0) + 1);

const images = {};
const rejected = {};
for (const item of found) {
  if (!item.image) {
    for (const reason of item.reasons) rejected[reason] = (rejected[reason] ?? 0) + 1;
    continue;
  }
  if (usage.get(item.image.url) > 1) {
    rejected.shared_across_events = (rejected.shared_across_events ?? 0) + 1;
    continue;
  }
  images[item.event.event_id] = {
    url: item.image.url,
    source_page: item.image.source_page,
    width: item.image.width,
    height: item.image.height,
    format: item.image.format,
    alt: item.image.alt,
  };
}

mkdirSync(outDir, { recursive: true });
writeFileSync(
  outFile,
  `${JSON.stringify(
    {
      generated_at: new Date().toISOString(),
      run_file: runPath.split(/[\\/]/).pop(),
      method: "Open Graph/Twitter card image from the event's official website or registration page",
      stats: { candidates: candidates.length, images: Object.keys(images).length, rejected },
      images,
    },
    null,
    1,
  )}\n`,
);
console.log(`Imagens encontradas: ${Object.keys(images).length}/${candidates.length}`);
console.log("Descartes:", JSON.stringify(rejected));
