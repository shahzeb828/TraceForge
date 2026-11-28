import { analyzeSrs } from "@/lib/srs-engine";
import { getSrsLibraryItem } from "@/lib/srs-library";
import { authFailure, clientIp, createSession, ensureDemoUser, rateLimit, sameOrigin, sessionCookie } from "@/lib/auth";
import { ensureSchema, getSql } from "@/db";

export const runtime = "nodejs";

const seedSlugs = ["openmrs", "stripe"];

export async function POST(request: Request) {
  if (!sameOrigin(request)) return authFailure("Cross-origin request rejected.", 403);
  if (!rateLimit(`demo:${clientIp(request)}`, 30, 60 * 60 * 1000)) return authFailure("Too many demo sessions. Try again later.", 429);
  try {
    const user = await ensureDemoUser();
    await ensureSchema();
    const sql = getSql();
    const countRows = await sql`SELECT count(*)::int AS count FROM projects WHERE user_id = ${user.id}` as Array<{ count: number }>;
    if (!countRows[0]?.count) {
      for (const slug of seedSlugs) {
        const item = getSrsLibraryItem(slug);
        if (!item) continue;
        const analysis = analyzeSrs(item.text, { document: `${item.organization} · ${item.product}` });
        await sql`
          INSERT INTO projects (user_id, name, source_label, status, requirement_count, test_count, coverage, issue_count, modules, srs_text, analysis, standard_id, library_slug)
          VALUES (
            ${user.id}, ${item.product}, ${`${item.organization} · public requirements extract`}, 'ANALYZED',
            ${analysis.requirements.length}, ${analysis.tests.length}, ${analysis.coverage}, ${analysis.issues.length},
            ${JSON.stringify(analysis.modules)}::jsonb, ${item.text}, ${JSON.stringify(analysis)}::jsonb, 'iec62304', ${item.id}
          )
        `;
      }
    }
    const session = await createSession(user.id, request);
    return Response.json({ user, seededProjects: countRows[0]?.count ? 0 : seedSlugs.length }, { headers: { "set-cookie": sessionCookie(session.token) } });
  } catch (error) {
    console.error("[traceforge] demo login failed", error);
    return authFailure("Demo sign-in is unavailable. The database connection may not be configured.", 503);
  }
}
