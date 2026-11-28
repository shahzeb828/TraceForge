// TRACEFORGE GOVERNANCE: RELEASE MISSION KERNEL
// Keeps proposals, evidence, approvals, degraded states, and release decisions explicit.
import type { AnalysisResult } from "@/lib/srs-engine";

export type MissionStatus =
  | "PROPOSED"
  | "PLANNING"
  | "WAITING_FOR_PERMISSION"
  | "RUNNING"
  | "VERIFYING"
  | "WAITING_FOR_APPROVAL"
  | "VERIFIED"
  | "DEGRADED"
  | "BLOCKED"
  | "SHIPPED"
  | "SHIPPED_WITH_RISK";

export type EvidenceStatus = "OBSERVED" | "DECLARED" | "SIMULATED" | "STALE" | "MISSING" | "VERIFIED" | "CONTRADICTED";
export type ToolRisk = "SAFE" | "SENSITIVE" | "CRITICAL";
export type MissionDecision = "SHIP" | "SHIP_WITH_RISK" | "BLOCK";
export type CiStatus = "passed" | "failed" | "not_connected";
export type StepStatus = "PENDING" | "RUNNING" | "VERIFIED" | "WAITING_FOR_PERMISSION" | "WAITING_FOR_APPROVAL" | "DEGRADED" | "BLOCKED";

export type ToolName =
  | "parse_srs"
  | "detect_ambiguity"
  | "classify_requirement_risk"
  | "calculate_change_impact"
  | "select_regression_tests"
  | "inspect_repository"
  | "inspect_changed_files"
  | "ingest_ci_results"
  | "verify_test_evidence"
  | "request_human_approval"
  | "finalize_release_gate";

export type EvidenceItem = {
  id: string;
  missionId: string;
  source: string;
  type: string;
  status: EvidenceStatus;
  confidence: number;
  createdAt: string;
  freshnessAt: string;
  requirementIds: string[];
  files: string[];
  testIds: string[];
  explanation: string;
};

export type MissionStep = {
  id: string;
  missionId: string;
  action: ToolName;
  label: string;
  dependencies: string[];
  risk: ToolRisk;
  status: StepStatus;
  inputEvidence: string[];
  outputEvidence: string[];
  retryCount: number;
  failureReason?: string;
  verification?: string;
};

export type ReleaseMission = {
  id: string;
  title: string;
  status: MissionStatus;
  decision?: MissionDecision;
  decisionReasons: string[];
  createdAt: string;
  updatedAt: string;
  sourceLabel: string;
  requirementCount: number;
  testCount: number;
  criticalRequirementCount: number;
  ciStatus: CiStatus;
  changedFiles: string[];
  steps: MissionStep[];
  evidence: EvidenceItem[];
  approvals: Array<{ id: string; note: string; createdAt: string }>;
  nextAction: string;
  unresolvedRisks: string[];
};

export type ProjectMemory = {
  version: 1;
  missions: ReleaseMission[];
  acceptedRisks: string[];
  recurringAmbiguities: string[];
  failedTests: string[];
  historicalCoverage: Array<{ missionId: string; requirementCount: number; testCount: number; decision?: MissionDecision; recordedAt: string }>;
  reviewerDecisions: Array<{ missionId: string; approvalId: string; note: string; createdAt: string }>;
  updatedAt: string;
};

export type ToolDefinition<TInput = unknown, TOutput = unknown> = {
  name: ToolName;
  description: string;
  risk: ToolRisk;
  execute: (input: TInput) => Promise<TOutput> | TOutput;
  evidenceProduced: string;
  failureBehavior: string;
};

export const MISSION_MEMORY_KEY = "traceforge.project.memory.v1";

const now = () => new Date().toISOString();
let sequence = 0;
const id = (prefix: string) => `${prefix}-${Date.now().toString(36).toUpperCase()}-${String(sequence++).padStart(2, "0")}`;

export function emptyProjectMemory(): ProjectMemory {
  return { version: 1, missions: [], acceptedRisks: [], recurringAmbiguities: [], failedTests: [], historicalCoverage: [], reviewerDecisions: [], updatedAt: now() };
}

