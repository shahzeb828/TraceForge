// TRACEFORGE LIVE EVIDENCE: HTTP, HEADER, COOKIE, AND DOM PROBES
// Runs against a public target, links observations back to the SRS requirement
// set, and produces a tamper-evident hash over the measured evidence.
import { createHash } from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import type { EvidenceCheck, EvidenceRequirement, EvidenceRunView, EvidenceSeverity, EvidenceStatus } from "./evidence-types";

const MAX_BODY_BYTES = 1_500_000;
const REQUEST_TIMEOUT_MS = 12_000;

function privateIpv4(ip: string) {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return true;
  const [a, b] = parts;
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

function privateIpv6(ip: string) {
  const normalized = ip.toLowerCase();
  return normalized === "::1" || normalized === "::" || normalized.startsWith("fc") || normalized.startsWith("fd") || normalized.startsWith("fe8") || normalized.startsWith("fe9") || normalized.startsWith("fea") || normalized.startsWith("feb") || normalized.startsWith("::ffff:127.");
}

function isPrivateAddress(address: string) {
  const family = isIP(address);
  if (family === 4) return privateIpv4(address);
  if (family === 6) return privateIpv6(address);
  return true;
}

export async function assertPublicUrl(raw: string) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("Enter a valid http:// or https:// URL.");
  }
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Only http:// and https:// targets are supported.");
  if (url.username || url.password) throw new Error("Credentials in the URL are not accepted.");
  const host = url.hostname.toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host === "metadata.google.internal") {
    throw new Error("Private and local targets are blocked. Use a publicly reachable deployment URL.");
  }
  if (isIP(host)) {
    if (isPrivateAddress(host)) throw new Error("Private and loopback IP targets are blocked.");
    return url;
  }
  let addresses: Array<{ address: string }>;
  try {
    addresses = await lookup(host, { all: true });
  } catch {
    throw new Error(`Could not resolve ${host}. Check the URL and try again.`);
  }
  if (!addresses.length || addresses.some((entry) => isPrivateAddress(entry.address))) {
    throw new Error("The target resolves to a private address and was blocked.");
  }
  return url;
}

async function readLimited(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (total < MAX_BODY_BYTES) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    const remaining = MAX_BODY_BYTES - total;
    const chunk = value.byteLength > remaining ? value.slice(0, remaining) : value;
    chunks.push(chunk);
    total += chunk.byteLength;
  }
  try { await reader.cancel(); } catch { /* body already closed */ }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { merged.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder("utf-8", { fatal: false }).decode(merged);
}

async function fetchWithRedirects(raw: string) {
  let current = await assertPublicUrl(raw);
  const chain: string[] = [current.toString()];
  for (let hop = 0; hop <= 4; hop += 1) {
    const started = Date.now();
    const response = await fetch(current, {
      redirect: "manual",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: {
        "user-agent": "TraceForge-Evidence/1.0 (+https://traceforge-gules.vercel.app)",
        accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5",
      },
    });
    const elapsed = Date.now() - started;
    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location && hop < 4) {
      const next = new URL(location, current);
      current = await assertPublicUrl(next.toString());
      chain.push(current.toString());
      continue;
    }
    return { response, finalUrl: current.toString(), elapsed, chain };
  }
  throw new Error("The target redirected too many times.");
}

function link(text: string, requirements: EvidenceRequirement[], matcher: RegExp, limit = 4) {
  if (requirements.length <= 24) {
    const matched = requirements.filter((requirement) => matcher.test(`${requirement.title} ${requirement.statement} ${requirement.module}`));
    if (matched.length) return matched.slice(0, limit).map((requirement) => requirement.id);
  }
  return requirements.filter((requirement) => matcher.test(`${requirement.title} ${requirement.statement} ${requirement.module}`)).slice(0, limit).map((requirement) => requirement.id);
}

