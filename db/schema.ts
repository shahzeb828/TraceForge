// TRACEFORGE DATA MODEL: POSTGRES (NEON) AUTH + PROJECTS + EVIDENCE
// The runtime uses parameterised SQL in db/index.ts; this schema documents the
// durable boundary and can be used by Drizzle tooling later.
import { bigint, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  company: text("company"),
  passwordHash: text("password_hash").notNull(),
  passwordSalt: text("password_salt").notNull(),
  plan: text("plan").notNull().default("triage"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
}, (table) => ({
  emailUnique: uniqueIndex("users_email_unique").on(table.email),
}));

export const sessions = pgTable("sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull(),
  userAgent: text("user_agent"),
  ip: text("ip"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  tokenUnique: uniqueIndex("sessions_token_hash_unique").on(table.tokenHash),
  userIndex: index("sessions_user_id_idx").on(table.userId),
}));

export const projects = pgTable("projects", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  sourceLabel: text("source_label").notNull(),
  status: text("status").notNull().default("ANALYZED"),
  requirementCount: integer("requirement_count").notNull().default(0),
  testCount: integer("test_count").notNull().default(0),
  coverage: integer("coverage").notNull().default(0),
  issueCount: integer("issue_count").notNull().default(0),
  modules: jsonb("modules").$type<string[]>().notNull().default([]),
  srsText: text("srs_text"),
  analysis: jsonb("analysis").$type<unknown>(),
  standardId: text("standard_id").notNull().default("iec62304"),
  librarySlug: text("library_slug"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  userIndex: index("projects_user_id_idx").on(table.userId),
}));

export const evidenceRuns = pgTable("evidence_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  targetUrl: text("target_url").notNull(),
  finalUrl: text("final_url"),
  status: text("status").notNull(),
  score: integer("score").notNull().default(0),
  passed: integer("passed").notNull().default(0),
  failed: integer("failed").notNull().default(0),
  skipped: integer("skipped").notNull().default(0),
  evidenceHash: text("evidence_hash").notNull(),
  durationMs: bigint("duration_ms", { mode: "number" }).notNull().default(0),
  summary: jsonb("summary").$type<unknown>(),
  checks: jsonb("checks").$type<unknown>(),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp("completed_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  projectIndex: index("evidence_runs_project_id_idx").on(table.projectId),
  userIndex: index("evidence_runs_user_id_idx").on(table.userId),
}));
