// TRACEFORGE API: IMPORT A PUBLIC SRS URL
// Server-side fetch is authenticated and SSRF-guarded; private targets are blocked.
import { clientIp, getUserFromRequest, rateLimit, sameOrigin } from "@/lib/auth";
import { fetchPublicDocument } from "@/lib/evidence";

export const runtime = "nodejs";
export const maxDuration = 30;

function stripHtml(html: string) {
  const title = /<title[^>]*>([\s\S]{1,300}?)<\/title>/i.exec(html)?.[1]?.replace(/\s+/g, " ").trim() ?? "";
  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<\/(p|div|li|tr|h[1-6]|section|article|br)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, "\"")
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim();
  return { title, text };
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const user = await getUserFromRequest(request);
  if (!user) return Response.json({ error: "Sign in to import a specification from a URL." }, { status: 401 });
  if (!rateLimit(`import:${clientIp(request)}`, 10, 60 * 60 * 1000)) return Response.json({ error: "Import limit reached (10 per hour)." }, { status: 429 });
  let body: { url?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Expected a JSON request body." }, { status: 400 });
  }
  const url = typeof body.url === "string" ? body.url.trim() : "";
  if (!url) return Response.json({ error: "Paste a public specification URL." }, { status: 400 });
  try {
    const fetched = await fetchPublicDocument(url);
    const isHtml = /text\/html|application\/xhtml/i.test(fetched.contentType);
    const parsed = isHtml ? stripHtml(fetched.text) : { title: "", text: fetched.text.replace(/\r/g, "").trim() };
    const text = parsed.text.slice(0, 300_000);
    if (text.length < 60) return Response.json({ error: "The page did not contain enough requirement text to analyze." }, { status: 422 });
    return Response.json({
      title: parsed.title || new URL(fetched.finalUrl).pathname.split("/").filter(Boolean).pop() || "Imported specification",
      text,
      sourceUrl: fetched.finalUrl,
      contentType: fetched.contentType,
      truncated: parsed.text.length > text.length,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "The document could not be imported.";
    return Response.json({ error: message }, { status: 400 });
  }
}