function check(
  input: Omit<EvidenceCheck, "status" | "evidence"> & { pass: boolean; skip?: boolean; error?: boolean; evidence?: string },
): EvidenceCheck {
  const status: EvidenceStatus = input.skip ? "SKIPPED" : input.error ? "ERROR" : input.pass ? "PASS" : "FAIL";
  return {
    id: input.id,
    name: input.name,
    category: input.category,
    method: input.method,
    expected: input.expected,
    observed: input.observed,
    status,
    severity: input.severity,
    requirementIds: input.requirementIds,
    evidence: input.evidence ?? "",
  };
}

export async function fetchPublicDocument(raw: string) {
  const fetched = await fetchWithRedirects(raw);
  const contentType = fetched.response.headers.get("content-type") ?? "";
  if (/application\/pdf/i.test(contentType)) {
    throw new Error("That link is a PDF. Download it and upload it in the workspace so it is parsed in your browser.");
  }
  const text = await readLimited(fetched.response);
  if (!text.trim()) throw new Error("The linked document did not contain readable text.");
  return { text, contentType, finalUrl: fetched.finalUrl, status: fetched.response.status };
}

export type EvidenceRunInput = {
  targetUrl: string;
  requirements: EvidenceRequirement[];
};

export async function runEvidence(input: EvidenceRunInput): Promise<Omit<EvidenceRunView, "id" | "projectId">> {
  const startedAt = new Date();
  const started = Date.now();
  const requirements = input.requirements.slice(0, 500);
  const checks: EvidenceCheck[] = [];
  const securityMatcher = /\b(secur|encrypt|https|tls|authenticat|authoriz|permission|access control|privacy|confidential|cookie|header|session)\b/i;
  const availabilityMatcher = /\b(available|uptime|response|latency|performance|real[- ]time|timeout|reliab|service level|sla)\b/i;
  const accessibilityMatcher = /\b(accessib|usab|screen reader|keyboard|contrast|alt text|form|label|display|render|interface|ui)\b/i;
  const contentMatcher = /\b(content|page|title|language|locali|responsive|mobile|image|text)\b/i;

  let response: Response | null = null;
  let finalUrl = input.targetUrl;
  let html = "";
  let elapsed = 0;
  let fetchError = "";

  try {
    const fetched = await fetchWithRedirects(input.targetUrl);
    response = fetched.response;
    finalUrl = fetched.finalUrl;
    elapsed = fetched.elapsed;
    const contentType = response.headers.get("content-type") ?? "";
    if (/text\/html|application\/xhtml|text\/plain/i.test(contentType)) html = await readLimited(response);
  } catch (error) {
    fetchError = error instanceof Error ? error.message : "The target could not be reached.";
  }

  const headers = response?.headers;
  const reachable = Boolean(response);
  const okStatus = reachable && (response!.status >= 200 && response!.status < 400);
  checks.push(check({
    id: "EVD-AVAIL-01", name: "Deployment is reachable", category: "Availability", method: "HTTP GET with redirect trace",
    expected: "Target responds with HTTP 2xx/3xx", observed: fetchError || (response ? `HTTP ${response.status} after ${elapsed} ms (${finalUrl})` : "No response"),
    severity: "Critical", requirementIds: link(finalUrl, requirements, availabilityMatcher),
    pass: okStatus, error: Boolean(fetchError), evidence: fetchError || `Status ${response?.status}; final URL ${finalUrl}`,
  }));

  checks.push(check({
    id: "EVD-PERF-01", name: "Initial response within release budget", category: "Availability", method: "Timed HTTP GET",
    expected: "First response in under 2,000 ms", observed: fetchError || `${elapsed} ms measured`,
    severity: "Medium", requirementIds: link("latency", requirements, availabilityMatcher),
    pass: reachable && elapsed < 2000, skip: !reachable,
  }));

  checks.push(check({
    id: "EVD-TLS-01", name: "Transport uses HTTPS", category: "Transport", method: "Final URL inspection",
    expected: "Final URL uses https://", observed: finalUrl,
    severity: "Critical", requirementIds: link("https", requirements, securityMatcher),
    pass: finalUrl.startsWith("https://"), skip: !reachable,
  }));

  const headerChecks: Array<[string, string, string, EvidenceSeverity, RegExp]> = [
    ["EVD-HDR-01", "Strict-Transport-Security", "strict-transport-security", "High", securityMatcher],
    ["EVD-HDR-02", "Content-Security-Policy", "content-security-policy", "High", securityMatcher],
    ["EVD-HDR-03", "X-Content-Type-Options", "x-content-type-options", "Medium", securityMatcher],
    ["EVD-HDR-04", "Frame protection", "x-frame-options", "Medium", securityMatcher],
    ["EVD-HDR-05", "Referrer-Policy", "referrer-policy", "Low", securityMatcher],
    ["EVD-HDR-06", "Permissions-Policy", "permissions-policy", "Low", securityMatcher],
  ];
  for (const [id, name, header, severity, matcher] of headerChecks) {
    const value = headers?.get(header) ?? "";
    const frameOk = name === "Frame protection" ? Boolean(value) || /frame-ancestors/i.test(headers?.get("content-security-policy") ?? "") : Boolean(value);
    checks.push(check({
      id, name, category: "Security headers", method: `Response header ${header}`,
      expected: `${name} is present${name === "Strict-Transport-Security" ? " with max-age" : ""}`,
      observed: value ? value.slice(0, 220) : "Header not present",
      severity, requirementIds: link(header, requirements, matcher),
      pass: frameOk && (name !== "Strict-Transport-Security" || /max-age=\d+/i.test(value)),
      skip: !reachable,
    }));
  }

  const cookieHeaders = typeof headers?.getSetCookie === "function" ? headers.getSetCookie() : [];
  if (!cookieHeaders.length) {
    checks.push(check({
      id: "EVD-COOKIE-01", name: "Session cookies are hardened", category: "Privacy", method: "Set-Cookie inspection",
      expected: "Cookies set Secure, HttpOnly, and SameSite", observed: "No Set-Cookie header on the root response",
      severity: "Medium", requirementIds: link("cookie", requirements, securityMatcher), pass: true, skip: true,
    }));
  } else {
    const weak = cookieHeaders.filter((cookie) => !/;\s*secure/i.test(cookie) || !/;\s*httponly/i.test(cookie) || !/;\s*samesite=/i.test(cookie));
    checks.push(check({
      id: "EVD-COOKIE-01", name: "Session cookies are hardened", category: "Privacy", method: "Set-Cookie inspection",
      expected: "Every cookie sets Secure, HttpOnly, and SameSite", observed: `${cookieHeaders.length} cookie(s); ${weak.length} missing a flag`,
      severity: "Medium", requirementIds: link("cookie", requirements, securityMatcher), pass: weak.length === 0,
      evidence: weak.map((cookie) => cookie.split(";")[0]).join(" | ").slice(0, 300),
    }));
  }

  const lang = /<html[^>]*\blang=["']([^"']+)["']/i.exec(html)?.[1] ?? "";
  checks.push(check({
    id: "EVD-A11Y-01", name: "Document language is declared", category: "Accessibility", method: "HTML element inspection",
    expected: "html[lang] is present", observed: lang ? `lang="${lang}"` : "html[lang] not found",
    severity: "Medium", requirementIds: link("language", requirements, accessibilityMatcher),
    pass: Boolean(lang), skip: !html,
  }));

  const title = /<title[^>]*>([\s\S]{1,300}?)<\/title>/i.exec(html)?.[1]?.replace(/\s+/g, " ").trim() ?? "";
  checks.push(check({
    id: "EVD-UI-01", name: "Page title is present", category: "Interface", method: "DOM title inspection",
    expected: "A non-empty document title", observed: title || "No title element",
    severity: "Low", requirementIds: link("title", requirements, contentMatcher),
    pass: Boolean(title), skip: !html,
  }));

  const viewport = /<meta[^>]+name=["']viewport["'][^>]*>/i.test(html);
  checks.push(check({
    id: "EVD-UI-02", name: "Responsive viewport is declared", category: "Interface", method: "Meta tag inspection",
    expected: "meta[name=viewport] is present", observed: viewport ? "Viewport meta tag found" : "Viewport meta tag not found",
    severity: "Low", requirementIds: link("responsive", requirements, contentMatcher),
    pass: viewport, skip: !html,
  }));

  const images = html.match(/<img\b[^>]*>/gi) ?? [];
  const imagesWithAlt = images.filter((tag) => /\balt\s*=/i.test(tag)).length;
  checks.push(check({
    id: "EVD-A11Y-02", name: "Images expose alternative text", category: "Accessibility", method: "Static DOM heuristic",
    expected: "100% of img elements declare alt", observed: images.length ? `${imagesWithAlt}/${images.length} images declare alt` : "No img elements on the entry page",
    severity: "Medium", requirementIds: link("image", requirements, accessibilityMatcher),
    pass: images.length === 0 || imagesWithAlt === images.length, skip: !html,
  }));

  const controls = (html.match(/<(input|select|textarea)\b/gi) ?? []).length;
  const labels = (html.match(/<label\b/gi) ?? []).length + (html.match(/\baria-label(?:ledby)?\s*=/gi) ?? []).length;
  checks.push(check({
    id: "EVD-A11Y-03", name: "Form controls are labelled", category: "Accessibility", method: "Static DOM heuristic",
    expected: "Every control has a label or ARIA name",
    observed: controls ? `${controls} control(s), ${labels} label/ARIA reference(s)` : "No form controls on the entry page",
    severity: "High", requirementIds: link("form", requirements, accessibilityMatcher),
    pass: controls === 0 || labels >= controls, skip: !html,
  }));

  const mixed = (html.match(/(?:src|href)=["']http:\/\//gi) ?? []).length;
  checks.push(check({
    id: "EVD-SEC-07", name: "No mixed-content references", category: "Security headers", method: "Static HTML inspection",
    expected: "No http:// asset or link references", observed: mixed ? `${mixed} insecure reference(s) found` : "No insecure references found",
    severity: "High", requirementIds: link("mixed content", requirements, securityMatcher),
    pass: mixed === 0, skip: !html,
  }));

  let robots = "";
  try {
    const robotsUrl = new URL("/robots.txt", finalUrl).toString();
    const robotsResponse = await fetch(robotsUrl, { signal: AbortSignal.timeout(5000), headers: { "user-agent": "TraceForge-Evidence/1.0" } });
    robots = robotsResponse.ok ? robotsResponse.headers.get("content-type") ?? "present" : `HTTP ${robotsResponse.status}`;
  } catch {
    robots = "unreachable";
  }
  checks.push(check({
    id: "EVD-CONTENT-01", name: "Crawler policy is published", category: "Content", method: "GET /robots.txt",
    expected: "robots.txt is served or intentionally absent", observed: robots,
    severity: "Low", requirementIds: link("robots", requirements, contentMatcher),
    pass: true, skip: true,
  }));

  const passed = checks.filter((item) => item.status === "PASS").length;
  const failed = checks.filter((item) => item.status === "FAIL").length;
  const skipped = checks.filter((item) => item.status === "SKIPPED").length;
  const errors = checks.filter((item) => item.status === "ERROR").length;
  const score = passed + failed === 0 ? 0 : Math.round((passed / (passed + failed)) * 100);
  const completedAt = new Date();
  const linkedRequirements = new Set(checks.flatMap((item) => item.requirementIds)).size;
  const evidenceHash = createHash("sha256").update(JSON.stringify({
    targetUrl: input.targetUrl, finalUrl, checks, startedAt: startedAt.toISOString(), completedAt: completedAt.toISOString(),
  })).digest("hex");
  const status: EvidenceRunView["status"] = fetchError ? "FAILED" : errors ? "PARTIAL" : "COMPLETE";

  return {
    targetUrl: input.targetUrl,
    finalUrl,
    status,
    score,
    passed,
    failed,
    skipped,
    evidenceHash,
    durationMs: Date.now() - started,
    startedAt: startedAt.toISOString(),
    completedAt: completedAt.toISOString(),
    checks,
    summary: {
      target: finalUrl,
      finalUrl,
      linkedRequirements,
      totalRequirements: requirements.length,
      note: "Measured release evidence from the deployed target. HTTP and static-DOM probes only; this is not a penetration test or a full accessibility audit.",
      engine: "traceforge-live-evidence/1.0",
      executedAt: completedAt.toISOString(),
    },
  };
}
