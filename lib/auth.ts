// TRACEFORGE AUTH: PASSWORD HASHING, STORED SESSIONS, COOKIE HELPERS
// Passwords use scrypt with a per-user salt. Session tokens are random and only
// their SHA-256 hash is stored. The browser receives an HttpOnly cookie.
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { ensureSchema, getSql, toIso } from "@/db";

export const SESSION_COOKIE = "tf_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;
const scryptOptions = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  company: string | null;
  plan: string;
  createdAt: string;
  lastLoginAt: string | null;
};

type UserRow = {
  id: string;
  name: string;
  email: string;
  company: string | null;
  plan: string;
  created_at: unknown;
  last_login_at: unknown;
};

export function normalizeEmail(value: unknown) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

async function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, scryptOptions, (error, key) => error ? reject(error) : resolve(key as Buffer));
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = await derive(password, salt);
  return { salt, hash: hash.toString("hex") };
}

export async function verifyPassword(password: string, salt: string, expectedHex: string) {
  try {
    const derived = await derive(password, salt);
    const expected = Buffer.from(expectedHex, "hex");
    return derived.length === expected.length && timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function serialize(row: UserRow): AuthUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    company: row.company,
    plan: row.plan,
    createdAt: toIso(row.created_at),
    lastLoginAt: row.last_login_at ? toIso(row.last_login_at) : null,
  };
}

export function readCookie(request: Request, name: string) {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    if (part.slice(0, index).trim() === name) {
      return decodeURIComponent(part.slice(index + 1).trim());
    }
  }
  return "";
}

export function sessionCookie(token: string) {
  const secure = process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL);
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_SECONDS}${secure ? "; Secure" : ""}`;
}

export function clearedSessionCookie() {
  const secure = process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL);
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? "; Secure" : ""}`;
}

export function clientIp(request: Request) {
  return (request.headers.get("x-forwarded-for") ?? request.headers.get("x-real-ip") ?? "unknown").split(",")[0].trim();
}

export async function createSession(userId: string, request: Request) {
  await ensureSchema();
  const sql = getSql();
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000);
  await sql`
    INSERT INTO sessions (user_id, token_hash, user_agent, ip, expires_at)
    VALUES (${userId}, ${hashToken(token)}, ${request.headers.get("user-agent")?.slice(0, 400) ?? null}, ${clientIp(request)}, ${expiresAt.toISOString()})
  `;
  await sql`DELETE FROM sessions WHERE expires_at < now()`;
  return { token, expiresAt };
}

export async function getUserFromRequest(request: Request): Promise<AuthUser | null> {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) return null;
  try {
    await ensureSchema();
    const sql = getSql();
    const rows = await sql`
      SELECT u.id, u.name, u.email, u.company, u.plan, u.created_at, u.last_login_at
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ${hashToken(token)} AND s.expires_at > now()
      LIMIT 1
    ` as UserRow[];
    return rows[0] ? serialize(rows[0]) : null;
  } catch (error) {
    console.error("[traceforge] session lookup failed", error);
    return null;
  }
}

export async function deleteSession(request: Request) {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) return;
  try {
    await ensureSchema();
    await getSql()`DELETE FROM sessions WHERE token_hash = ${hashToken(token)}`;
  } catch (error) {
    console.error("[traceforge] session delete failed", error);
  }
}

export async function findUserByEmail(email: string) {
  await ensureSchema();
  const rows = await getSql()`
    SELECT id, name, email, company, plan, password_hash, password_salt, created_at, last_login_at
    FROM users WHERE email = ${email} LIMIT 1
  ` as Array<UserRow & { password_hash: string; password_salt: string }>;
  return rows[0] ?? null;
}

export async function findUserById(id: string) {
  await ensureSchema();
  const rows = await getSql()`
    SELECT id, name, email, company, plan, created_at, last_login_at FROM users WHERE id = ${id} LIMIT 1
  ` as UserRow[];
  return rows[0] ? serialize(rows[0]) : null;
}

export function userJson(user: AuthUser) {
  return { user };
}

export function authFailure(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}

export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host = request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

const buckets = new Map<string, { count: number; reset: number }>();

export function rateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.reset < now) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    return true;
  }
  if (bucket.count >= limit) return false;
  bucket.count += 1;
  return true;
}

export function validateSignup(input: { name?: unknown; email?: unknown; password?: unknown; company?: unknown }) {
  const name = typeof input.name === "string" ? input.name.trim() : "";
  const email = normalizeEmail(input.email);
  const password = typeof input.password === "string" ? input.password : "";
  const company = typeof input.company === "string" ? input.company.trim().slice(0, 120) : "";
  if (name.length < 2 || name.length > 80) return { error: "Enter your full name (2–80 characters)." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254) return { error: "Enter a valid email address." };
  if (password.length < 8) return { error: "Use a password with at least 8 characters." };
  if (password.length > 128) return { error: "Password must be 128 characters or fewer." };
  return { value: { name, email, password, company } };
}

export async function insertUser(input: { name: string; email: string; password: string; company: string }) {
  await ensureSchema();
  const { salt, hash } = await hashPassword(input.password);
  const rows = await getSql()`
    INSERT INTO users (name, email, company, password_hash, password_salt)
    VALUES (${input.name}, ${input.email}, ${input.company || null}, ${hash}, ${salt})
    RETURNING id, name, email, company, plan, created_at, last_login_at
  ` as UserRow[];
  return serialize(rows[0]);
}

export async function touchLogin(userId: string) {
  await getSql()`UPDATE users SET last_login_at = now() WHERE id = ${userId}`;
}

export async function ensureDemoUser() {
  await ensureSchema();
  const sql = getSql();
  const email = "demo@traceforge.app";
  const existing = await findUserByEmail(email);
  const { salt, hash } = await hashPassword("TraceForge!2026");
  if (existing) {
    await sql`
      UPDATE users SET password_hash = ${hash}, password_salt = ${salt}, last_login_at = now()
      WHERE id = ${existing.id}
    `;
    return (await findUserById(existing.id))!;
  }
  const rows = await sql`
    INSERT INTO users (name, email, company, password_hash, password_salt, plan)
    VALUES ('Maya Chen', ${email}, 'Northstar Medical Systems', ${hash}, ${salt}, 'founding')
    RETURNING id, name, email, company, plan, created_at, last_login_at
  ` as UserRow[];
  return serialize(rows[0]);
}
