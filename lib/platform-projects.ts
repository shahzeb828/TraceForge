// TRACEFORGE STORAGE: PROJECT INDEX AND SNAPSHOTS
// Browser-local persistence keeps Dashboard usable when D1 is unavailable.
export const projectStatuses = ["ANALYZED", "IN_REVIEW", "RELEASE_READY"] as const;
export type ProjectStatus = (typeof projectStatuses)[number];

export type ProjectRecord = {
  id: string;
  name: string;
  sourceLabel: string;
  status: ProjectStatus;
  requirementCount: number;
  testCount: number;
  coverage: number;
  issueCount: number;
  modules: string[];
  createdAt: number;
  updatedAt: number;
  standardId?: string;
  librarySlug?: string | null;
  evidenceCount?: number;
  hasAnalysis?: boolean;
};

export type CreateProjectInput = {
  name?: unknown;
  sourceLabel?: unknown;
  requirementCount?: unknown;
  testCount?: unknown;
  coverage?: unknown;
  issueCount?: unknown;
  modules?: unknown;
};

export function cleanProjectName(value: unknown, fallback = "Untitled SRS analysis") {
  const name = typeof value === "string" ? value.trim() : "";
  return name.slice(0, 120) || fallback;
}

export function numberInRange(value: unknown, min: number, max: number) {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return min;
  return Math.min(max, Math.max(min, Math.round(parsed)));
}

export function cleanModules(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.filter((module): module is string => typeof module === "string").map((module) => module.trim()).filter(Boolean).slice(0, 50);
}

export function createProjectRecord(input: CreateProjectInput, now = Date.now(), id = `prj_${now}_${Math.random().toString(36).slice(2, 8)}`): ProjectRecord {
  return {
    id,
    name: cleanProjectName(input.name),
    sourceLabel: cleanProjectName(input.sourceLabel, "SRS source"),
    status: "ANALYZED",
    requirementCount: numberInRange(input.requirementCount, 0, 100000),
    testCount: numberInRange(input.testCount, 0, 100000),
    coverage: numberInRange(input.coverage, 0, 100),
    issueCount: numberInRange(input.issueCount, 0, 100000),
    modules: cleanModules(input.modules),
    createdAt: now,
    updatedAt: now,
  };
}

export function projectFromApi(value: unknown): ProjectRecord | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Partial<ProjectRecord> & { modules?: unknown };
  if (typeof candidate.id !== "string" || typeof candidate.name !== "string") return null;
  return {
    id: candidate.id,
    name: candidate.name,
    sourceLabel: typeof candidate.sourceLabel === "string" ? candidate.sourceLabel : "SRS source",
    status: projectStatuses.includes(candidate.status as ProjectStatus) ? candidate.status as ProjectStatus : "ANALYZED",
    requirementCount: numberInRange(candidate.requirementCount, 0, 100000),
    testCount: numberInRange(candidate.testCount, 0, 100000),
    coverage: numberInRange(candidate.coverage, 0, 100),
    issueCount: numberInRange(candidate.issueCount, 0, 100000),
    modules: cleanModules(candidate.modules),
    createdAt: numberInRange(candidate.createdAt, 0, Number.MAX_SAFE_INTEGER),
    updatedAt: numberInRange(candidate.updatedAt, 0, Number.MAX_SAFE_INTEGER),
    standardId: typeof candidate.standardId === "string" ? candidate.standardId : undefined,
    librarySlug: typeof candidate.librarySlug === "string" ? candidate.librarySlug : null,
    evidenceCount: numberInRange(candidate.evidenceCount, 0, 100000) || 0,
    hasAnalysis: Boolean(candidate.hasAnalysis),
  };
}

const SNAPSHOT_KEY = "traceforge-project-snapshots";
const SNAPSHOT_LIMIT = 20;
const PROJECT_INDEX_KEY = "traceforge-project-index.v1";

export type ProjectSnapshot = {
  id: string;
  analysis: unknown;
  sourceLabel: string;
  createdAt: number;
};

function readLocalProjects() {
  if (typeof window === "undefined") return [] as ProjectRecord[];
  try {
    const value = JSON.parse(localStorage.getItem(PROJECT_INDEX_KEY) ?? "[]") as unknown[];
    return value.map(projectFromApi).filter((project): project is ProjectRecord => Boolean(project));
  } catch {
    return [];
  }
}

/** Keep a durable browser index so the dashboard still works without D1. */
export function saveLocalProjectRecord(project: ProjectRecord, replaceId?: string) {
  if (typeof window === "undefined") return;
  try {
    const next = [project, ...readLocalProjects().filter((item) => item.id !== project.id && item.id !== replaceId)]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, SNAPSHOT_LIMIT);
    localStorage.setItem(PROJECT_INDEX_KEY, JSON.stringify(next));
  } catch {
    // Best effort: analysis and revision storage remain available if storage is blocked.
  }
}

export function loadLocalProjects() {
  return readLocalProjects().sort((a, b) => b.updatedAt - a.updatedAt);
}

export function saveProjectSnapshot(id: string, analysis: unknown, sourceLabel: string) {
  if (typeof window === "undefined") return;
  try {
    const existing = JSON.parse(localStorage.getItem(SNAPSHOT_KEY) ?? "[]") as ProjectSnapshot[];
    const next = [{ id, analysis, sourceLabel, createdAt: Date.now() }, ...existing.filter((item) => item.id !== id)].slice(0, SNAPSHOT_LIMIT);
    localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function loadProjectSnapshot(id: string): unknown {
  if (typeof window === "undefined") return null;
  try {
    const existing = JSON.parse(localStorage.getItem(SNAPSHOT_KEY) ?? "[]") as ProjectSnapshot[];
    return existing.find((item) => item.id === id)?.analysis ?? null;
  } catch {
    return null;
  }
}