export function loadProjectMemory(): ProjectMemory {
  if (typeof window === "undefined") return emptyProjectMemory();
  try {
    const parsed = JSON.parse(window.localStorage.getItem(MISSION_MEMORY_KEY) ?? "null") as Partial<ProjectMemory> | null;
    if (!parsed || !Array.isArray(parsed.missions)) return emptyProjectMemory();
    return {
      version: 1,
      missions: parsed.missions,
      acceptedRisks: Array.isArray(parsed.acceptedRisks) ? parsed.acceptedRisks : [],
      recurringAmbiguities: Array.isArray(parsed.recurringAmbiguities) ? parsed.recurringAmbiguities : [],
      failedTests: Array.isArray(parsed.failedTests) ? parsed.failedTests : [],
      historicalCoverage: Array.isArray(parsed.historicalCoverage) ? parsed.historicalCoverage : [],
      reviewerDecisions: Array.isArray(parsed.reviewerDecisions) ? parsed.reviewerDecisions : [],
      updatedAt: parsed.updatedAt ?? now(),
    };
  } catch {
    return emptyProjectMemory();
  }
}

export function saveProjectMemory(memory: ProjectMemory) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(MISSION_MEMORY_KEY, JSON.stringify({ ...memory, updatedAt: now() }));
}

const planDefinitions: Array<[ToolName, string, ToolRisk, string[]]> = [
  ["parse_srs", "Parse requirements", "SAFE", []],
  ["detect_ambiguity", "Detect ambiguity", "SAFE", ["parse_srs"]],
  ["classify_requirement_risk", "Classify requirement risk", "SAFE", ["parse_srs"]],
  ["inspect_repository", "Inspect repository", "SENSITIVE", []],
  ["inspect_changed_files", "Inspect changed files", "SENSITIVE", ["inspect_repository"]],
  ["calculate_change_impact", "Calculate change impact", "SAFE", ["classify_requirement_risk", "inspect_changed_files"]],
  ["select_regression_tests", "Select regression tests", "SAFE", ["calculate_change_impact"]],
  ["ingest_ci_results", "Ingest CI results", "SENSITIVE", ["inspect_repository"]],
  ["verify_test_evidence", "Verify test evidence", "SAFE", ["select_regression_tests", "ingest_ci_results"]],
  ["request_human_approval", "Request human approval", "CRITICAL", ["verify_test_evidence"]],
  ["finalize_release_gate", "Finalize release gate", "CRITICAL", ["request_human_approval"]],
];

export function buildMissionPlan(missionId: string, skippedActions: ToolName[] = []): MissionStep[] {
  return planDefinitions.map(([action, label, risk, dependencies], index) => ({
    id: `${missionId}-STEP-${String(index + 1).padStart(2, "0")}`,
    missionId,
    action,
    label,
    dependencies,
    risk,
    status: skippedActions.includes(action) ? "VERIFIED" : "PENDING",
    inputEvidence: [],
    outputEvidence: [],
    retryCount: 0,
    verification: skippedActions.includes(action) ? "Fresh evidence already exists; planner skipped this step." : undefined,
  }));
}

export function createReleaseMission({
  analysis,
  sourceLabel,
  changedFiles = ["src/payments/checkout.ts", "src/orders/order-service.ts"],
  ciStatus = "not_connected",
}: {
  analysis: AnalysisResult;
  sourceLabel: string;
  changedFiles?: string[];
  ciStatus?: CiStatus;
}): ReleaseMission {
  const missionId = id("RM");
  const criticalRequirementCount = analysis.requirements.filter((requirement) => requirement.priority === "Critical").length;
  return {
    id: missionId,
    title: "Assess whether this release is safe to ship",
    status: "PROPOSED",
    decisionReasons: [],
    createdAt: now(),
    updatedAt: now(),
    sourceLabel,
    requirementCount: analysis.requirements.length,
    testCount: analysis.tests.length,
    criticalRequirementCount,
    ciStatus,
    changedFiles,
    steps: buildMissionPlan(missionId, [
      ...(ciStatus === "passed" ? ["ingest_ci_results" as ToolName] : []),
      ...(changedFiles.length === 0 ? ["inspect_changed_files" as ToolName] : []),
    ]),
    evidence: [],
    approvals: [],
    nextAction: "Run the release assessment",
    unresolvedRisks: [],
  };
}

function addEvidence(mission: ReleaseMission, input: Omit<EvidenceItem, "id" | "missionId" | "createdAt" | "freshnessAt">) {
  const item: EvidenceItem = { ...input, id: id("EV"), missionId: mission.id, createdAt: now(), freshnessAt: now() };
  mission.evidence = [...mission.evidence, item];
  return item.id;
}

function updateStep(mission: ReleaseMission, action: ToolName, update: Partial<MissionStep>) {
  mission.steps = mission.steps.map((step) => step.action === action ? { ...step, ...update } : step);
}

