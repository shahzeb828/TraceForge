// TRACEFORGE ENGINE: AUDIT READINESS AND TRACEABILITY
// Clause libraries, findings, weighted readiness scores, matrices, and audit exports.
import type { AnalysisResult, Requirement, TestType } from "./srs-engine";

export type StandardId = "iec62304" | "fda820" | "iso26262" | "do178c" | "soc2" | "iso13485";
export type ClauseStatus = "MET" | "PARTIAL" | "GAP";
export type FindingSeverity = "Major" | "Minor" | "Observation";

export type AuditContext = {
  requirementCount: number;
  testCount: number;
  coverage: number;
  averageConfidence: number;
  criticalCount: number;
  criticalCovered: number;
  ambiguous: number;
  unmeasured: number;
  unclearActor: number;
  compound: number;
  lowConfidence: number;
  uncovered: string[];
  byType: Record<TestType, number>;
  safetyCount: number;
  safetyCovered: number;
  securityCount: number;
  securityWithNegative: number;
  externalDeps: number;
  externalRecovered: number;
  testsPerRequirement: number;
  sourceLines: number;
};

type ClauseCheck = (context: AuditContext) => { score: number; evidence: string; gap?: string };

export type ClauseSpec = {
  id: string;
  title: string;
  demand: string;
  remedy: string;
  weight: number;
  check: ClauseCheck;
};

export type ComplianceStandard = {
  id: StandardId;
  name: string;
  short: string;
  buyer: string;
  costOfFinding: string;
  clauses: ClauseSpec[];
};

export type ClauseAssessment = ClauseSpec & {
  status: ClauseStatus;
  score: number;
  evidence: string;
  gap?: string;
  severity?: FindingSeverity;
};

export type TraceRow = {
  requirementId: string;
  requirement: string;
  module: string;
  priority: string;
  clause: string;
  verification: string;
  testIds: string[];
  status: ClauseStatus;
  gap: string;
};

export type AuditReadiness = {
  standard: ComplianceStandard;
  score: number;
  grade: "A" | "B" | "C" | "D";
  verdict: string;
  assessedAt: string;
  clauses: ClauseAssessment[];
  findings: ClauseAssessment[];
  majors: number;
  minors: number;
  observations: number;
  manualHours: number;
  consultantValue: number;
  sourceLines: number;
};

const ratePerHour = 145;
const pct = (value: number, total: number) => (total ? Math.round((value / total) * 100) : 0);

const requirementsAreAtomic: ClauseCheck = (context) => {
  const dirty = context.ambiguous + context.unmeasured + context.unclearActor + context.compound;
  const clean = context.requirementCount - dirty;
  const score = pct(Math.max(0, clean), context.requirementCount);
  return {
    score,
    evidence: `${clean} of ${context.requirementCount} requirements use a named actor, a binding modal verb, and a measurable constraint.`,
    gap: dirty ? `${dirty} statements carry ambiguity, vague performance wording, unclear references, or compound behavior. An auditor reads each one as an unverifiable requirement.` : undefined,
  };
};

const metricsAreVerifiable: ClauseCheck = (context) => {
  const score = 100 - Math.min(100, context.unmeasured * Math.round(100 / Math.max(1, context.requirementCount)));
  return {
    score,
    evidence: context.unmeasured ? `${context.unmeasured} statements assert speed, capacity, or ease with no number attached.` : "Every performance-bearing statement carries a numeric threshold.",
    gap: context.unmeasured ? "Statements such as \"responds quickly\" cannot be verified, so the verification record cannot be accepted as objective evidence." : undefined,
  };
};

const forwardTrace: ClauseCheck = (context) => ({
  score: context.coverage,
  evidence: `${context.coverage}% of extracted requirements have at least one linked test case (${context.testCount} cases generated).`,
  gap: context.uncovered.length ? `Untraced requirements: ${context.uncovered.slice(0, 6).join(", ")}${context.uncovered.length > 6 ? `, +${context.uncovered.length - 6} more` : ""}.` : undefined,
});

const negativeAndBoundary: ClauseCheck = (context) => {
  const robust = context.byType.Negative + context.byType.Boundary;
  const score = Math.min(100, pct(robust, context.testCount) * 2.2);
  return {
    score,
    evidence: `${context.byType.Negative} rejection cases and ${context.byType.Boundary} boundary cases cover invalid input and limit behavior.`,
    gap: robust < context.requirementCount ? "Not every requirement is proven to fail safely, so robustness claims rest on happy-path execution only." : undefined,
  };
};

