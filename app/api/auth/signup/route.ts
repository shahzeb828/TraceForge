import { authFailure, clientIp, createSession, insertUser, rateLimit, sameOrigin, sessionCookie, validateSignup } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return authFailure("Cross-origin request rejected.", 403);
  if (!rateLimit(`signup:${clientIp(request)}`, 20, 60 * 60 * 1000)) return authFailure("Too many signup attempts. Try again later.", 429);
  let body: { name?: unknown; email?: unknown; password?: unknown; company?: unknown };
  try {
    body = await request.json();
  } catch {
    return authFailure("Expected a JSON request body.");
  }
  const validated = validateSignup(body);
  if ("error" in validated) return authFailure(validated.error!);
  try {
    const user = await insertUser(validated.value);
    const session = await createSession(user.id, request);
    return Response.json({ user }, { status: 201, headers: { "set-cookie": sessionCookie(session.token) } });
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "23505" || /unique/i.test(error instanceof Error ? error.message : "")) {
      return authFailure("An account with this email already exists. Sign in instead.", 409);
    }
    console.error("[traceforge] signup failed", error);
    return authFailure("Account creation failed. The database may not be configured yet.", 503);
  }
}
