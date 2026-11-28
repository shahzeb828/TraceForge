// TRACEFORGE API: ONE PROJECT WITH ITS ANALYSIS AND EVIDENCE HISTORY
import { ensureSchema, getSql } from "@/db";
import { getUserFromRequest } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await getUserFromRequest(request);
  if (!user) return Response.json({ error: "Sign in to open this project." }, { status: 401 });
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: "A valid project id is required." }, { status: 400 });
  try {
    await ensureSchema();
    const sql = getSql();
    const rows = await sql`
      SELECT id, name, source_label, status, requirement_count, test_count, coverage, issue_count,
             modules, srs_text, analysis, standard_id, library_slug, created_at, updated_at
      FROM projects WHERE id = ${id} AND user_id = ${user.id} LIMIT 1
    ` as Array<Record<string, unknown>>;
    if (!rows[0]) return Response.json({ error: "Project not found." }, { status: 404 });
    const row = rows[0];
    return Response.json({
      project: {
        id: row.id,
        name: row.name,
        sourceLabel: row.source_label,
        status: row.status,
        requirementCount: row.requirement_count,
        testCount: row.test_count,
        coverage: row.coverage,
        issueCount: row.issue_count,
        modules: row.modules,
        srsText: row.srs_text,
        analysis: row.analysis,
        standardId: row.standard_id,
        librarySlug: row.library_slug,
        createdAt: new Date(row.created_at as string).getTime(),
        updatedAt: new Date(row.updated_at as string).getTime(),
      },
    }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    console.error("[traceforge] project load failed", error);
    return Response.json({ error: "Project storage is not ready." }, { status: 503 });
  }
}