const faultRecovery: ClauseCheck = (context) => {
  if (!context.externalDeps) return { score: 100, evidence: "No requirement depends on an external service, gateway, or asynchronous delivery." };
  const score = pct(context.externalRecovered, context.externalDeps);
  return {
    score,
    evidence: `${context.externalRecovered} of ${context.externalDeps} dependency-bearing requirements include a failure-and-recovery case.`,
    gap: score < 100 ? "Dependencies without a documented degraded path are the most common source of post-release incidents and audit questions." : undefined,
  };
};

const criticalRiskCoverage: ClauseCheck = (context) => {
  if (!context.criticalCount) return { score: 100, evidence: "No requirement was classified Critical by priority inference." };
  const score = pct(context.criticalCovered, context.criticalCount);
  return {
    score,
    evidence: `${context.criticalCovered} of ${context.criticalCount} Critical-priority requirements carry linked evidence.`,
    gap: score < 100 ? "Highest-consequence behavior is unproven. Risk files and design reviews must name this gap explicitly." : undefined,
  };
};

const safetyHazardEvidence: ClauseCheck = (context) => {
  if (!context.safetyCount) return { score: 40, evidence: "No statement in the document mentions hazard, safety, injury, or risk-control behavior.", gap: "The standard expects a hazard-controlled requirement set; the specification does not expose one, so safety traceability cannot be demonstrated from this source." };
  const score = pct(context.safetyCovered, context.safetyCount);
  return {
    score,
    evidence: `${context.safetyCovered} of ${context.safetyCount} safety- or hazard-bearing statements are traced to executable verification.`,
    gap: score < 100 ? "Safety-related behavior without traced verification is a direct nonconformity and the first thing a notified body pulls." : undefined,
  };
};

const securityControls: ClauseCheck = (context) => {
  if (!context.securityCount) return { score: 60, evidence: "No access-control, authentication, or payment control language was detected.", gap: "Define logical-access requirements so control operation can be evidenced." };
  const score = pct(context.securityWithNegative, context.securityCount);
  return {
    score,
    evidence: `${context.securityWithNegative} of ${context.securityCount} access or financial control requirements have a negative test proving refusal.`,
    gap: score < 100 ? "A control that is never proven to deny access is not an operating control." : undefined,
  };
};

const extractionIntegrity: ClauseCheck = (context) => {
  const score = context.averageConfidence;
  return {
    score,
    evidence: `Mean extraction confidence ${context.averageConfidence}%; ${context.lowConfidence} statements sit below 70%.`,
    gap: context.lowConfidence ? "Low-confidence statements need author sign-off before they enter a design history file." : undefined,
  };
};

const regressionDepth: ClauseCheck = (context) => {
  const score = Math.min(100, Math.round(context.testsPerRequirement * 33));
  return {
    score,
    evidence: `${context.testsPerRequirement} verification cases per requirement.`,
    gap: context.testsPerRequirement < 2.5 ? "One case per requirement proves the happy path only; depth is usually challenged at design review." : undefined,
  };
};

const reverseTrace: ClauseCheck = (context) => ({
  score: context.testCount && context.uncovered.length === 0 ? 100 : 70,
  evidence: `Every generated case carries its source requirement ID, so tests cannot drift into undocumented scope.`,
  gap: context.uncovered.length ? "Bidirectional trace is incomplete while requirements lack tests." : undefined,
});

const documentIdentity: ClauseCheck = (context) => ({
  score: context.requirementCount >= 6 ? 100 : 55,
  evidence: `${context.requirementCount} requirements recovered from ${context.sourceLines} source lines, each keeping its originating line number.`,
  gap: context.requirementCount < 6 ? "The sample is too small to represent a controlled specification; a design input record needs the full document." : undefined,
});

