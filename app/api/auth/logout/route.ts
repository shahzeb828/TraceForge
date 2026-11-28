import { clearedSessionCookie, deleteSession, sameOrigin, authFailure } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return authFailure("Cross-origin request rejected.", 403);
  await deleteSession(request);
  return Response.json({ ok: true }, { headers: { "set-cookie": clearedSessionCookie() } });
}
