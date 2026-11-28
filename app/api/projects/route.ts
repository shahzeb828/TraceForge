// TRACEFORGE API: AUTHENTICATED PROJECT INDEX
// Every saved analysis belongs to a real Postgres user account.
import { ensureSchema, getSql } from "@/db";
import { getUserFromRequest, sameOrigin } from "@/lib/auth";
import { cleanModules, cleanProjectName, numberInRange } from "@/lib/platform-projects";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ProjectRow = {
  id: string; name: string; source_label: string; status: string;
  requirement_count: number; test_count: number; coverage: number; issue_count: number;
  modules: unknown; standard_id: string; library_slug: string | null;
  created_at: unknown; updated_at: unknown; evidence_count: number;
};

function toProject(row: ProjectRow) {
  return {
    id: row.id,
    name: row.name,
    sourceLabel: row.source_label,
    status: row.status,
    requirementCount: row.requirement_count,
    testCount: row.test_count,
    coverage: row.coverage,
    issueCount: row.issue_count,
    modules: Array.isArray(row.modules) ? row.modules : [],
    standardId: row.standard_id,
    librarySlug: row.library_slug,
    evidenceCount: Number(row.evidence_count ?? 0),
    createdAt: new Date(row.created_at as string).getTime(),
    updatedAt: new Date(row.updated_at as string).getTime(),
  };
}

export async function GET(request: Request) {
  const user = await getUserFromRequest(request);
  if (!user) return Response.json({ error: "Sign in to open your workspace.", projects: [], storage: "signed-out" }, { status: 401 });
  try {
    await ensureSchema();
    const rows = await getSql()`
      SELECT p.id, p.name, p.source_label, p.status, p.requirement_count, p.test_count, p.coverage, p.issue_count,
             p.modules, p.standard_id, p.library_slug, p.created_at, p.updated_at,
             (SELECT count(*)::int FROM evidence_runs e WHERE e.project_id = p.id) AS evidence_count
      FROM projects p
      WHERE p.user_id = ${user.id}
      ORDER BY p.updated_at DESC
      LIMIT 50
    ` as ProjectRow[];
    return Response.json({ projects: rows.map(toProject), storage: "postgres" }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    console.error("[traceforge] project list failed", error);
    return Response.json({ error: "Project storage is not ready.", projects: [] }, { status: 503 });
  }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const user = await getUserFromRequest(request);
  if (!user) return Response.json({ error: "Sign in to save this analysis to Postgres.", storage: "signed-out" }, { status: 401 });
  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return Response.json({ error: "Could not read the request body." }, { status: 400 });
  }
  if (raw.length > 3_000_000) return Response.json({ error: "Analysis payload is too large." }, { status: 413 });
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "Expected a JSON request body." }, { status: 400 });
  }
  try {
    await ensureSchema();
    const sql = getSql();
    const analysis = body.analysis && typeof body.analysis === "object" ? body.analysis : null;
    const srsText = typeof body.srsText === "string" ? body.srsText.slice(0, 400_000) : null;
    const modules = cleanModules(body.modules);
    const rows = await sql`
      INSERT INTO projects (user_id, name, source_label, status, requirement_count, test_count, coverage, issue_count, modules, srs_text, analysis, standard_id, library_slug)
      VALUES (
        ${user.id}, ${cleanProjectName(body.name)}, ${cleanProjectName(body.sourceLabel, "SRS source")}, 'ANALYZED',
        ${numberInRange(body.requirementCount, 0, 100000)}, ${numberInRange(body.testCount, 0, 100000)},
        ${numberInRange(body.coverage, 0, 100)}, ${numberInRange(body.issueCount, 0, 100000)},
        ${JSON.stringify(modules)}::jsonb, ${srsText}, ${analysis ? JSON.stringify(analysis) : null}::jsonb,
        ${typeof body.standardId === "string" ? body.standardId.slice(0, 40) : "iec62304"},
        ${typeof body.librarySlug === "string" ? body.librarySlug.slice(0, 80) : null}
      )
      RETURNING id, name, source_label, status, requirement_count, test_count, coverage, issue_count, modules, standard_id, library_slug, created_at, updated_at
    ` as ProjectRow[];
    const project = toProject({ ...rows[0], evidence_count: 0 });
    return Response.json({ project, storage: "postgres" }, { status: 201 });
  } catch (error) {
    console.error("[traceforge] project create failed", error);
    return Response.json({ error: "Project storage is not ready.", storage: "error" }, { status: 503 });
  }
}