export const COMPLIANCE_STANDARDS: ComplianceStandard[] = [
  {
    id: "iec62304",
    name: "IEC 62304 · Medical device software lifecycle",
    short: "IEC 62304",
    buyer: "Regulatory Affairs + Software QA at device and SaMD teams",
    costOfFinding: "A traceability nonconformity from a notified body typically costs 6-20 weeks of clearance slip.",
    clauses: [
      { id: "62304 §5.2.1", title: "Software requirements are defined, documented, and verifiable", demand: "Each requirement must be complete, unambiguous, and independently verifiable.", remedy: "Rewrite flagged statements into actor-behavior-constraint-outcome form, then re-run the scan.", weight: 5, check: requirementsAreAtomic },
      { id: "62304 §5.2.2", title: "Requirements are consistent with the risk file", demand: "Safety-related behavior must be traceable to risk control measures.", remedy: "Add hazard-bearing requirements and link each to a verification case.", weight: 5, check: safetyHazardEvidence },
      { id: "62304 §5.2.3", title: "Requirements are traceable to design and tests", demand: "Bidirectional traceability between requirements, architecture, and verification.", remedy: "Close the untraced requirement list and export the matrix into the DHF.", weight: 5, check: forwardTrace },
      { id: "62304 §8.2", title: "Software verification is performed", demand: "Objective evidence that each requirement was verified, including fault conditions.", remedy: "Generate negative and boundary cases for every requirement.", weight: 4, check: negativeAndBoundary },
      { id: "62304 §8.1", title: "Verification uses defined methods and criteria", demand: "Acceptance criteria must be measurable.", remedy: "Attach numeric thresholds so pass/fail is objective.", weight: 4, check: metricsAreVerifiable },
      { id: "62304 §9 / ISO 14971", title: "Risk-bearing behavior is proven safe under failure", demand: "Fault and hazard analysis covers external dependency failure.", remedy: "Add dependency-failure scenarios with preserved-state expectations.", weight: 3, check: faultRecovery },
      { id: "62304 §5.1 / §9.3", title: "Critical items receive proportionate rigor", demand: "Class C software demands stricter coverage.", remedy: "Trace every Critical requirement before design freeze.", weight: 4, check: criticalRiskCoverage },
      { id: "62304 §4.3 / §8.1.3", title: "Records are reproducible and identified", demand: "Maintain identification and traceability of records.", remedy: "Keep document scope and source-line provenance in the pack.", weight: 2, check: documentIdentity },
    ],
  },
  {
    id: "fda820",
    name: "21 CFR 820.30 · FDA design controls",
    short: "FDA 820.30",
    buyer: "Quality and engineering leadership preparing for an FDA inspection",
    costOfFinding: "A Form 483 observation on design controls routinely adds 3-9 months and a six-figure remediation program.",
    clauses: [
      { id: "820.30(c) Design input", title: "Design inputs are documented, complete, and correct", demand: "Inputs must be measurable and internally reviewed.", remedy: "Resolve ambiguous and unmeasured statements before input review.", weight: 5, check: requirementsAreAtomic },
      { id: "820.30(c)(1) Input review", title: "Input review resolves deficiencies", demand: "Unresolved problems must be documented and closed.", remedy: "Work the quality review queue and record author sign-off.", weight: 4, check: extractionIntegrity },
      { id: "820.30(d) Design output", title: "Outputs meet inputs and reference the same IDs", demand: "Output documents must include acceptance criteria.", remedy: "Export the traceability matrix as the design output index.", weight: 5, check: reverseTrace },
      { id: "820.30(g) Design verification", title: "Verification demonstrates conformance to inputs", demand: "Each input needs a verified output with objective evidence.", remedy: "Close every untraced requirement.", weight: 5, check: forwardTrace },
      { id: "820.30(g)(2) Verification methods", title: "Verification methods and acceptance criteria are defined", demand: "Thresholds must exist before execution.", remedy: "Add numeric acceptance criteria to performance statements.", weight: 4, check: metricsAreVerifiable },
      { id: "820.30(h) Design review", title: "Design review covers highest-risk decisions", demand: "Reviews must address risk and unresolved issues.", remedy: "Bring the Critical-requirement gap list into the next review.", weight: 4, check: criticalRiskCoverage },
      { id: "820.30(f) Robust outputs", title: "Outputs account for risk and failure modes", demand: "Failure paths must be anticipated and proven.", remedy: "Add failure and recovery verification.", weight: 3, check: faultRecovery },
      { id: "820.180 Records", title: "Records are legible, identifiable, and retrievable", demand: "Device master record must reconstruct history.", remedy: "Keep the export bundle in the DMR with source line numbers.", weight: 2, check: documentIdentity },
    ],
  },
  {
    id: "iso26262",
    name: "ISO 26262 · Functional safety for road vehicles",
    short: "ISO 26262",
    buyer: "Safety managers and integration leads in automotive software",
    costOfFinding: "A failed assessment blocks start of production; each program slip week is priced in the millions.",
    clauses: [
      { id: "Part 6 §6.4.1", title: "Safety requirements are unambiguous and atomic", demand: "One verifiable behavior per requirement.", remedy: "Split compound statements and remove subjective wording.", weight: 5, check: requirementsAreAtomic },
      { id: "Part 3 §6 / Part 6 §6.4.5", title: "Safety goals trace to technical safety requirements", demand: "Traceability chain from hazard to verification.", remedy: "Link hazard-bearing statements to verification cases.", weight: 5, check: safetyHazardEvidence },
      { id: "Part 8 §8.4.5", title: "Consistency of the confirmation measures", demand: "Verification must be adequate to ASIL.", remedy: "Deepen case count per requirement.", weight: 3, check: regressionDepth },
      { id: "Part 6 §6.4.9", title: "Verification of completeness", demand: "Every requirement has a verification method.", remedy: "Close untraced requirements.", weight: 5, check: forwardTrace },
      { id: "Part 6 §6.4.9-10", title: "Fault and boundary integration testing", demand: "Test robustness at limits and invalid input.", remedy: "Run negative and boundary suites for all items.", weight: 4, check: negativeAndBoundary },
      { id: "Part 9 §6 / Part 6 §6.4.12", title: "Failure behavior is defined and proven", demand: "Safe-state and degraded-mode verification.", remedy: "Add dependency failure scenarios.", weight: 4, check: faultRecovery },
      { id: "Part 2 §6.4.9", title: "Safety culture: highest-risk items get rigor", demand: "ASIL-decomposition proportionality.", remedy: "Prove every Critical-priority requirement.", weight: 4, check: criticalRiskCoverage },
      { id: "Part 8 §7 Configuration/records", title: "Work products are identified and reproducible", demand: "Configuration-controlled evidence.", remedy: "Keep the exported pack under version control.", weight: 2, check: documentIdentity },
    ],
  },
  {
    id: "do178c",
    name: "DO-178C · Airborne software certification",
    short: "DO-178C",
    buyer: "Certification leads and software assurance engineers in avionics",
    costOfFinding: "One unsupported DER in traceability can stop a certification review board.",
    clauses: [
      { id: "§2.4 DERs", title: "Derived requirements and low-level intent are testable", demand: "Requirements must be traceable, testable, consistent.", remedy: "Resolve ambiguity and enforce one intent per statement.", weight: 5, check: requirementsAreAtomic },
      { id: "§2.4 §7.1.1", title: "Bidirectional software satisfaction/conformance trace", demand: "Requirements to test results and back.", remedy: "Export forward and reverse trace with the same IDs.", weight: 5, check: reverseTrace },
      { id: "§5.4 / §6.4", title: "Completeness of verification of high-level requirements", demand: "Every requirement has a verification case.", remedy: "Close the untraced list.", weight: 5, check: forwardTrace },
      { id: "§6.4.3 Robustness", title: "Rover / boundary-value and equivalence-class testing", demand: "Inputs at and beyond limits are exercised.", remedy: "Ensure boundary coverage per numeric requirement.", weight: 4, check: negativeAndBoundary },
      { id: "§2.5 Qualifiers", title: "Requirement qualifiers: criticality and safety", demand: "Higher levels need more rigorous verification.", remedy: "Trace all Critical statements.", weight: 4, check: criticalRiskCoverage },
      { id: "§8.2 Problem reporting", title: "Failure conditions and recovery are defined", demand: "Behavior for loss of external services.", remedy: "Add failure and recovery cases.", weight: 3, check: faultRecovery },
      { id: "§6.4 Measurable criteria", title: "Acceptance criteria are objective", demand: "Test procedures need pass/fail thresholds.", remedy: "Attach numbers to performance statements.", weight: 4, check: metricsAreVerifiable },
      { id: "§6.5 / §11.2 MEIs", title: "Verification evidence is identified and archived", demand: "Software verification records are retrievable.", remedy: "Archive the pack with source provenance.", weight: 2, check: documentIdentity },
    ],
  },
  {
    id: "soc2",
    name: "SOC 2 Type II · Trust services criteria",
    short: "SOC 2",
    buyer: "Security, compliance, and platform teams facing customer audits",
    costOfFinding: "An exception in a SOC 2 report kills enterprise deals and restarts procurement review.",
    clauses: [
      { id: "CC6.1 / CC6.6", title: "Logical access is defined and operating", demand: "Controls that restrict access must be documented and tested.", remedy: "Add denial-path tests for every auth or permission rule.", weight: 5, check: securityControls },
      { id: "CC1.2 / CC2.2", title: "Controls are communicated unambiguously", demand: "Internal communication must be understandable.", remedy: "Rewrite vague control statements.", weight: 4, check: requirementsAreAtomic },
      { id: "CC3.2 / CC7.1", title: "Failure and anomaly paths are monitored", demand: "Detection of deviations and external dependency faults.", remedy: "Add dependency failure scenarios.", weight: 4, check: faultRecovery },
      { id: "CC4.1 / CC8.1", title: "Highest-risk controls get proportionate testing", demand: "Risk-prioritized control testing.", remedy: "Close untested Critical controls.", weight: 4, check: criticalRiskCoverage },
      { id: "CC5.3 / CC8.1 Scope", title: "Each control has an operating test", demand: "Every stated control needs evidence of operation.", remedy: "Trace all requirements to at least one test.", weight: 5, check: forwardTrace },
      { id: "CC2.1 / CC5.1 Measurable", title: "Criteria are measurable and reviewable", demand: "Quantify thresholds so exceptions are objective.", remedy: "Attach metrics to vague statements.", weight: 4, check: metricsAreVerifiable },
      { id: "CC1.4 / CC2.3 Evidence depth", title: "Population testing uses adequate depth", demand: "Sample depth must support the opinion.", remedy: "Increase cases per control.", weight: 3, check: regressionDepth },
      { id: "CC6.8 / CC6.3 Boundary", title: "Boundary conditions of access are enforced", demand: "Limits such as session and attempt thresholds.", remedy: "Verify limits at, below, and above boundary.", weight: 3, check: negativeAndBoundary },
      { id: "CC7.5 / CC8.2 Records", title: "Evidence is retained and identifiable", demand: "Auditors must reproduce the evidence set.", remedy: "Keep dated exports with source references.", weight: 2, check: documentIdentity },
      { id: "CC3.4 Integrity", title: "Control definitions are reliable", demand: "Statements must be clear enough to test.", remedy: "Sign off low-confidence statements.", weight: 3, check: extractionIntegrity },
    ],
  },
  {
    id: "iso13485",
    name: "ISO 13485 §7.3 · Design and development",
    short: "ISO 13485",
    buyer: "QMS owners preparing for MDSAP and notified-body audits",
    costOfFinding: "A major nonconformity on design controls can suspend the certificate and the market.",
    clauses: [
      { id: "7.3.3 Design input", title: "Design inputs are documented and complete", demand: "Inputs must be reviewed for adequacy.", remedy: "Resolve flagged statements before input approval.", weight: 5, check: requirementsAreAtomic },
      { id: "7.3.3 Review", title: "Input adequacy and resolution of problems", demand: "Problems in inputs are resolved.", remedy: "Clear low-confidence statements with the author.", weight: 4, check: extractionIntegrity },
      { id: "7.3.4 Design output", title: "Outputs reference inputs and acceptance criteria", demand: "Outputs must satisfy input requirements.", remedy: "Export the matrix as the output index.", weight: 5, check: reverseTrace },
      { id: "7.3.5 Design review", title: "Reviews address highest-risk decisions", demand: "Review at suitable phases for risk items.", remedy: "Close Critical gaps before review.", weight: 4, check: criticalRiskCoverage },
      { id: "7.3.6 Verification", title: "Verification demonstrates conformance", demand: "Objective evidence per input.", remedy: "Trace every requirement to a test.", weight: 5, check: forwardTrace },
      { id: "7.3.6.1 Methods", title: "Verification methods and criteria are pre-defined", demand: "Measurable acceptance before execution.", remedy: "Add numeric thresholds.", weight: 4, check: metricsAreVerifiable },
      { id: "7.3.2 / 7.3.6.2 Safety", title: "Regulatory and safety requirements are captured", demand: "Intended-use and hazard behavior is documented.", remedy: "Link hazard-bearing statements to evidence.", weight: 4, check: safetyHazardEvidence },
      { id: "7.3.7 Design changes", title: "Change-proof outputs cover robustness", demand: "Post-change impact is tested.", remedy: "Add negative and boundary cases.", weight: 3, check: negativeAndBoundary },
      { id: "7.3.2 Fault paths", title: "Failure modes considered in design", demand: "Degraded behavior defined.", remedy: "Add dependency failure cases.", weight: 3, check: faultRecovery },
      { id: "4.2.5 / 7.3.10 Control of records", title: "Design history file records are controlled", demand: "Legible, identifiable, retrievable evidence.", remedy: "Archive dated packs with provenance.", weight: 2, check: documentIdentity },
    ],
  },
];