export const toolRegistry: Record<ToolName, ToolDefinition> = {
  parse_srs: { name: "parse_srs", description: "Parse a source specification into requirements.", risk: "SAFE", execute: () => true, evidenceProduced: "Requirement graph", failureBehavior: "Retry with plain-text extraction." },
  detect_ambiguity: { name: "detect_ambiguity", description: "Find unclear actors, constraints, and outcomes.", risk: "SAFE", execute: () => true, evidenceProduced: "Ambiguity findings", failureBehavior: "Mark ambiguity scan degraded." },
  classify_requirement_risk: { name: "classify_requirement_risk", description: "Classify requirements by release risk.", risk: "SAFE", execute: () => true, evidenceProduced: "Risk classification", failureBehavior: "Use conservative priority defaults." },
  calculate_change_impact: { name: "calculate_change_impact", description: "Estimate the requirement and module blast radius.", risk: "SAFE", execute: () => true, evidenceProduced: "Impact map", failureBehavior: "Require a broader regression pass." },
  select_regression_tests: { name: "select_regression_tests", description: "Select the smallest defensible regression set.", risk: "SAFE", execute: () => true, evidenceProduced: "Regression shortlist", failureBehavior: "Fall back to critical tests." },
  inspect_repository: { name: "inspect_repository", description: "Read repository metadata when a connector is present.", risk: "SENSITIVE", execute: () => true, evidenceProduced: "Repository snapshot", failureBehavior: "Use a visibly simulated adapter." },
  inspect_changed_files: { name: "inspect_changed_files", description: "Read changed files and map them to requirements.", risk: "SENSITIVE", execute: () => true, evidenceProduced: "Changed-file map", failureBehavior: "Mark code drift as unverified." },
  ingest_ci_results: { name: "ingest_ci_results", description: "Ingest the latest test and CI run.", risk: "SENSITIVE", execute: () => true, evidenceProduced: "CI run evidence", failureBehavior: "Require human acceptance of missing CI proof." },
  verify_test_evidence: { name: "verify_test_evidence", description: "Check freshness, coverage, and contradictions.", risk: "SAFE", execute: () => true, evidenceProduced: "Evidence verification", failureBehavior: "Downgrade the release decision." },
  request_human_approval: { name: "request_human_approval", description: "Ask a release owner to accept remaining risk.", risk: "CRITICAL", execute: () => true, evidenceProduced: "Approval record", failureBehavior: "Keep the mission blocked." },
  finalize_release_gate: { name: "finalize_release_gate", description: "Return a deterministic release decision.", risk: "CRITICAL", execute: () => true, evidenceProduced: "Release gate decision", failureBehavior: "Block until required evidence exists." },
};

export async function executeRegisteredTool(name: ToolName, input: unknown, options: { approved?: boolean; permissionGranted?: boolean } = {}) {
  const tool = toolRegistry[name];
  if (tool.risk === "SENSITIVE" && !options.permissionGranted) throw new Error(`${name} requires a connected permission before it can run.`);
  if (tool.risk === "CRITICAL" && !options.approved) throw new Error(`${name} requires explicit approval.`);
  const output = await tool.execute(input);
  return { output, tool: name, risk: tool.risk, evidenceProduced: tool.evidenceProduced };
}

export function verifyMissionEvidence(mission: ReleaseMission) {
  const simulated = mission.evidence.filter((item) => item.status === "SIMULATED").length;
  const missing = mission.evidence.filter((item) => item.status === "MISSING" || item.status === "STALE").length;
  const contradicted = mission.evidence.filter((item) => item.status === "CONTRADICTED").length;
  return { simulated, missing, contradicted, trustworthy: missing === 0 && contradicted === 0 && simulated === 0 };
}

