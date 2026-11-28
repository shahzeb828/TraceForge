// TRACEFORGE DATA ACCESS: NEON POSTGRES (HTTP)
// The app talks to Postgres through Neon's serverless HTTP driver, which works
// in Vercel functions without a socket pool. Schema bootstrap is idempotent.
import { neon } from "@neondatabase/serverless";

export type SqlClient = ReturnType<typeof neon>;

function connectionString() {
  return process.env.DATABASE_URL
    ?? process.env.POSTGRES_URL
    ?? process.env.POSTGRES_PRISMA_URL
    ?? process.env.NEON_DATABASE_URL
    ?? "";
}

let cachedClient: SqlClient | null = null;
let schemaReady: Promise<void> | null = null;

export function getSql(): SqlClient {
  const url = connectionString();
  if (!url) {
    throw new Error("Database is not configured. Set DATABASE_URL or connect the Neon Postgres store in Vercel.");
  }
  cachedClient ??= neon(url);
  return cachedClient;
}

export function hasDatabase() {
  return Boolean(connectionString());
}

const ddl = [
  `CREATE TABLE IF NOT EXISTS users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    email text NOT NULL,
    company text,
    password_hash text NOT NULL,
    password_salt text NOT NULL,
    plan text NOT NULL DEFAULT 'triage',
    created_at timestamptz NOT NULL DEFAULT now(),
    last_login_at timestamptz
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique ON users (email)`,
  `CREATE TABLE IF NOT EXISTS sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash text NOT NULL,
    user_agent text,
    ip text,
    expires_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS sessions_token_hash_unique ON sessions (token_hash)`,
  `CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions (user_id)`,
  `CREATE TABLE IF NOT EXISTS projects (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name text NOT NULL,
    source_label text NOT NULL,
    status text NOT NULL DEFAULT 'ANALYZED',
    requirement_count integer NOT NULL DEFAULT 0,
    test_count integer NOT NULL DEFAULT 0,
    coverage integer NOT NULL DEFAULT 0,
    issue_count integer NOT NULL DEFAULT 0,
    modules jsonb NOT NULL DEFAULT '[]'::jsonb,
    srs_text text,
    analysis jsonb,
    standard_id text NOT NULL DEFAULT 'iec62304',
    library_slug text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS projects_user_id_idx ON projects (user_id)`,
  `CREATE TABLE IF NOT EXISTS evidence_runs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    target_url text NOT NULL,
    final_url text,
    status text NOT NULL,
    score integer NOT NULL DEFAULT 0,
    passed integer NOT NULL DEFAULT 0,
    failed integer NOT NULL DEFAULT 0,
    skipped integer NOT NULL DEFAULT 0,
    evidence_hash text NOT NULL,
    duration_ms bigint NOT NULL DEFAULT 0,
    summary jsonb,
    checks jsonb,
    started_at timestamptz NOT NULL DEFAULT now(),
    completed_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS evidence_runs_project_id_idx ON evidence_runs (project_id)`,
  `CREATE INDEX IF NOT EXISTS evidence_runs_user_id_idx ON evidence_runs (user_id)`,
];

export function ensureSchema() {
  schemaReady ??= (async () => {
    const sql = getSql();
    for (const statement of ddl) {
      await sql.query(statement);
    }
  })().catch((error) => {
    schemaReady = null;
    throw error;
  });
  return schemaReady;
}

export function toIso(value: unknown) {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "number") return new Date(value).toISOString();
  if (typeof value === "string") return value;
  return new Date(0).toISOString();
}