const hazardPattern = /\b(safe|safety|hazard|injur|risk|fatal|deadly|dose|overheat|emergency|shutdown|fail[- ]?safe|patient|clinical)\b/i;
const securityPattern = /\b(login|sign in|password|authenticat|authoriz|permission|role|access|session|encrypt|payment|refund|card|pii|personal data)\b/i;
const dependencyPattern = /\b(gateway|api|external service|integration|network|upload|download|unavailable|timeout|email|sms|third[- ]party|service)\b/i;

export function buildAuditContext(analysis: AnalysisResult, sourceLines = analysis.requirements.length): AuditContext {
  const testsByRequirement = new Map<string, Set<TestType>>();
  const byType: Record<TestType, number> = { Positive: 0, Negative: 0, Boundary: 0, Error: 0 };
  for (const test of analysis.tests) {
    byType[test.type] += 1;
    const bucket = testsByRequirement.get(test.requirementId) ?? new Set<TestType>();
    bucket.add(test.type);
    testsByRequirement.set(test.requirementId, bucket);
  }

  const coveredIds = new Set(testsByRequirement.keys());
  const safety = analysis.requirements.filter((requirement) => hazardPattern.test(requirement.statement));
  const security = analysis.requirements.filter((requirement) => securityPattern.test(requirement.statement));
  const dependency = analysis.requirements.filter((requirement) => dependencyPattern.test(requirement.statement));
  const critical = analysis.requirements.filter((requirement) => requirement.priority === "Critical");

  const countFlag = (flag: string) => analysis.requirements.filter((requirement) => requirement.flags.includes(flag)).length;

  return {
    requirementCount: analysis.requirements.length,
    testCount: analysis.tests.length,
    coverage: analysis.coverage,
    averageConfidence: analysis.averageConfidence,
    criticalCount: critical.length,
    criticalCovered: critical.filter((requirement) => coveredIds.has(requirement.id)).length,
    ambiguous: countFlag("Ambiguous language"),
    unmeasured: countFlag("Missing measurable constraint"),
    unclearActor: countFlag("Unclear actor or reference"),
    compound: countFlag("Compound requirement"),
    lowConfidence: analysis.requirements.filter((requirement) => requirement.confidence < 70).length,
    uncovered: analysis.requirements.filter((requirement) => !coveredIds.has(requirement.id)).map((requirement) => requirement.id),
    byType,
    safetyCount: safety.length,
    safetyCovered: safety.filter((requirement) => coveredIds.has(requirement.id)).length,
    securityCount: security.length,
    securityWithNegative: security.filter((requirement) => testsByRequirement.get(requirement.id)?.has("Negative")).length,
    externalDeps: dependency.length,
    externalRecovered: dependency.filter((requirement) => testsByRequirement.get(requirement.id)?.has("Error")).length,
    testsPerRequirement: analysis.requirements.length ? Math.round((analysis.tests.length / analysis.requirements.length) * 10) / 10 : 0,
    sourceLines,
  };
}

