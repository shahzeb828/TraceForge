// TRACEFORGE ENGINE: REVISION DIFFS
// Compares analysis baselines and identifies impacted tests.
import type { AnalysisResult } from "./srs-engine";

export type RevisionChange = {
  requirementId: string;
  kind: "ADDED" | "REMOVED" | "CHANGED" | "TESTS_INVALIDATED";
  detail: string;
};

export type RevisionDiff = {
  previousRevisionId?: string;
  currentRevisionId: string;
  added: string[];
  removed: string[];
  changed: string[];
  impactedTests: string[];
  changes: RevisionChange[];
};

export type AnalysisRevision = {
  id: string;
  sourceLabel: string;
  documentHash: string;
  createdAt: string;
  analysis: AnalysisResult;
  diff?: RevisionDiff;
};

const DB_NAME = "traceforge-revisions";
const STORE_NAME = "analysis-revisions";
const FALLBACK_KEY = "traceforge-analysis-revisions.v1";

function hashText(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv1a-${(hash >>> 0).toString(16).padStart(8, "0")}`;
}

export function documentHash(text: string) {
  return hashText(text);
}

export function diffAnalyses(previous: AnalysisResult | null, current: AnalysisResult, previousRevisionId?: string): RevisionDiff {
  const previousById = new Map((previous?.requirements ?? []).map((requirement) => [requirement.id, requirement]));
  const currentById = new Map(current.requirements.map((requirement) => [requirement.id, requirement]));
  const added = current.requirements.filter((requirement) => !previousById.has(requirement.id)).map((requirement) => requirement.id);
  const removed = (previous?.requirements ?? []).filter((requirement) => !currentById.has(requirement.id)).map((requirement) => requirement.id);
  const changed = current.requirements.filter((requirement) => {
    const old = previousById.get(requirement.id);
    return old && (old.statement !== requirement.statement || old.module !== requirement.module || JSON.stringify(old.semantic) !== JSON.stringify(requirement.semantic));
  }).map((requirement) => requirement.id);
  const impactedTests = current.tests.filter((test) => changed.includes(test.requirementId) || added.includes(test.requirementId)).map((test) => test.id);
  const changes: RevisionChange[] = [
    ...added.map((requirementId) => ({ requirementId, kind: "ADDED" as const, detail: "New requirement detected." })),
    ...removed.map((requirementId) => ({ requirementId, kind: "REMOVED" as const, detail: "Requirement is missing from the current revision." })),
    ...changed.map((requirementId) => ({ requirementId, kind: "CHANGED" as const, detail: "Requirement wording or semantic interpretation changed." })),
    ...changed.map((requirementId) => ({ requirementId, kind: "TESTS_INVALIDATED" as const, detail: "Linked tests require review or regeneration." })),
  ];
  return { previousRevisionId, currentRevisionId: `rev_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, added, removed, changed, impactedTests, changes };
}

function readFallback() {
  if (typeof window === "undefined") return [] as AnalysisRevision[];
  try { return JSON.parse(window.localStorage.getItem(FALLBACK_KEY) ?? "[]") as AnalysisRevision[]; } catch { return []; }
}

function writeFallback(revisions: AnalysisRevision[]) {
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(FALLBACK_KEY, JSON.stringify(revisions.slice(0, 20))); } catch { /* best effort */ }
}

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME, { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveAnalysisRevision(sourceLabel: string, text: string, analysis: AnalysisResult): Promise<{ revision: AnalysisRevision; diff: RevisionDiff }> {
  const previous = await loadLatestRevision();
  const diff = diffAnalyses(previous?.analysis ?? null, analysis, previous?.id);
  const revision: AnalysisRevision = { id: diff.currentRevisionId, sourceLabel, documentHash: documentHash(text), createdAt: new Date().toISOString(), analysis, diff };
  const fallback = [revision, ...readFallback().filter((item) => item.id !== revision.id)].slice(0, 20);
  writeFallback(fallback);
  if (typeof indexedDB === "undefined") return { revision, diff };
  try {
    const database = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, "readwrite");
      transaction.objectStore(STORE_NAME).put(revision);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  } catch { /* localStorage fallback already contains the revision */ }
  return { revision, diff };
}

export async function loadLatestRevision(): Promise<AnalysisRevision | null> {
  const fallback = readFallback()[0] ?? null;
  if (typeof indexedDB === "undefined") return fallback;
  try {
    const database = await openDatabase();
    const latest = await new Promise<AnalysisRevision | undefined>((resolve, reject) => {
      const request = database.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).getAll();
      request.onsuccess = () => resolve((request.result as AnalysisRevision[]).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]);
      request.onerror = () => reject(request.error);
    });
    return latest ?? fallback;
  } catch { return fallback; }
}
