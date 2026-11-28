// TRACEFORGE API: EXECUTE AND LIST LIVE RELEASE EVIDENCE
import { ensureSchema, getSql } from "@/db";
import { clientIp, getUserFromRequest, rateLimit, sameOrigin } from "@/lib/auth";
import { runEvidence } from "@/lib/evidence";
import type { EvidenceRequirement, EvidenceRunView } from "@/lib/evidence-types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type RunRow = {
  id: string; project_id: string; target_url: string; final_url: string | null; status: string;
  score: number; passed: number; failed: number; skipped: number; evidence_hash: string;
  duration_ms: string | number; summary: unknown; checks: unknown; started_at: unknown; completed_at: unknown;
};

function toRun(row: RunRow): EvidenceRunView {
  return {
    id: row.id,
    projectId: row.project_id,
    targetUrl: row.target_url,
    finalUrl: row.final_url,
    status: row.status as EvidenceRunView["status"],
    score: row.score,
    passed: row.passed,
    failed: row.failed,
    skipped: row.skipped,
    evidenceHash: row.evidence_hash,
    durationMs: Number(row.duration_ms ?? 0),
    startedAt: new Date(row.started_at as string).toISOString(),
    completedAt: new Date(row.completed_at as string).toISOString(),
    checks: Array.isArray(row.checks) ? row.checks as EvidenceRunView["checks"] : [],
    summary: row.summary as EvidenceRunView["summary"],
  };
}

export async function GET(request: Request) {
  const user = await getUserFromRequest(request);
  if (!user) return Response.json({ error: "Sign in to view evidence runs.", runs: [] }, { status: 401 });
  const projectId = new URL(request.url).searchParams.get("projectId") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(projectId)) return Response.json({ error: "A valid project id is required." }, { status: 400 });
  try {
    await ensureSchema();
    const rows = await getSql()`
      SELECT id, project_id, target_url, final_url, status, score, passed, failed, skipped, evidence_hash,
             duration_ms, summary, checks, started_at, completed_at
      FROM evidence_runs
      WHERE project_id = ${projectId} AND user_id = ${user.id}
      ORDER BY completed_at DESC
      LIMIT 20
    ` as RunRow[];
    return Response.json({ runs: rows.map(toRun) }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    console.error("[traceforge] evidence list failed", error);
    return Response.json({ error: "Evidence storage is not ready." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const user = await getUserFromRequest(request);
  if (!user) return Response.json({ error: "Sign in to execute release evidence.", storage: "signed-out" }, { status: 401 });
  if (!rateLimit(`evidence:${clientIp(request)}`, 20, 60 * 60 * 1000)) {
    return Response.json({ error: "Evidence run limit reached (20 per hour). Try again later." }, { status: 429 });
  }
  let body: { projectId?: unknown; targetUrl?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Expected a JSON request body." }, { status: 400 });
  }
  const projectId = typeof body.projectId === "string" ? body.projectId : "";
  const targetUrl = typeof body.targetUrl === "string" ? body.targetUrl.trim() : "";
  if (!/^[0-9a-f-]{36}$/i.test(projectId)) return Response.json({ error: "Save the analysis to your workspace before running evidence." }, { status: 400 });
  if (!targetUrl || targetUrl.length > 2048) return Response.json({ error: "Enter a deployment URL to probe." }, { status: 400 });

  try {
    await ensureSchema();
    const sql = getSql();
    const projectRows = await sql`
      SELECT analysis FROM projects WHERE id = ${projectId} AND user_id = ${user.id} LIMIT 1
    ` as Array<{ analysis: { requirements?: EvidenceRequirement[] } | null }>;
    if (!projectRows[0]) return Response.json({ error: "Project not found." }, { status: 404 });
    const requirements = Array.isArray(projectRows[0].analysis?.requirements) ? projectRows[0].analysis!.requirements! : [];
    if (!requirements.length) return Response.json({ error: "This project has no requirement set to link evidence to." }, { status: 400 });

    const result = await runEvidence({ targetUrl, requirements: requirements.slice(0, 500) });
    const rows = await sql`
      INSERT INTO evidence_runs (project_id, user_id, target_url, final_url, status, score, passed, failed, skipped, evidence_hash, duration_ms, summary, checks, started_at, completed_at)
      VALUES (
        ${projectId}, ${user.id}, ${result.targetUrl}, ${result.finalUrl}, ${result.status}, ${result.score},
        ${result.passed}, ${result.failed}, ${result.skipped}, ${result.evidenceHash}, ${result.durationMs},
        ${JSON.stringify(result.summary)}::jsonb, ${JSON.stringify(result.checks)}::jsonb,
        ${result.startedAt}, ${result.completedAt}
      )
      RETURNING id, project_id, target_url, final_url, status, score, passed, failed, skipped, evidence_hash,
                duration_ms, summary, checks, started_at, completed_at
    ` as RunRow[];
    return Response.json({ run: toRun(rows[0]), storage: "postgres" }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "The evidence run failed.";
    console.error("[traceforge] evidence run failed", error);
    return Response.json({ error: message }, { status: 400 });
  }
}