function statusOf(score: number): ClauseStatus {
  if (score >= 85) return "MET";
  if (score >= 55) return "PARTIAL";
  return "GAP";
}

function severityOf(assessment: ClauseAssessment): FindingSeverity {
  if (assessment.status === "GAP") return assessment.weight >= 4 ? "Major" : "Minor";
  if (assessment.status === "PARTIAL") return assessment.weight >= 5 ? "Minor" : "Observation";
  return "Observation";
}

export function gradeOf(score: number): AuditReadiness["grade"] {
  if (score >= 85) return "A";
  if (score >= 70) return "B";
  if (score >= 50) return "C";
  return "D";
}

const verdicts: Record<AuditReadiness["grade"], string> = {
  A: "Evidence is reviewable preparation material. Human review is still required before relying on it for an audit.",
  B: "Heuristic readiness indicator: close the listed findings before the next quality review.",
  C: "Heuristic readiness indicator: treat the gap list as a work order before relying on this evidence set.",
  D: "Heuristic readiness indicator: review the specification before adding more tests.",
};

export function assessCompliance(analysis: AnalysisResult, standard: ComplianceStandard, sourceLines = analysis.requirements.length): AuditReadiness {
  const context = buildAuditContext(analysis, sourceLines);
  const clauses = standard.clauses.map((clause) => {
    const result = clause.check(context);
    const score = Math.max(0, Math.min(100, result.score));
    const base: ClauseAssessment = { ...clause, status: statusOf(score), score, evidence: result.evidence, gap: result.gap };
    return base;
  }).map((clause) => ({ ...clause, severity: clause.status === "MET" ? undefined : severityOf(clause) }));

  const weighted = clauses.reduce((total, clause) => total + clause.score * clause.weight, 0);
  const weightTotal = clauses.reduce((total, clause) => total + clause.weight, 0);
  const score = Math.round(weighted / weightTotal);
  const findings = clauses.filter((clause) => clause.status !== "MET");
  const manualHours = Math.round((analysis.requirements.length * 0.35 + analysis.tests.length * 0.12) * 10) / 10;

  return {
    standard,
    score,
    grade: gradeOf(score),
    verdict: verdicts[gradeOf(score)],
    assessedAt: new Date().toISOString(),
    clauses,
    findings,
    majors: findings.filter((clause) => clause.severity === "Major").length,
    minors: findings.filter((clause) => clause.severity === "Minor").length,
    observations: findings.filter((clause) => clause.severity === "Observation").length,
    manualHours,
    consultantValue: Math.round(manualHours * ratePerHour),
    sourceLines: context.sourceLines,
  };
}