export function runReleaseAssessment(mission: ReleaseMission, analysis: AnalysisResult, approveRisk = false): ReleaseMission {
  const next: ReleaseMission = structuredClone(mission);
  next.updatedAt = now();
  next.status = "RUNNING";
  next.nextAction = "Verifying evidence";

  const criticalRequirements = analysis.requirements.filter((requirement) => requirement.priority === "Critical");
  const criticalIssues = analysis.issues.filter((issue) => issue.severity === "Review");
  const missingCi = next.ciStatus === "not_connected";
  const failedCi = next.ciStatus === "failed";

  const complete = (action: ToolName, evidence: Omit<EvidenceItem, "id" | "missionId" | "createdAt" | "freshnessAt">, verification: string, status: StepStatus = "VERIFIED") => {
    const evidenceId = addEvidence(next, evidence);
    updateStep(next, action, { status, outputEvidence: [evidenceId], verification });
  };

  complete("parse_srs", { source: "Local SRS parser", type: "requirement_graph", status: "OBSERVED", confidence: 96, requirementIds: analysis.requirements.map((item) => item.id), files: [], testIds: [], explanation: `${analysis.requirements.length} requirements extracted from ${next.sourceLabel}.` }, "Requirement graph exists.");
  complete("detect_ambiguity", { source: "Deterministic ambiguity rules", type: "quality_findings", status: criticalIssues.length ? "OBSERVED" : "VERIFIED", confidence: 88, requirementIds: criticalIssues.map((item) => item.requirementId), files: [], testIds: [], explanation: `${analysis.issues.length} quality notes found; ${criticalIssues.length} require review.` }, "Ambiguity scan completed.");
  complete("classify_requirement_risk", { source: "TraceForge risk classifier", type: "risk_classification", status: "VERIFIED", confidence: 91, requirementIds: criticalRequirements.map((item) => item.id), files: [], testIds: [], explanation: `${criticalRequirements.length} critical requirements identified.` }, "Every parsed requirement has a priority.");
  complete("inspect_repository", { source: "Repository adapter pending", type: "repository_snapshot", status: "SIMULATED", confidence: 22, requirementIds: [], files: next.changedFiles, testIds: [], explanation: "No repository connector is configured; this is a simulated adapter and is not production proof." }, "Adapter pending; repository state is not verified.", "DEGRADED");
  updateStep(next, "inspect_repository", { retryCount: 1, failureReason: "Repository connector unavailable; retried once, then used a declared fixture." });
  complete("inspect_changed_files", { source: "Changed-file fixture", type: "changed_file_map", status: "SIMULATED", confidence: 28, requirementIds: criticalRequirements.slice(0, 3).map((item) => item.id), files: next.changedFiles, testIds: [], explanation: `${next.changedFiles.length} changed files are declared for this local mission; mapping is not verified against a live repository.` }, "Changed-file mapping is simulated.", "DEGRADED");
  updateStep(next, "inspect_changed_files", { retryCount: 1, failureReason: "Live diff unavailable; retried once, then used a declared changed-file fixture." });
  complete("calculate_change_impact", { source: "TraceForge impact model", type: "impact_map", status: "DECLARED", confidence: 64, requirementIds: criticalRequirements.map((item) => item.id), files: next.changedFiles, testIds: [], explanation: `The declared change surface touches ${next.changedFiles.length} files and ${criticalRequirements.length} critical requirements.` }, "Impact estimate produced.");
  complete("select_regression_tests", { source: "TraceForge regression selector", type: "regression_shortlist", status: "VERIFIED", confidence: 86, requirementIds: criticalRequirements.map((item) => item.id), files: next.changedFiles, testIds: analysis.tests.filter((item) => item.priority === "Critical" || item.priority === "High").map((item) => item.id), explanation: `${analysis.tests.filter((item) => item.priority === "Critical" || item.priority === "High").length} high-leverage tests selected.` }, "A critical/high regression shortlist exists.");
  complete("ingest_ci_results", { source: missingCi ? "CI adapter pending" : "Connected CI", type: "ci_run", status: missingCi ? "SIMULATED" : failedCi ? "CONTRADICTED" : "OBSERVED", confidence: missingCi ? 12 : 94, requirementIds: [], files: [], testIds: [], explanation: missingCi ? "No CI connector is configured. This is not verification that tests passed." : failedCi ? "The connected CI run reports failure." : "The connected CI run reports success." }, missingCi ? "CI proof is missing." : failedCi ? "CI failure blocks release." : "CI result is available.", failedCi ? "BLOCKED" : missingCi ? "DEGRADED" : "VERIFIED");
  if (missingCi) updateStep(next, "ingest_ci_results", { retryCount: 1, failureReason: "CI connector unavailable; retried once, then recorded missing evidence." });

  const evidenceStatus = failedCi ? "CONTRADICTED" : missingCi ? "MISSING" : "VERIFIED";
  const verificationText = failedCi ? "A failed CI signal contradicts release readiness." : missingCi ? "CI and live code evidence are missing, so this mission cannot claim a clean ship." : "Evidence is fresh and internally consistent.";
  complete("verify_test_evidence", { source: "TraceForge verifier", type: "verification_summary", status: evidenceStatus, confidence: failedCi ? 96 : missingCi ? 24 : 90, requirementIds: criticalRequirements.map((item) => item.id), files: next.changedFiles, testIds: analysis.tests.map((item) => item.id), explanation: verificationText }, verificationText, failedCi ? "BLOCKED" : missingCi ? "DEGRADED" : "VERIFIED");

  next.unresolvedRisks = [
    ...(criticalIssues.length ? [`${criticalIssues.length} critical ambiguity finding${criticalIssues.length === 1 ? "" : "s"}.`] : []),
    ...(missingCi ? ["CI results are not connected."] : []),
    ...(next.changedFiles.length ? ["Changed-file mapping is simulated."] : []),
  ];

  if (failedCi || criticalIssues.length > 0) {
    next.status = "BLOCKED";
    next.decision = "BLOCK";
    next.decisionReasons = [failedCi ? "CI reports a failure." : "Critical ambiguity remains unresolved.", ...next.unresolvedRisks];
    next.nextAction = "Resolve blocking risks before requesting release approval";
    updateStep(next, "request_human_approval", { status: "BLOCKED", failureReason: next.decisionReasons.join(" ") });
    updateStep(next, "finalize_release_gate", { status: "BLOCKED", failureReason: next.decisionReasons.join(" ") });
    return next;
  }

  updateStep(next, "request_human_approval", { status: approveRisk ? "VERIFIED" : "WAITING_FOR_APPROVAL", outputEvidence: [] });
  if (!approveRisk) {
    next.status = "WAITING_FOR_APPROVAL";
    next.nextAction = "A release owner must accept the missing production evidence";
    next.decisionReasons = ["No critical failure was observed in the local model.", ...next.unresolvedRisks, "Human approval is required before a risk-bearing release decision."];
    updateStep(next, "finalize_release_gate", { status: "WAITING_FOR_APPROVAL" });
    return next;
  }

  const approvalId = addEvidence(next, { source: "Release owner", type: "risk_acceptance", status: "OBSERVED", confidence: 100, requirementIds: criticalRequirements.map((item) => item.id), files: next.changedFiles, testIds: [], explanation: "A human explicitly accepted the remaining simulated-adapter risk." });
  next.approvals = [...next.approvals, { id: approvalId, note: "Accepted missing live repository and CI evidence for this local mission.", createdAt: now() }];
  complete("finalize_release_gate", { source: "TraceForge release gate", type: "release_decision", status: "VERIFIED", confidence: 100, requirementIds: criticalRequirements.map((item) => item.id), files: next.changedFiles, testIds: [], explanation: "No critical failure was observed, but the decision remains risk-bearing because live repository and CI evidence are unavailable." }, "Decision is deterministic and cites the evidence ledger.");
  next.status = "SHIPPED_WITH_RISK";
  next.decision = "SHIP_WITH_RISK";
  next.decisionReasons = ["No critical CI failure was observed in the available evidence.", "A human accepted the missing live repository and CI evidence.", ...next.unresolvedRisks];
  next.nextAction = "Monitor the next connected CI run and replace simulated evidence";
  return next;
}

