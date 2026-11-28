import { authFailure, clientIp, createSession, findUserByEmail, normalizeEmail, rateLimit, sameOrigin, sessionCookie, touchLogin, verifyPassword } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return authFailure("Cross-origin request rejected.", 403);
  let body: { email?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    return authFailure("Expected a JSON request body.");
  }
  const email = normalizeEmail(body.email);
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !password) return authFailure("Email and password are required.");
  if (!rateLimit(`login:${clientIp(request)}:${email}`, 12, 10 * 60 * 1000)) return authFailure("Too many login attempts. Wait 10 minutes and try again.", 429);
  try {
    const row = await findUserByEmail(email);
    if (!row || !(await verifyPassword(password, row.password_salt, row.password_hash))) {
      return authFailure("Email or password is incorrect.", 401);
    }
    await touchLogin(row.id);
    const session = await createSession(row.id, request);
    return Response.json({
      user: {
        id: row.id, name: row.name, email: row.email, company: row.company, plan: row.plan,
        createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
        lastLoginAt: row.last_login_at instanceof Date ? row.last_login_at.toISOString() : new Date().toISOString(),
      },
    }, { headers: { "set-cookie": sessionCookie(session.token) } });
  } catch (error) {
    console.error("[traceforge] login failed", error);
    return authFailure("Sign-in is temporarily unavailable. Check the database connection.", 503);
  }
}