export function standardById(id: StandardId): ComplianceStandard {
  return COMPLIANCE_STANDARDS.find((standard) => standard.id === id) ?? COMPLIANCE_STANDARDS[0];
}

function clauseForRequirement(requirement: Requirement, clauseIds: string[]): string {
  const [qualityClause, primaryClause, rigorClause] = clauseIds;
  if (hazardPattern.test(requirement.statement)) return primaryClause ?? clauseIds[0];
  if (requirement.priority === "Critical") return rigorClause ?? clauseIds[0];
  if (requirement.flags.length) return qualityClause ?? clauseIds[0];
  return primaryClause ?? clauseIds[0];
}

export function traceabilityRows(analysis: AnalysisResult, readiness: AuditReadiness): TraceRow[] {
  const clauseIds = readiness.clauses.map((clause) => clause.id);
  const testIdsByRequirement = new Map<string, { ids: string[]; types: Set<TestType> }>();
  for (const test of analysis.tests) {
    const entry = testIdsByRequirement.get(test.requirementId) ?? { ids: [], types: new Set<TestType>() };
    entry.ids.push(test.id);
    entry.types.add(test.type);
    testIdsByRequirement.set(test.requirementId, entry);
  }

  return analysis.requirements.map((requirement) => {
    const entry = testIdsByRequirement.get(requirement.id);
    const types = entry ? Array.from(entry.types) : [];
    const verification = types.includes("Error") && types.includes("Boundary")
      ? "Test + analysis"
      : types.length > 1 ? "Test (multiple methods)" : types.length ? "Test" : "None";
    const status: ClauseStatus = !entry ? "GAP" : requirement.flags.length ? "PARTIAL" : "MET";
    return {
      requirementId: requirement.id,
      requirement: requirement.statement,
      module: requirement.module,
      priority: requirement.priority,
      clause: clauseForRequirement(requirement, clauseIds),
      verification,
      testIds: entry?.ids ?? [],
      status,
      gap: !entry ? "No linked verification" : requirement.flags.join("; ") || "None",
    };
  });
}

