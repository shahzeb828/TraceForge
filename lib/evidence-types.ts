// TRACEFORGE EVIDENCE TYPES
// Shared between the server probe runner and the client evidence report.
export type EvidenceStatus = "PASS" | "FAIL" | "SKIPPED" | "ERROR";
export type EvidenceSeverity = "Critical" | "High" | "Medium" | "Low";

export type EvidenceCheck = {
  id: string;
  name: string;
  category: "Availability" | "Transport" | "Security headers" | "Privacy" | "Accessibility" | "Interface" | "Content";
  method: string;
  expected: string;
  observed: string;
  status: EvidenceStatus;
  severity: EvidenceSeverity;
  requirementIds: string[];
  evidence: string;
};

export type EvidenceSummary = {
  target: string;
  finalUrl: string;
  linkedRequirements: number;
  totalRequirements: number;
  note: string;
  engine: string;
  executedAt: string;
};

export type EvidenceRunView = {
  id: string;
  projectId: string;
  targetUrl: string;
  finalUrl: string | null;
  status: "COMPLETE" | "PARTIAL" | "FAILED";
  score: number;
  passed: number;
  failed: number;
  skipped: number;
  evidenceHash: string;
  durationMs: number;
  startedAt: string;
  completedAt: string;
  checks: EvidenceCheck[];
  summary: EvidenceSummary;
};

export type EvidenceRequirement = {
  id: string;
  title: string;
  statement: string;
  module: string;
};