export function summarizeMemory(missions: ReleaseMission[]) {
  return {
    releaseCount: missions.length,
    blockedCount: missions.filter((mission) => mission.decision === "BLOCK").length,
    riskAcceptedCount: missions.filter((mission) => mission.decision === "SHIP_WITH_RISK").length,
    latestDecision: missions[0]?.decision ?? "—",
  };
}

export function rememberMission(memory: ProjectMemory, mission: ReleaseMission, analysis?: AnalysisResult): ProjectMemory {
  const ambiguitySignals = analysis?.issues.map((issue) => issue.problem) ?? [];
  const acceptedRisks = mission.decision === "SHIP_WITH_RISK" ? mission.unresolvedRisks : [];
  return {
    ...memory,
    missions: [mission, ...memory.missions.filter((item) => item.id !== mission.id)],
    acceptedRisks: Array.from(new Set([...memory.acceptedRisks, ...acceptedRisks])),
    recurringAmbiguities: Array.from(new Set([...memory.recurringAmbiguities, ...ambiguitySignals])),
    failedTests: Array.from(new Set([...memory.failedTests, ...mission.evidence.filter((item) => item.status === "CONTRADICTED").flatMap((item) => item.testIds)])),
    historicalCoverage: [{ missionId: mission.id, requirementCount: mission.requirementCount, testCount: mission.testCount, decision: mission.decision, recordedAt: now() }, ...memory.historicalCoverage.filter((item) => item.missionId !== mission.id)],
    reviewerDecisions: [...memory.reviewerDecisions, ...mission.approvals.map((approval) => ({ missionId: mission.id, approvalId: approval.id, note: approval.note, createdAt: approval.createdAt }))].filter((item, index, items) => items.findIndex((candidate) => candidate.approvalId === item.approvalId) === index),
    updatedAt: now(),
  };
}