function escapeCsv(value: unknown) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

export function auditMatrixCsv(rows: TraceRow[]): string {
  const headers = ["Requirement ID", "Requirement statement", "Module", "Priority", "Clause", "Verification method", "Linked test IDs", "Evidence status", "Gap"];
  const body = rows.map((row) => [row.requirementId, row.requirement, row.module, row.priority, row.clause, row.verification, row.testIds.join(" | "), row.status, row.gap]);
  return [headers, ...body].map((row) => row.map(escapeCsv).join(",")).join("\r\n");
}

export function auditPackMarkdown(readiness: AuditReadiness, rows: TraceRow[], sourceLabel: string): string {
  const line = (value: string) => `${value}\n`;
  const out: string[] = [];
  out.push(line(`# TraceForge audit readiness pack`));
  out.push(line(`**Standard:** ${readiness.standard.name}`));
  out.push(line(`**Source document:** ${sourceLabel}`));
  out.push(line(`**Assessed:** ${readiness.assessedAt}`));
  out.push(line(`**Readiness score:** ${readiness.score}/100 (grade ${readiness.grade})`));
  out.push(line(`**Findings:** ${readiness.majors} major · ${readiness.minors} minor · ${readiness.observations} observations`));
  out.push(line(""));
  out.push(line(`## Verdict`));
  out.push(line(readiness.verdict));
  out.push(line(""));
  out.push(line(`## Clause assessment`));
  out.push(line(""));
  out.push(line("| Clause | Status | Score | Evidence | Open gap |"));
  out.push(line("| --- | --- | --- | --- | --- |"));
  for (const clause of readiness.clauses) {
    out.push(line(`| ${clause.id} — ${clause.title} | ${clause.status} | ${clause.score} | ${clause.evidence} | ${clause.gap ?? "None"} |`));
  }
  out.push(line(""));
  out.push(line(`## Findings and remediation`));
  if (!readiness.findings.length) out.push(line("No open findings at assessment time."));
  for (const clause of readiness.findings) {
    out.push(line(""));
    out.push(line(`### ${clause.severity} — ${clause.id}`));
    out.push(line(`**Requirement:** ${clause.demand}`));
    out.push(line(`**Observation:** ${clause.gap ?? clause.evidence}`));
    out.push(line(`**Remediation:** ${clause.remedy}`));
  }
  out.push(line(""));
  out.push(line(`## Bidirectional traceability matrix`));
  out.push(line(""));
  out.push(line("| Requirement | Clause | Verification | Test IDs | Status |"));
  out.push(line("| --- | --- | --- | --- | --- |"));
  for (const row of rows) out.push(line(`| ${row.requirementId} | ${row.clause} | ${row.verification} | ${row.testIds.join(", ") || "—"} | ${row.status} |`));
  out.push(line(""));
  out.push(line(`## Statement of coverage`));
  out.push(line(`${rows.length} requirements were extracted from the submitted specification and assessed against ${readiness.standard.clauses.length} clauses of ${readiness.standard.short}. ${readiness.clauses.filter((clause) => clause.status === "MET").length} clauses are MET, ${readiness.findings.length} carry findings. Manual-hours equivalent for reproducing this matrix by hand: ${readiness.manualHours}h at ${ratePerHour}/h.`));
  out.push(line(""));
  out.push(line(`## Sign-off`));
  out.push(line("| Role | Name | Date | Signature |"));
  out.push(line("| --- | --- | --- | --- |"));
  out.push(line("| Software owner | | | |"));
  out.push(line("| QA / verification | | | |"));
  out.push(line("| Regulatory / quality | | | |"));
  out.push(line(""));
  out.push(line(`Generated by TraceForge. Deterministic clause scoring from the submitted document only — no model inference, no external data transfer.`));
  return out.join("");
}

export type FindingSummary = { id: string; severity: FindingSeverity; clause: string; observation: string; remedy: string };

export function findingSummaries(readiness: AuditReadiness): FindingSummary[] {
  return readiness.findings.map((clause) => ({
    id: clause.id,
    severity: clause.severity ?? "Observation",
    clause: clause.title,
    observation: clause.gap ?? clause.evidence,
    remedy: clause.remedy,
  }));
}
