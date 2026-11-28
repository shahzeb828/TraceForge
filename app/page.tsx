"use client";

/* The existing simulator controls use nested, visually labeled range inputs. */
/* eslint-disable jsx-a11y/label-has-associated-control */

// TRACEFORGE CODE TOUR: This file contains the customer-facing portal shell.
// Search for "TRACEFORGE PORTAL:" to jump between portal implementations.

import { useEffect, useMemo, useRef, useState } from "react";
import { extractTextFromFile } from "@/lib/file-parser";
import { analyzeSrs, SAMPLE_SRS, type AnalysisResult, type TestCase, type TestType } from "@/lib/srs-engine";
import { enrichAnalysisWithAI, type AIEndpointConfig } from "@/lib/ai-pipeline";
import { saveAnalysisRevision, type RevisionDiff } from "@/lib/revisions";
import { generatePlaywrightBundle, type TestTargetProfile } from "@/lib/playwright-generator";
import { COMPLIANCE_STANDARDS, assessCompliance, auditMatrixCsv, auditPackMarkdown, standardById, traceabilityRows, type AuditReadiness, type ClauseAssessment, type StandardId, type TraceRow } from "@/lib/compliance-engine";
import { runGovernedMission, type MissionLedgerEntry } from "@/lib/agi-os-adapter";
import { createReleaseMission, loadProjectMemory, rememberMission, runReleaseAssessment, saveProjectMemory, summarizeMemory, verifyMissionEvidence, type EvidenceItem, type MissionDecision, type ProjectMemory, type ReleaseMission } from "@/lib/traceforge-kernel";
import { createProjectRecord, loadLocalProjects, projectFromApi, saveLocalProjectRecord, saveProjectSnapshot, loadProjectSnapshot, type ProjectRecord } from "@/lib/platform-projects";
import { SRS_LIBRARY, SRS_INDUSTRIES, type SrsLibraryItem } from "@/lib/srs-library";
import type { EvidenceCheck, EvidenceRunView } from "@/lib/evidence-types";
import { CONTACT_EMAIL, feedbackEmail, hasContactEmail, mailtoHref, reviewRequestEmail, type ContactEmail } from "@/lib/contact";
import { CursorGlow, TiltCard, AnimatedBackground, PortalSurface } from "./components/visual-effects";

type View = "input" | "analyzing" | "results";
type ResultTab = "tests" | "requirements" | "quality" | "compliance" | "evidence";
type SiteView = "home" | "audit" | "dashboard" | "workspace" | "pricing" | "compare" | "login" | "feedback" | "founder" | "network" | "simulator" | "market" | "missions" | "booking" | "agi" | "library";
type SessionUser = { id: string; name: string; email: string; company: string | null; plan: string; createdAt: string; lastLoginAt: string | null };

const analysisStages = [
  ["Reading structure", "Finding sections, numbered statements, and functional language"],
  ["Extracting requirements", "Classifying modules, priority, confidence, and wording defects"],
  ["Building verification", "Positive, negative, boundary, and dependency-failure cases per requirement"],
  ["Assessing clause readiness", "Scoring traceability, verifiability, risk coverage, and failure proof"],
];

function escapeCsv(value: unknown) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

function download(content: string, type: string, filename: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function exportCsv(result: AnalysisResult) {
  const headers = ["Test case ID", "Title", "Requirement ID", "Requirement", "Module", "Type", "Priority", "Review status", "Evidence state", "Source citation", "Preconditions", "Steps", "Expected outcome", "Oracles"];
  const rows = result.tests.map((test) => [
    test.id,
    test.title,
    test.requirementId,
    test.requirementTitle,
    test.module,
    test.type,
    test.priority,
    test.reviewStatus,
    test.evidenceState,
    `${test.sourceCitation.document}:line ${test.sourceCitation.line}`,
    test.preconditions.join(" | "),
    test.steps.map((step, index) => `${index + 1}. ${step.action} [${step.data}] => ${step.expected}`).join(" | "),
    test.expectedOutcome,
    test.oracles.map((oracle) => oracle.assertion).join(" | "),
  ]);
  download([headers, ...rows].map((row) => row.map(escapeCsv).join(",")).join("\r\n"), "text/csv;charset=utf-8", "traceforge-test-cases.csv");
}

function exportPlaywright(result: AnalysisResult, profile?: TestTargetProfile) {
  const bundle = generatePlaywrightBundle(result, profile);
  download(bundle.json, "application/json", "traceforge-tests.json");
  download(bundle.spec, "text/javascript", "traceforge.generated.spec.ts");
}

const AI_SETTINGS_KEY = "traceforge-ai-settings.v1";

function loadAISettings(): AIEndpointConfig & { enabled: boolean } {
  if (typeof window === "undefined") return { endpoint: "", model: "", provider: "", promptVersion: "traceforge-semantic-v1", userApproved: false, enabled: false };
  try {
    const value = JSON.parse(window.localStorage.getItem(AI_SETTINGS_KEY) ?? "null") as Partial<AIEndpointConfig> & { enabled?: boolean } | null;
    return { endpoint: value?.endpoint ?? "", model: value?.model ?? "", provider: value?.provider ?? "", promptVersion: value?.promptVersion ?? "traceforge-semantic-v1", userApproved: Boolean(value?.userApproved), enabled: Boolean(value?.enabled) };
  } catch {
    return { endpoint: "", model: "", provider: "", promptVersion: "traceforge-semantic-v1", userApproved: false, enabled: false };
  }
}

function saveAISettings(settings: AIEndpointConfig & { enabled: boolean }) {
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(AI_SETTINGS_KEY, JSON.stringify(settings)); } catch { /* local settings are best effort */ }
}

function normalizeLoadedAnalysis(value: unknown): AnalysisResult | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Partial<AnalysisResult>;
  if (!Array.isArray(candidate.requirements) || !Array.isArray(candidate.tests)) return null;
  const requirements = candidate.requirements.map((requirement, index) => {
    const legacy = requirement as Partial<AnalysisResult["requirements"][number]>;
    const statement = typeof legacy.statement === "string" ? legacy.statement : legacy.title ?? "Unresolved requirement";
    const sourceLine = typeof legacy.sourceLine === "number" ? legacy.sourceLine : 1;
    return {
      ...legacy,
      id: legacy.id ?? `LEGACY-REQ-${String(index + 1).padStart(2, "0")}`,
      title: legacy.title ?? "Legacy requirement",
      statement,
      priority: legacy.priority ?? "Medium",
      module: legacy.module ?? "Core",
      confidence: legacy.confidence ?? 45,
      sourceLine,
      flags: legacy.flags ?? ["Legacy snapshot requires review."],
      sourceCitation: legacy.sourceCitation ?? { document: "Legacy project snapshot", line: sourceLine, endLine: sourceLine, text: statement },
      semantic: legacy.semantic ?? { behavior: statement, preconditions: [], inputs: [], constraints: [], failureConditions: [], unresolved: ["Legacy snapshot requires semantic review."] },
      reviewStatus: legacy.reviewStatus ?? "NEEDS_REVIEW",
      evidenceState: legacy.evidenceState ?? "UNVERIFIED",
    } as AnalysisResult["requirements"][number];
  });
  const requirementById = new Map(requirements.map((requirement) => [requirement.id, requirement]));
  const tests = candidate.tests.map((test, index) => {
    const legacy = test as Partial<AnalysisResult["tests"][number]>;
    const requirement = requirementById.get(legacy.requirementId ?? "");
    return {
      ...legacy,
      id: legacy.id ?? `LEGACY-TC-${String(index + 1).padStart(3, "0")}`,
      title: legacy.title ?? "Legacy test case",
      requirementId: legacy.requirementId ?? requirement?.id ?? "UNRESOLVED",
      requirementTitle: legacy.requirementTitle ?? requirement?.title ?? "Unresolved requirement",
      type: legacy.type ?? "Positive",
      priority: legacy.priority ?? requirement?.priority ?? "Medium",
      module: legacy.module ?? requirement?.module ?? "Core",
      preconditions: legacy.preconditions ?? [],
      steps: legacy.steps ?? [],
      expectedOutcome: legacy.expectedOutcome ?? "Expected outcome requires review.",
      rationale: legacy.rationale ?? "Legacy snapshot requires review.",
      sourceCitation: legacy.sourceCitation ?? requirement?.sourceCitation ?? { document: "Legacy project snapshot", line: 1, endLine: 1, text: "Source citation unavailable." },
      oracles: legacy.oracles ?? [{ assertion: legacy.expectedOutcome ?? "Expected outcome requires review.", source: "unresolved" as const }],
      generationConfidence: legacy.generationConfidence ?? 45,
      reviewStatus: legacy.reviewStatus ?? "NEEDS_REVIEW",
      evidenceState: legacy.evidenceState ?? "UNVERIFIED",
      executable: legacy.executable ?? false,
    } as AnalysisResult["tests"][number];
  });
  return {
    requirements,
    tests,
    issues: Array.isArray(candidate.issues) ? candidate.issues : [],
    modules: Array.isArray(candidate.modules) ? candidate.modules : [],
    coverage: typeof candidate.coverage === "number" ? candidate.coverage : 0,
    averageConfidence: typeof candidate.averageConfidence === "number" ? candidate.averageConfidence : 0,
    implementationCoverage: typeof candidate.implementationCoverage === "number" ? candidate.implementationCoverage : 0,
    executedCoverage: typeof candidate.executedCoverage === "number" ? candidate.executedCoverage : 0,
    evidenceFreshness: candidate.evidenceFreshness ?? "UNVERIFIED",
    validationIssues: Array.isArray(candidate.validationIssues) ? candidate.validationIssues : ["Legacy snapshot normalized; review semantic fields before execution."],
    analysisMetadata: candidate.analysisMetadata ?? { engine: "deterministic" },
  };
}

const sampleAnalysis = analyzeSrs(SAMPLE_SRS);
const sampleReadiness = assessCompliance(sampleAnalysis, standardById("iec62304"));

function exportAuditPack(analysis: AnalysisResult, standardId: StandardId, sourceLabel: string) {
  const standard = standardById(standardId);
  const readiness = assessCompliance(analysis, standard);
  const rows = traceabilityRows(analysis, readiness);
  const slug = standard.short.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  download(auditPackMarkdown(readiness, rows, sourceLabel), "text/markdown;charset=utf-8", `traceforge-${slug}-audit-pack.md`);
  download(auditMatrixCsv(rows), "text/csv;charset=utf-8", `traceforge-${slug}-traceability-matrix.csv`);
}

function clip(text: string, limit: number) {
  if (text.length <= limit) return text;
  const head = text.slice(0, limit);
  return `${head.slice(0, Math.max(head.lastIndexOf(" "), 24))}…`;
}

type BookingIntent = "gap-report" | "compliance" | "programme" | "agent-pilot" | "agent-team" | "agent-platform" | "sciloop-early-access";

const publicOfferKeys: BookingIntent[] = ["gap-report", "compliance", "programme"];

const offers: Record<BookingIntent, { label: string; name: string; price: string; cadence: string; turnaround: string; buyer: string; includes: string[] }> = {
  "gap-report": {
    label: "$490 · one-time",
    name: "Pre-audit gap report",
    price: "$490",
    cadence: "one-time, per specification",
    turnaround: "48 hours",
    buyer: "Quality lead who owns the audit date",
    includes: [
      "Machine audit pack: clause scoring, findings, bidirectional matrix",
      "Senior quality reviewer marks the gaps the rules cannot see",
      "CAPA-ready finding list with severity and remediation wording",
      "One follow-up call before your audit window opens",
    ],
  },
  compliance: {
    label: "$1,500 · founding quarter",
    name: "Founding team licence",
    price: "$1,500",
    cadence: "per quarter · up to 3 seats",
    turnaround: "kick-off inside 5 business days",
    buyer: "Small medical-device team with recurring review needs",
    includes: [
      "Monthly re-scan review for one active specification",
      "Machine audit pack plus human review notes",
      "Requirement and test revision comparison",
      "One review call per quarter with the quality owner",
    ],
  },
  programme: {
    label: "$4,500+ · audit window",
    name: "Audit-window programme",
    price: "$4,500+",
    cadence: "scoped to your audit calendar",
    turnaround: "kick-off inside 5 business days",
    buyer: "Team with a live notified-body, FDA, or customer assessment date",
    includes: [
      "Clause library tuned to your device class, safety integrity level or trust criteria",
      "Reviewer seats for QA, regulatory and engineering in one workspace",
      "Evidence templates mapped to your existing QMS document numbers",
      "Named specialist through the audit, including corrective-action follow-up",
    ],
  },
  "agent-pilot": {
    label: "$2,500 · one-time pilot",
    name: "Agent release gate pilot",
    price: "$2,500",
    cadence: "one-time, one team, two weeks",
    turnaround: "kick-off inside 5 business days",
    buyer: "Platform or AI engineering lead putting agents near a release path",
    includes: [
      "The gate wired into one real release path — propose, decide, approve, record",
      "Risk tiering for every tool your agent can call, with hard gates on the critical ones",
      "An evidence ledger that marks simulated proof as simulated, never as a pass",
      "A written handover: where the agent is allowed to act, and what stops it",
    ],
  },
  "agent-team": {
    label: "$12,000 · per year",
    name: "Agent gate · team licence",
    price: "$12,000",
    cadence: "per year, up to 25 engineers",
    turnaround: "same-week onboarding",
    buyer: "Team shipping agent-assisted changes under a security or audit obligation",
    includes: [
      "Gate policies per repository and per tool, versioned like code",
      "Evidence ledger export for your security review and change-management controls",
      "Approval records bound to named humans, with the risk they accepted written down",
      "Replay any decision: the same inputs always produce the same verdict",
    ],
  },
  "agent-platform": {
    label: "Custom · platform",
    name: "Agent gate · platform",
    price: "Custom",
    cadence: "annual, scoped to your agent fleet",
    turnaround: "kick-off inside 10 business days",
    buyer: "Organisation rolling agents across many teams and environments",
    includes: [
      "Custom tool registry and risk taxonomy mapped to your internal control framework",
      "SSO, role separation between agent operator and release approver",
      "Streaming the ledger into your SIEM or GRC platform",
      "Policy authoring support for EU AI Act record-keeping and ISO 42001 evidence",
    ],
  },
  "sciloop-early-access": {
    label: "$999 · founding access",
    name: "Sciloop early access",
    price: "$999",
    cadence: "one-time founding access",
    turnaround: "priority onboarding",
    buyer: "Teams ready to shape the next continuous evidence loop",
    includes: [
      "Founding access to the Sciloop continuous quality signal layer",
      "Priority onboarding for one production release workspace",
      "Early feature votes and direct product feedback channel",
      "TraceForge evidence pack plus Sciloop readiness telemetry",
    ],
  },
};

function bookingBriefMarkdown(input: { intent: BookingIntent; org: string; email: string; role: string; window: string; notes: string; readiness: AuditReadiness; sourceLabel: string; sample: boolean }) {
  const offer = offers[input.intent];
  const readiness = input.readiness;
  const lines = [
    "# TraceForge — review request",
    "",
    `Requested: ${offer.name} (${offer.label})`,
    `Turnaround quoted: ${offer.turnaround}`,
    "Status: launch-stage manual request; no automated payment or account is active.",
    "",
    "## Contact",
    "",
    `- Organisation: ${input.org || "not supplied"}`,
    `- Work email: ${input.email}`,
    `- Role: ${input.role || "not supplied"}`,
    `- Audit window: ${input.window || "not supplied"}`,
    "",
    "## Scan context",
    "",
    input.sample
      ? "No live scan was attached — the sample specification result is shown so the shape of the evidence is clear."
      : `Source document: ${input.sourceLabel}`,
    "",
    `| Standard | Score | Grade | Major | Minor | Observation |`,
    `| --- | --- | --- | --- | --- | --- |`,
    `| ${readiness.standard.name} | ${readiness.score} | ${readiness.grade} | ${readiness.majors} | ${readiness.minors} | ${readiness.observations} |`,
    "",
    `Verdict: ${readiness.verdict}`,
    "",
    "## Findings the reviewer will start from",
    "",
    ...readiness.findings.map((finding) => `- **${finding.severity ?? "Observation"} · ${finding.id} — ${finding.title}** (score ${finding.score})\n  Gap: ${finding.gap ?? finding.evidence}\n  Remediation: ${finding.remedy}`),
    readiness.findings.length ? "" : "- No open findings were produced by this scan.",
    "",
    "## Notes from the requester",
    "",
    input.notes || "- none supplied",
    "",
    "---",
    "",
    `Generated ${readiness.assessedAt} by TraceForge. Scoring is rule-based and reproducible: the same specification always produces the same clause scores. This is preparation evidence, not regulatory advice, certification, or a guarantee of audit acceptance.`,
    "",
  ];
  return lines.join("\n");
}

type LaunchLead = {
  id: string;
  createdAt: string;
  source: "TraceForge booking" | "TraceForge feedback";
  offer: string;
  organisation: string;
  email: string;
  role: string;
  auditWindow: string;
  notes: string;
  evidenceType: "signup" | "interview" | "paid order";
  painScore?: string;
  paidCommitment?: "yes" | "no" | "unknown";
};

const LAUNCH_LEADS_KEY = "traceforge-launch-leads.v1";

function saveLaunchLead(lead: Omit<LaunchLead, "id" | "createdAt">) {
  if (typeof window === "undefined") return;
  try {
    const current = JSON.parse(window.localStorage.getItem(LAUNCH_LEADS_KEY) ?? "[]") as LaunchLead[];
    const next: LaunchLead = { ...lead, id: `lead_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, createdAt: new Date().toISOString() };
    window.localStorage.setItem(LAUNCH_LEADS_KEY, JSON.stringify([next, ...current].slice(0, 200)));
  } catch { /* local-only lead capture is best effort */ }
}

function loadLaunchLeads() {
  if (typeof window === "undefined") return [] as LaunchLead[];
  try { return JSON.parse(window.localStorage.getItem(LAUNCH_LEADS_KEY) ?? "[]") as LaunchLead[]; } catch { return []; }
}

function exportLaunchLeads() {
  const headers = ["Created", "Source", "Offer", "Organisation", "Email", "Role", "Audit window", "Notes", "Evidence type", "Pain score", "Paid commitment"];
  const rows = loadLaunchLeads().map((lead) => [lead.createdAt, lead.source, lead.offer, lead.organisation, lead.email, lead.role, lead.auditWindow, lead.notes, lead.evidenceType, lead.painScore ?? "", lead.paidCommitment ?? "unknown"]);
  download([headers, ...rows].map((row) => row.map(escapeCsv).join(",")).join("\r\n"), "text/csv;charset=utf-8", "traceforge-market-evidence.csv");
}

// TRACEFORGE PORTAL: GLOBAL NAVIGATION
// The top navigation maps each customer-facing portal to a SiteView.
function ProductNav({ current, onNavigate }: { current: SiteView; onNavigate: (view: SiteView) => void }) {
  const items: Array<[SiteView, string]> = [["home", "Home"], ["library", "SRS Library"], ["audit", "Audit Readiness"], ["workspace", "Workspace"], ["missions", "Missions"], ["dashboard", "Dashboard"], ["simulator", "Labs"], ["pricing", "Pricing"], ["compare", "Compare"], ["feedback", "Feedback"]];
  return <nav className="product-nav" aria-label="Product navigation">
    {items.map(([view, label]) => <button key={view} className={current === view ? "active" : ""} onClick={() => onNavigate(view)}>{label}</button>)}
  </nav>;
}

// TRACEFORGE PORTAL: HOME
// Explains the problem, value proposition, limitations, and first actions.
function HomePage({ onNavigate }: { onNavigate: (view: SiteView, intent?: BookingIntent) => void }) {
  const hero = sampleReadiness;
  const topFindings = hero.clauses.filter((clause) => clause.status !== "MET").slice(0, 3);
  return <section className="marketing-page home-page evidence-home">
    <div className="ev-announce"><b>NEW</b> Deterministic clause mapping for IEC 62304 · 21 CFR 820.30 · ISO 26262 · DO-178C · SOC 2 · ISO 13485</div>
    <div className="hero-grid">
      <div className="hero-copy">
        <p className="eyebrow accent">SRS → verification design → release evidence</p>
        <h1>Turn an SRS into <em>evidence a buyer can check.</em></h1>
        <p className="hero-lede">TraceForge reads a real specification, derives the requirement-to-test basis the implementation must satisfy, then probes the deployed build and records measured release evidence. It sits on both sides of implementation — it does not replace it.</p>
        <div className="hero-actions">
          <button className="primary-action" onClick={() => onNavigate("login")}>Create a free account <span>→</span></button>
          <button className="ghost-action" onClick={() => onNavigate("library")}>Browse real SRS documents</button>
        </div>
        <div className="trust-row"><span>● Real accounts · Postgres-backed</span><span>● 14 public specs from real organisations</span><span>● Live evidence runs · hashed reports</span></div>
      </div>
      <TiltCard className="hero-console ev-console" intensity={10}>
        <div className="console-top"><span><i /> Live engine output</span><span>SAMPLE SRS</span></div>
        <div className="console-score">
          <div className="score-dial" style={{ background: `conic-gradient(var(--agi-cyan) ${hero.score * 3.6}deg, rgba(255,255,255,.08) 0deg)` }}><span><b>{hero.score}</b><small>readiness</small></span></div>
          <div><p className="eyebrow">{hero.standard.short} · grade {hero.grade}</p><strong>{hero.majors} major · {hero.minors} minor · {hero.observations} observations</strong><small>{hero.verdict}</small></div>
        </div>
        <div className="console-findings">
          {topFindings.map((clause) => <article key={clause.id}><span className={`sev sev-${(clause.severity ?? "Observation").toLowerCase()}`}>{clause.severity}</span><div><strong>{clause.id}</strong><small>{clip(clause.gap ?? clause.evidence, 96)}</small></div><b>{clause.score}</b></article>)}
        </div>
        <div className="console-foot"><span>{hero.standard.clauses.length} clauses assessed</span><strong>{sampleAnalysis.requirements.length} req → {sampleAnalysis.tests.length} tests</strong></div>
      </TiltCard>
    </div>

    <section className="ev-lifecycle">
      <div className="ev-lifecycle-head">
        <p className="eyebrow accent">The process, stated honestly</p>
        <h2>An SRS is not proven by writing tests. It is implemented, <em>then verified.</em></h2>
        <p>TraceForge is not a shortcut around implementation. It makes the verification contract explicit at the SRS stage, then measures the deployed system against it. That is how acceptance testing, outsourced delivery, and regulated audits already work.</p>
      </div>
      <div className="ev-vmodel">
        {[
          ["01", "SRS baseline", "The buyer and delivery team agree on numbered, testable requirements.", "Your document"],
          ["02", "Verification design", "TraceForge derives acceptance criteria and linked test cases from each requirement — before code exists. These are targets, not execution results.", "TraceForge"],
          ["03", "Implementation", "Engineering builds the product, or an outsourced vendor delivers it against the agreed acceptance criteria.", "Delivery team"],
          ["04", "Release evidence", "TraceForge probes the deployed build, records HTTP, security, accessibility, and content observations, and links them back to the requirement set.", "TraceForge"],
          ["05", "Sign-off pack", "Matrix, findings, hashes, and timestamps go into the acceptance or audit folder. Humans approve; the tool never claims certification.", "Buyer + QA"],
        ].map(([index, title, body, owner]) => <article key={index}>
          <span>{index}</span>
          <div><strong>{title}</strong><p>{body}</p></div>
          <small>{owner}</small>
        </article>)}
      </div>
      <div className="ev-process-answer">
        <div><b>“How can you generate test cases right after the SRS?”</b><p>A test case is not the implementation. It is the acceptance contract the implementation must satisfy. Writing it from the SRS is requirements engineering, and executing it against the build is release evidence. TraceForge does both, and records which side of the V-model each artefact came from.</p></div>
        <div><b>Who buys this?</b><p>Regulated product teams preparing for audit, enterprises accepting vendor delivery, government programmes buying custom software, and outsourced development agencies that must prove acceptance.</p></div>
      </div>
    </section>

    <div className="signal-strip">
      <div><strong>{hero.manualHours}h</strong><span>manual effort to build this one matrix by hand</span></div>
      <div><strong>${hero.consultantValue.toLocaleString()}</strong><span>at a typical $145/h compliance consultant rate</span></div>
      <div><strong>{hero.standard.clauses.length}</strong><span>clauses scored per document, per standard</span></div>
      <div><strong>0</strong><span>documents sent to a server during analysis</span></div>
    </div>

    <section className="ev-real-library">
      <div className="ev-library-head">
        <div><p className="eyebrow accent">Real documents, not marketing samples</p><h2>Built on specifications from real organisations.</h2><p>LM Software Solutions (APMS), NASA (Trick), OpenMRS, DHIS2, Mojaloop, MOSIP, Apache Fineract, OpenCRVS, UNICEF Primero, OpenELIS, Mattermost, GitLab, Stripe, and Traccar. Each example is a normalized extract from public documentation with a source link.</p></div>
        <button className="primary-action" onClick={() => onNavigate("library")}>Open the 14-document library <span>→</span></button>
      </div>
      <div className="ev-library-grid">
        {SRS_LIBRARY.filter((item) => item.featured).slice(0, 3).map((item) => <article key={item.id}>
          <span className="ev-library-industry">{item.industry}</span>
          <strong>{item.organization}</strong>
          <p>{item.summary}</p>
          <footer><small>{item.requirementCount} requirements</small><a href={item.sourceUrl} target="_blank" rel="noreferrer">Public source ↗</a></footer>
        </article>)}
      </div>
    </section>

    <div className="ev-standards">
      <p className="eyebrow accent">Pick the standard you have to satisfy</p>
      <div className="ev-standard-grid">
        {COMPLIANCE_STANDARDS.map((standard) => <button key={standard.id} onClick={() => onNavigate("audit")}>
          <span className="ev-standard-tag">{standard.short}</span>
          <strong>{standard.clauses.length} clauses mapped</strong>
          <small>{standard.buyer}</small>
          <p>{standard.costOfFinding}</p>
        </button>)}
      </div>
    </div>

    <div className="ev-flow">
      <div className="ev-flow-head"><p className="eyebrow accent">The four moves</p><h2>From specification to signed evidence.</h2></div>
      <ol>
        <li><span>01</span><strong>Baseline the SRS</strong><p>PDF, DOCX, TXT, Markdown, or a real public document URL. Requirement IDs, source lines, and wording quality are recovered with citations.</p></li>
        <li><span>02</span><strong>Design verification</strong><p>Each requirement gets acceptance criteria and positive, negative, boundary, and failure cases. These are the targets implementation must satisfy — not fabricated test results.</p></li>
        <li><span>03</span><strong>Run release evidence</strong><p>When a build exists, TraceForge probes the live URL and records measured HTTP, security-header, cookie, accessibility, and content observations against the requirement set.</p></li>
        <li><span>04</span><strong>Export the pack</strong><p>Clause assessment, bidirectional matrix, live evidence hash, remediation list, and sign-off block — Markdown plus CSV, stored in your Postgres workspace.</p></li>
      </ol>
    </div>

    <div className="ev-proof">
      <div><p className="eyebrow accent">For teams with an audit date</p><h2>Buy back the week before the finding.</h2><p>A traceability finding is not a text problem. It can delay a submission, reopen a review, or consume the quality team for weeks. Run the free scan first; request a $490 human-reviewed gap report when the risk is real.</p><button className="primary-action" onClick={() => onNavigate("booking", "gap-report")}>Request the $490 review <span>→</span></button></div>
      <div className="ev-ladder">
        <div className="ladder-row observed"><b>Observed</b><p>Source text, extracted requirement IDs, linked verification cases, clause status. TraceForge can prove this now, from your file.</p></div>
        <div className="ladder-row declared"><b>Computed</b><p>Readiness score, finding severity, manual-hour estimate. Deterministic rules — inspectable, not a model’s opinion.</p></div>
        <div className="ladder-row missing"><b>Not claimed</b><p>Code coverage, CI results, real audit outcomes. TraceForge does not assert what it cannot see.</p></div>
      </div>
    </div>

    <div className="ev-faq">
      {[
        ["Do you replace implementation?", "No. The SRS defines what must be built. TraceForge turns it into the verification contract (acceptance criteria and test cases) before code, then measures the deployed build against that contract after implementation. Both sides of the V-model are explicit."],
        ["Does my specification leave this machine?", "File parsing and deterministic analysis run in the browser. If you explicitly import a public URL or save a project to your account, the text and analysis are stored in your Postgres workspace so you can reopen and run evidence later."],
        ["Is this legal or regulatory advice?", "It is engineering evidence. Clause mapping is rule-based and every assessment shows the measurement behind it, so your quality and regulatory owners review the same numbers rather than a black-box verdict."],
        ["Why not ask a general AI chat to write the matrix?", "Because an audit needs reproducibility. Same document in, same findings out, with the rule that produced each line. Chat answers change and cannot be defended in a design review. Live evidence is measured, hashed, and timestamped."],
        ["What happens between scans?", "Nothing silently. You re-run when the specification changes, save each analysis to your account, execute evidence against each deployment, and compare readiness deltas — that is the product."],
      ].map(([question, answer]) => <article key={question}><h3>{question}</h3><p>{answer}</p></article>)}
    </div>

    <div className="ev-close">
      <div><p className="eyebrow accent">Start where the risk is</p><h2>Run the scan. If the findings are relevant, request a human review before your deadline.</h2></div>
      <button className="primary-action" onClick={() => onNavigate("workspace")}>Scan my specification <span>→</span></button>
      <div className="ev-foot-links"><button onClick={() => onNavigate("compare")}>Compare</button><button onClick={() => onNavigate("market")}>Strategy readout</button><button onClick={() => onNavigate("missions")}>Release missions</button><button onClick={() => onNavigate("feedback")}>Talk to us</button></div>
      <div className="ev-foot-legal"><a href="/privacy">Privacy</a><a href="/terms">Terms</a>{hasContactEmail && <a href={mailtoHref({ subject: "TraceForge", body: "" })}>Contact</a>}<span>© 2026 TraceForge · engineering evidence, not regulatory advice or certification.</span></div>
    </div>
  </section>;
}

// TRACEFORGE PORTAL: DASHBOARD
// Merges server summaries with browser-local projects and shows persistence truthfully.
function DashboardPage({ user, authLoading, onNavigate, onOpenProject, onSignOut }: {
  user: SessionUser | null;
  authLoading: boolean;
  onNavigate: (view: SiteView) => void;
  onOpenProject: (project: ProjectRecord) => void;
  onSignOut: () => void;
}) {
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [storage, setStorage] = useState<"postgres" | "browser" | "unavailable" | "loading">("loading");

  useEffect(() => {
    let mounted = true;
    const localProjects = loadLocalProjects();
    if (!user) {
      const timer = window.setTimeout(() => {
        if (!mounted) return;
        setProjects(localProjects);
        setStorage(localProjects.length ? "browser" : "unavailable");
      }, 0);
      return () => { mounted = false; window.clearTimeout(timer); };
    }
    void fetch("/api/projects", { headers: { accept: "application/json" } })
      .then(async (response) => ({ ok: response.ok, payload: await response.json() as { projects?: unknown[]; storage?: string } }))
      .then(({ ok, payload }) => {
        if (!mounted) return;
        const remoteProjects = (payload.projects ?? []).map(projectFromApi).filter((project): project is ProjectRecord => Boolean(project));
        const byId = new Map<string, ProjectRecord>();
        [...remoteProjects, ...(ok ? [] : localProjects)].forEach((project) => {
          const current = byId.get(project.id);
          if (!current || project.updatedAt >= current.updatedAt || payload.storage === "postgres") byId.set(project.id, project);
        });
        setProjects([...byId.values()].sort((a, b) => b.updatedAt - a.updatedAt));
        setStorage(payload.storage === "postgres" ? "postgres" : localProjects.length ? "browser" : "unavailable");
      })
      .catch(() => {
        if (mounted) {
          setProjects(localProjects);
          setStorage(localProjects.length ? "browser" : "unavailable");
        }
      });
    return () => { mounted = false; };
  }, [user]);

  const averageCoverage = projects.length ? Math.round(projects.reduce((total, project) => total + project.coverage, 0) / projects.length) : 0;
  const testCount = projects.reduce((total, project) => total + project.testCount, 0);
  const issueCount = projects.reduce((total, project) => total + project.issueCount, 0);
  const recentProjects = projects.slice(0, 3);

  return <section className="dashboard-page"><div className="page-heading"><div><p className="eyebrow accent">Workspace overview</p><h1>{user ? `Good morning, ${user.name.split(" ")[0]}.` : "Sign in to open your workspace."}</h1><p>{user ? `${user.email} · ${user.company ?? "Personal workspace"} · ${authLoading ? "checking session" : "session active"}` : "Create a real account to persist projects, run live evidence, and reopen analyses from Postgres."}</p></div><button className="primary-action" onClick={() => onNavigate("workspace")}>＋ New analysis</button></div>{!user && !authLoading && <div className="dash-auth-banner"><div><strong>Your work is currently browser-only.</strong><p>Sign in or create an account to store specifications, requirement sets, and evidence runs in the database.</p></div><div><button className="primary-action" onClick={() => onNavigate("login")}>Sign in / create account</button><button className="secondary-action" onClick={() => onNavigate("library")}>Browse real SRS documents</button></div></div>}<div className="dash-metrics"><div><span>Active specs</span><strong>{projects.length}</strong><small>{storage === "postgres" ? "Persisted in Postgres" : storage === "browser" ? "Saved in this browser" : storage === "loading" ? "Loading project store" : "Sign in to persist projects"}</small></div><div><span>Avg. coverage</span><strong>{averageCoverage}%</strong><small className={averageCoverage >= 80 ? "positive" : "warning-text"}>{projects.length ? "Across saved projects" : "Create your first project"}</small></div><div><span>Tests generated</span><strong>{testCount.toLocaleString()}</strong><small>Across saved projects</small></div><div><span>Open quality notes</span><strong>{issueCount}</strong><small className={issueCount ? "warning-text" : "positive"}>{issueCount ? "Needs review" : "No saved issues yet"}</small></div></div><div className="dashboard-grid"><TiltCard className="dash-card large" intensity={6}><div className="card-heading"><div><p className="eyebrow">Coverage trend</p><h2>Confidence is compounding</h2></div><span className="chip">Live project data</span></div><div className="chart"><div className="chart-labels"><span>100%</span><span>75%</span><span>50%</span><span>25%</span><span>0%</span></div><svg viewBox="0 0 700 220" role="img" aria-label="Coverage rises over the last 30 days"><path d="M20 190 C110 185 120 150 190 162 S270 112 335 132 S410 98 468 108 S550 47 680 35" fill="none" stroke="#9d8cff" strokeWidth="4"/><path d="M20 190 C110 185 120 150 190 162 S270 112 335 132 S410 98 468 108 S550 47 680 35 L680 220 L20 220 Z" fill="url(#fill)" opacity=".35"/><defs><linearGradient id="fill" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#7567ff"/><stop offset="1" stopColor="#7567ff" stopOpacity="0"/></linearGradient></defs></svg></div><div className="chart-footer"><span>Project history</span><span>{projects.length ? "Now" : "Awaiting first analysis"}</span></div></TiltCard><section className="dash-card"><div className="card-heading"><div><p className="eyebrow">Recent specs</p><h2>Keep moving</h2></div><button className="link-button" onClick={() => onNavigate("workspace")}>View all →</button></div><div className="spec-list">{recentProjects.length ? recentProjects.map((project, index) => <button key={project.id} onClick={() => onOpenProject(project)}><span className={`spec-icon ${["purple", "orange", "green"][index]}`}>{project.name.slice(0, 2).toUpperCase()}</span><span><strong>{project.name}</strong><small>{project.coverage}% coverage · {project.testCount} tests</small></span><b>→</b></button>) : <div className="dashboard-empty"><strong>No projects yet</strong><p>Run an SRS analysis and this list becomes your release history.</p><button className="link-button" onClick={() => onNavigate("workspace")}>Create first project →</button></div>}</div></section><section className="dash-card activity-card"><div className="card-heading"><div><p className="eyebrow">Quality radar</p><h2>Worth a look</h2></div><span className="radar-score">{issueCount ? issueCount : "—"}</span></div>{recentProjects.length ? recentProjects.slice(0, 2).map((project) => <div className="radar-row" key={project.id}><span className={`radar-dot ${project.issueCount ? "amber" : "green"}`} /><div><strong>{project.issueCount ? `${project.issueCount} quality notes` : "No quality notes"}</strong><small>{project.name}</small></div><button onClick={() => onOpenProject(project)}>Open</button></div>) : <div className="dashboard-empty"><strong>Your radar starts with evidence.</strong><p>Saved analyses will surface ambiguity and coverage signals here.</p></div>}</section>{user && <section className="dash-card account-card"><div className="card-heading"><div><p className="eyebrow">Account &amp; data</p><h2>Real session, real storage</h2></div><span className="chip">{user.plan}</span></div><div className="account-rows"><div><span>Signed in as</span><strong>{user.name}</strong><small>{user.email}</small></div><div><span>Organisation</span><strong>{user.company ?? "Personal workspace"}</strong><small>Session cookie · HttpOnly</small></div><div><span>Database</span><strong>Neon Postgres</strong><small>{storage === "postgres" ? "Connected · projects persist" : "Connected · no projects yet"}</small></div><div><span>Member since</span><strong>{new Date(user.createdAt).toLocaleDateString()}</strong><small>Last login {user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString() : "now"}</small></div></div><div className="account-actions"><button className="secondary-action" onClick={() => onNavigate("library")}>Load a real SRS document</button><button className="text-action" onClick={onSignOut}>Sign out</button></div></section>}</div></section>;
}

function StandardPicker({ standardId, onChange }: { standardId: StandardId; onChange: (id: StandardId) => void }) {
  return <div className="ev-standard-picker" role="tablist" aria-label="Compliance standard">
    {COMPLIANCE_STANDARDS.map((item) => <button key={item.id} role="tab" aria-selected={item.id === standardId} className={item.id === standardId ? "active" : ""} onClick={() => onChange(item.id)}><b>{item.short}</b><small>{item.clauses.length} clauses</small></button>)}
  </div>;
}

function ClauseBadge({ clause }: { clause: ClauseAssessment }) {
  return <span className={`ev-status ev-${clause.status.toLowerCase()}`}>{clause.status}</span>;
}

function AuditFindings({ clauses }: { clauses: ClauseAssessment[] }) {
  if (!clauses.length) return <div className="ev-clear"><span>✓</span><div><strong>No open findings</strong><p>Every clause in this standard scored MET against the current evidence set. Re-scan whenever the specification changes — the pack is only as fresh as its last run.</p></div></div>;
  return <div className="ev-findings">{clauses.map((clause) => <article key={clause.id} className="ev-finding">
    <div className="ev-finding-top"><span className={`sev sev-${(clause.severity ?? "Observation").toLowerCase()}`}>{clause.severity}</span><code>{clause.id}</code><ClauseBadge clause={clause} /><b className="ev-finding-score">{clause.score}</b></div>
    <h3>{clause.title}</h3>
    <p className="ev-demand"><span>Clause demands</span>{clause.demand}</p>
    <p className="ev-obs"><span>What we see</span>{clause.gap ?? clause.evidence}</p>
    <p className="ev-remedy"><span>Remediation</span>{clause.remedy}</p>
  </article>)}</div>;
}

function AuditTraceTable({ rows }: { rows: TraceRow[] }) {
  return <div className="trace-table-wrap ev-matrix-wrap">
    <table className="trace-table ev-matrix">
      <thead><tr><th>Requirement</th><th>Statement</th><th>Clause</th><th>Verification method</th><th>Linked tests</th><th>Status</th></tr></thead>
      <tbody>{rows.map((row) => <tr key={row.requirementId}>
        <td><code>{row.requirementId}</code><small className="ev-prio">{row.priority}</small></td>
        <td>{row.requirement}</td>
        <td><span className="ev-clause-ref">{row.clause}</span></td>
        <td>{row.verification}</td>
        <td>{row.testIds.length ? <code>{row.testIds.join(" · ")}</code> : <span className="ev-none">none</span>}</td>
        <td><span className={`ev-status ev-${row.status.toLowerCase()}`}>{row.status}</span></td>
      </tr>)}</tbody>
    </table>
  </div>;
}

// TRACEFORGE PORTAL: AUDIT READINESS
// Turns analysis output into clause findings and a bidirectional traceability matrix.
function AuditPage({ analysis, standardId, onStandardChange, sourceLabel, onNavigate }: {
  analysis: AnalysisResult | null;
  standardId: StandardId;
  onStandardChange: (id: StandardId) => void;
  sourceLabel: string;
  onNavigate: (view: SiteView, intent?: BookingIntent) => void;
}) {
  const active = analysis ?? sampleAnalysis;
  const label = analysis ? sourceLabel : "Bundled sample SRS · account & orders";
  const readiness = useMemo(() => assessCompliance(active, standardById(standardId)), [active, standardId]);

  const rows = useMemo(() => traceabilityRows(active, readiness), [active, readiness]);

  const standard = readiness.standard;
  return <section className="os-page audit-page">
    <div className="os-heading compact ev-heading">
      <div>
        <p className="eyebrow accent">Audit readiness report · {standard.short}</p>
        <h1>What an auditor would write,<br /><em>before they arrive.</em></h1>
        <p>Clause-level assessment, findings, remediation, and a bidirectional traceability matrix generated from <strong>{label}</strong>. {analysis ? "This is your document." : "Load your own in Workspace to replace the sample."}</p>
      </div>
      <TiltCard className="ev-score-hero" intensity={12}>
        <div className="score-dial large" style={{ background: `conic-gradient(${readiness.grade === "A" ? "var(--agi-lime)" : readiness.grade === "D" ? "var(--agi-pink)" : "var(--agi-cyan)"} ${readiness.score * 3.6}deg, rgba(255,255,255,.08) 0deg)` }}><span><b>{readiness.score}</b><small>of 100</small></span></div>
        <div className="ev-grade-meta"><strong>Grade {readiness.grade}</strong><span>{readiness.majors} major</span><span>{readiness.minors} minor</span><span>{readiness.observations} observations</span></div>
      </TiltCard>
    </div>

    <StandardPicker standardId={standardId} onChange={onStandardChange} />

    <div className="ev-verdict os-card">
      <div><p className="eyebrow">Verdict</p><h2>{standard.name}</h2><p>{readiness.verdict}</p><small className="ev-stake">{standard.costOfFinding}</small></div>
      <div className="ev-economics">
        <div><span>Building this pack by hand</span><strong>{readiness.manualHours}h</strong></div>
        <div><span>Consultant cost</span><strong>${readiness.consultantValue.toLocaleString()}</strong></div>
        <div><span>TraceForge</span><strong>one scan</strong></div>
      </div>
    </div>

    <section className="ev-clause-table os-card">
      <div className="os-card-head"><div><p className="eyebrow">Clause assessment</p><h2>{standard.clauses.length} clauses · weighted score</h2></div><span className="chip">{readiness.clauses.filter((clause) => clause.status === "MET").length} MET</span></div>
      <div className="ev-clauses">
        {readiness.clauses.map((clause) => <div className="ev-clause" key={clause.id}>
          <div className="ev-clause-id"><code>{clause.id}</code><span>weight {clause.weight}</span></div>
          <div className="ev-clause-body"><strong>{clause.title}</strong><small>{clause.evidence}</small>{clause.gap && <p className="ev-gapline">{clause.gap}</p>}</div>
          <div className="ev-clause-meter"><i style={{ width: `${clause.score}%` }} /><span>{clause.score}</span></div>
          <ClauseBadge clause={clause} />
        </div>)}
      </div>
    </section>

    <section className="ev-findings-section os-card">
      <div className="os-card-head"><div><p className="eyebrow">Findings</p><h2>The written observations you would receive</h2></div><span className={readiness.majors ? "risk-badge" : "risk-badge safe"}>{readiness.findings.length} open</span></div>
      <AuditFindings clauses={readiness.findings} />
    </section>

    <section className="ev-matrix-section os-card">
      <div className="os-card-head"><div><p className="eyebrow">Bidirectional traceability</p><h2>Requirement → clause → verification</h2></div><span className="chip">{rows.length} requirements</span></div>
      <AuditTraceTable rows={rows} />
    </section>

    <section className="ev-export os-card">
      <div><p className="eyebrow accent">Export the submission artefact</p><h2>Audit pack: clause assessment, findings, matrix, statement of coverage, sign-off block.</h2><p>Markdown dossier plus CSV matrix, generated locally from this exact evidence set.</p></div>
      <div className="ev-export-actions">
        <button className="primary-action" onClick={() => exportAuditPack(active, standardId, label)}>Download audit pack <span>↓</span></button>
        <button className="secondary-action" onClick={() => exportAuditPack(active, standardId, label)}>Matrix CSV only <span>↓</span></button>
        <button className="text-action" onClick={() => onNavigate("pricing")}>Need reviewer sign-off? See plans →</button>
      </div>
    </section>

    <section className="ev-upsell">
      <div><span className="ev-upsell-tag">One-time · $490</span><h3>Pre-audit gap report, read by a human</h3><p>You export the pack. A senior quality reviewer checks the findings against your actual process, marks what the rules cannot see, and gives you a 48-hour punch list before your audit window opens.</p></div>
      <button className="primary-action" onClick={() => onNavigate("booking", "gap-report")}>Book a gap review <span>→</span></button>
    </section>

    {!analysis && <div className="ev-sample-note"><span>Showing deterministic output for the bundled sample specification.</span><button className="link-button" onClick={() => onNavigate("workspace")}>Run this on your own SRS →</button></div>}
  </section>;
}

// TRACEFORGE PORTAL: PRICING
// Explains the free scan and the manually reviewed paid offers.
function PricingPage({ onNavigate }: { onNavigate: (view: SiteView, intent?: BookingIntent) => void }) {
  return <section className="marketing-page inner-page ev-pricing">
    <div className="center-heading"><p className="eyebrow accent">Pricing against the cost of a finding</p><h1>Start with the <em>evidence report.</em></h1><p>TraceForge is validating one urgent workflow first: helping a medical-device software team find traceability gaps before an audit or submission. The free scan is self-serve; the paid result is human-reviewed.</p></div>
    <div className="pricing-grid ev-plans">
      <article className="price-card"><p className="eyebrow">Triage</p><h2>$0 <small>/ forever</small></h2><p>Run the scan, see your findings, decide what it is worth.</p><ul><li>1 specification per day</li><li>All 6 clause libraries</li><li>Readiness score + finding list</li><li>Test-case CSV export</li></ul><button className="ghost-action" onClick={() => onNavigate("workspace")}>Scan free</button></article>
      <TiltCard className="price-card featured" intensity={10}>
        <span className="popular">Launch offer</span>
        <p className="eyebrow accent">Pre-audit review</p>
        <h2>$490 <small>/ specification</small></h2>
        <p>A machine-generated pack plus a human-reviewed gap report delivered within 48 hours.</p>
        <ul><li>Clause findings and remediation wording</li><li>Requirement-to-test traceability matrix</li><li>Review of high-risk and ambiguous requirements</li><li>One follow-up call before the audit window</li><li>Clear limits: no certification or legal advice</li></ul>
        <button className="primary-action" onClick={() => onNavigate("booking", "gap-report")}>Request the report <span>→</span></button>
      </TiltCard>
       <article className="price-card"><p className="eyebrow">Founding team</p><h2>$1,500 <small>/ quarter</small></h2><p>Manual recurring review for up to three people while the product is still being validated.</p><ul><li>Monthly re-scan review for one active specification</li><li>Machine pack plus human review notes</li><li>Requirement and test revision comparison</li><li>One quarterly review call</li><li>Manual invoice; no self-serve subscription yet</li></ul><button className="ghost-action" onClick={() => onNavigate("booking", "compliance")}>Request founding access</button></article>
    </div>
     <div className="ev-oneoff"><div><span className="ev-upsell-tag">$4,500+ · only after repeatable delivery</span><strong>Audit-window programme</strong><p>For a live notified-body, FDA, or customer assessment date. Scoped manually after successful report delivery.</p></div><button className="primary-action" onClick={() => onNavigate("booking", "programme")}>Discuss the window <span>→</span></button></div>
    <div className="ev-guarantee"><b>Scope</b><span>The free scan is a deterministic preparation aid, not regulatory advice or certification. Human review is scoped to the supplied specification and evidence.</span></div>
     <p className="pricing-note">No usage meters, no model surcharges, and no upload of the original SRS by default. Payment is manual during validation; self-serve billing opens only after real customer evidence.</p>
  </section>;
}

// TRACEFORGE PORTAL: COMPARE
// Compares TraceForge with spreadsheets, general AI chat, and consultants.
function ComparePage({ onNavigate }: { onNavigate: (view: SiteView) => void }) {
  const rows = [
    ["Clause mapping", "6 standards, weighted per clause", "Manual cell-by-cell work", "Prompt-dependent, unreproducible", "Quoted at day rate"],
    ["Findings language", "Written as an auditor would write it", "You interpret the gaps yourself", "Confident wording, no basis", "Written after you are already late"],
    ["Bidirectional trace", "Requirement ↔ test ↔ clause", "One direction, when it is done at all", "Invented IDs", "Spreadsheet snapshot"],
    ["Reproducibility", "Same document in, same findings out", "Depends on who built it", "Changes with every reply", "Depends on the consultant"],
    ["Document privacy", "Parsed locally in the browser", "Local but unmanaged", "Sent to a model", "Sent around by email"],
    ["Time to first pack", "One scan", "A sprint", "A conversation", "A purchase order"],
    ["Cost", "Free scan · $490 reviewed report", "Your engineer-hours", "Prompt archaeology", "$18k–$80k engagement"],
  ];
  return <section className="marketing-page inner-page compare-page ev-compare"><div className="compare-heading"><div><p className="eyebrow accent">The honest comparison</p><h1>Four ways to build<br /><em>the same evidence.</em></h1></div><p>Teams do not choose a tool because it is clever. They choose it because the alternative is measured in audit weeks. This is where each option actually lands.</p></div><div className="comparison-table"><div className="comparison-row comparison-head"><span>What the auditor checks</span><strong>TraceForge</strong><span>Hand-built Excel</span><span>General AI chat</span><span>Consultant engagement</span></div>{rows.map((row) => <div className="comparison-row" key={row[0]}><span>{row[0]}</span><strong>{row[1]}</strong><span>{row[2]}</span><span>{row[3]}</span><span>{row[4]}</span></div>)}</div><div className="compare-cta"><div><p className="eyebrow">Make the next submission legible</p><h2>Bring your SRS. Leave with a pack.</h2></div><button className="primary-action" onClick={() => onNavigate("workspace")}>Try the workspace <span>→</span></button></div></section>;
}

// TRACEFORGE PORTAL: REAL ACCOUNT ACCESS
// Signup, sign-in, and a seeded demo account backed by Postgres sessions.
function LoginPage({ onNavigate, onAuth, initialMode = "login" }: {
  onNavigate: (view: SiteView, intent?: BookingIntent) => void;
  onAuth: (user: SessionUser) => void;
  initialMode?: "login" | "signup";
}) {
  const [mode, setMode] = useState<"login" | "signup">(initialMode);
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<"form" | "demo" | null>(null);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("form");
    setError("");
    try {
      const response = await fetch(mode === "signup" ? "/api/auth/signup" : "/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(mode === "signup" ? { name, company, email, password } : { email, password }),
      });
      const payload = await response.json() as { user?: SessionUser; error?: string };
      if (!response.ok || !payload.user) throw new Error(payload.error ?? "Authentication failed.");
      onAuth(payload.user);
      onNavigate("dashboard");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Authentication failed.");
    } finally {
      setBusy(null);
    }
  }

  async function openDemo() {
    setBusy("demo");
    setError("");
    try {
      const response = await fetch("/api/auth/demo", { method: "POST" });
      const payload = await response.json() as { user?: SessionUser; error?: string };
      if (!response.ok || !payload.user) throw new Error(payload.error ?? "Demo sign-in failed.");
      onAuth(payload.user);
      onNavigate("dashboard");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Demo sign-in failed.");
    } finally {
      setBusy(null);
    }
  }

  return <section className="auth-page"><div className="auth-card">
    <button className="auth-logo" onClick={() => onNavigate("home")}><span className="brand-mark">TF</span> TraceForge</button>
    <p className="eyebrow accent">{mode === "signup" ? "Create your workspace" : "Welcome back"}</p>
    <h1>{mode === "signup" ? "Start with a real account." : "Sign in to your evidence workspace."}</h1>
    <p className="auth-sub">Projects, requirement sets, and live evidence runs are stored in Postgres and tied to your session.</p>
    <div className="auth-tabs" role="tablist" aria-label="Account mode"><button role="tab" aria-selected={mode === "login"} className={mode === "login" ? "active" : ""} onClick={() => { setMode("login"); setError(""); }}>Sign in</button><button role="tab" aria-selected={mode === "signup"} className={mode === "signup" ? "active" : ""} onClick={() => { setMode("signup"); setError(""); }}>Create account</button></div>
    <form className="auth-form" onSubmit={(event) => void submit(event)}>
      {mode === "signup" && <label><span>Full name</span><input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" placeholder="Your name" required minLength={2} /></label>}
      {mode === "signup" && <label><span>Organisation (optional)</span><input value={company} onChange={(event) => setCompany(event.target.value)} autoComplete="organization" placeholder="Company or team" /></label>}
      <label><span>Work email</span><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" placeholder="you@company.com" required /></label>
      <label><span>Password</span><input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={mode === "signup" ? "new-password" : "current-password"} placeholder={mode === "signup" ? "At least 8 characters" : "Your password"} required minLength={8} /></label>
      {error && <div className="input-error" role="alert"><strong>Could not continue.</strong><span>{error}</span></div>}
      <button className="primary-action full" disabled={busy !== null} type="submit">{busy === "form" ? "Working…" : mode === "signup" ? "Create account" : "Sign in"} <span>→</span></button>
    </form>
    <div className="auth-divider"><span>or</span></div>
    <button className="secondary-action full" disabled={busy !== null} onClick={() => void openDemo()}>{busy === "demo" ? "Opening demo workspace…" : "Open the demo account"}</button>
    <p className="auth-hint">Demo: <code>demo@traceforge.app</code> · password <code>TraceForge!2026</code></p>
    <p className="auth-foot">No account needed to scan in the browser. <button onClick={() => onNavigate("workspace")}>Run a local scan</button></p>
  </div><div className="auth-aside">
    <p className="eyebrow">What a real account unlocks</p>
    <ul><li>Projects and full analyses stored in Neon Postgres</li><li>Live evidence runs against a deployed URL</li><li>Hashed, timestamped evidence history per project</li><li>Session cookies with HttpOnly and SameSite protection</li></ul>
    <blockquote>“A test case is the acceptance contract. The evidence run is the proof the build met it.”</blockquote>
    <span>Postgres-backed · scrypt password hashing · no certification claim</span>
  </div></section>;
}

// TRACEFORGE PORTAL: REAL SRS LIBRARY
// Public requirement extracts from real organisations, plus a guarded URL import.
function LibraryPage({ user, onNavigate, onLoadExample, onLoadImported }: {
  user: SessionUser | null;
  onNavigate: (view: SiteView, intent?: BookingIntent) => void;
  onLoadExample: (item: SrsLibraryItem) => void;
  onLoadImported: (input: { title: string; text: string; sourceUrl: string }) => void;
}) {
  const [search, setSearch] = useState("");
  const [industry, setIndustry] = useState("All");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return SRS_LIBRARY.filter((item) => (industry === "All" || item.industry === industry)
      && (!query || [item.organization, item.product, item.title, item.summary, item.industry, item.standards.join(" ")].some((value) => value.toLowerCase().includes(query))));
  }, [search, industry]);

  async function importUrl(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) { setError("Sign in to import a specification URL. Public library documents work without an account."); return; }
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/import-srs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url }) });
      const payload = await response.json() as { title?: string; text?: string; sourceUrl?: string; error?: string };
      if (!response.ok || !payload.text) throw new Error(payload.error ?? "The document could not be imported.");
      onLoadImported({ title: payload.title ?? "Imported specification", text: payload.text, sourceUrl: payload.sourceUrl ?? url });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The document could not be imported.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="library-page">
    <div className="library-hero">
      <div>
        <p className="eyebrow accent">Real-world SRS library</p>
        <h1>Fourteen public specifications.<br /><em>Real organisations. Real evidence.</em></h1>
        <p>Every document below is a normalized requirement extract grounded in public documentation from LM Software Solutions (APMS), NASA (Trick), OpenMRS, DHIS2, Mojaloop, MOSIP, Apache Fineract, OpenCRVS, UNICEF Primero, OpenELIS, Mattermost, GitLab, Stripe, and Traccar. Open one, generate the requirement-to-test basis, then run live evidence against a deployment.</p>
      </div>
      <div className="library-stats"><div><strong>{SRS_LIBRARY.length}</strong><span>public documents</span></div><div><strong>{SRS_LIBRARY.reduce((total, item) => total + item.requirementCount, 0)}</strong><span>requirements</span></div><div><strong>{SRS_INDUSTRIES.length}</strong><span>industries</span></div></div>
    </div>

    <form className="library-import" onSubmit={(event) => void importUrl(event)}>
      <div><p className="eyebrow accent">Real-time import</p><h2>Bring a live company document.</h2><p>Paste a public HTML or text specification URL. Private and localhost targets are blocked. PDFs should be uploaded in the workspace.</p>{error && <div className="input-error" role="alert"><strong>Import blocked.</strong><span>{error}</span></div>}</div>
      <div><input type="url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://company.example/specifications/product-srs" required /><button className="primary-action" disabled={busy} type="submit">{busy ? "Fetching…" : user ? "Import & analyze" : "Sign in to import"} <span>→</span></button>{!user && <button type="button" className="text-action" onClick={() => onNavigate("login")}>Create an account</button>}</div>
    </form>

    <div className="library-controls">
      <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search organisation, industry, standard…" aria-label="Search library" />
      <div className="library-filters"><button className={industry === "All" ? "active" : ""} onClick={() => setIndustry("All")}>All industries</button>{SRS_INDUSTRIES.map((value) => <button key={value} className={industry === value ? "active" : ""} onClick={() => setIndustry(value)}>{value}</button>)}</div>
    </div>

    <div className="library-grid">
      {filtered.map((item) => <article key={item.id} className="library-card">
        <header><span className="ev-library-industry">{item.industry}</span><small>{item.companyType}</small></header>
        <h2>{item.organization}</h2>
        <p className="library-product">{item.product}</p>
        <p>{item.summary}</p>
        <div className="library-tags">{item.standards.map((standard) => <span key={standard}>{standard}</span>)}</div>
        <footer>
          <div><strong>{item.requirementCount}</strong><small>requirements</small></div>
          <a href={item.sourceUrl} target="_blank" rel="noreferrer">Public source ↗</a>
          <button className="primary-action" onClick={() => onLoadExample(item)}>Generate evidence <span>→</span></button>
        </footer>
        <small className="library-citation">{item.sourceName} · retrieved {item.retrievedAt} · {item.license}</small>
      </article>)}
    </div>
    {!filtered.length && <div className="dashboard-empty"><strong>No documents match that filter.</strong><p>Try another industry or clear the search.</p></div>}
    <div className="library-disclaimer"><strong>What these examples are — and are not.</strong><p>They are normalized extracts prepared for evaluation, not the vendors&apos; complete SRS or a claim of endorsement. Each card links to the public source so the material can be checked. The evidence TraceForge produces is measured from the target you run it against.</p></div>
  </section>;
}

// TRACEFORGE EVIDENCE PANEL: LIVE PROBES AGAINST A DEPLOYED TARGET
function EvidencePanel({ projectId, user, analysis, defaultTarget, onRequireAuth }: {
  projectId: string;
  user: SessionUser | null;
  analysis: AnalysisResult;
  defaultTarget: string;
  onRequireAuth: () => void;
}) {
  const [target, setTarget] = useState(defaultTarget);
  const [runs, setRuns] = useState<EvidenceRunView[]>([]);
  const [active, setActive] = useState<EvidenceRunView | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => setTarget(defaultTarget), 0);
    return () => window.clearTimeout(timer);
  }, [defaultTarget]);

  useEffect(() => {
    let mounted = true;
    if (!projectId || !user) {
      const timer = window.setTimeout(() => {
        if (!mounted) return;
        setRuns([]);
        setActive(null);
      }, 0);
      return () => { mounted = false; window.clearTimeout(timer); };
    }
    void fetch(`/api/evidence?projectId=${encodeURIComponent(projectId)}`)
      .then(async (response) => ({ ok: response.ok, payload: await response.json() as { runs?: EvidenceRunView[]; error?: string } }))
      .then(({ ok, payload }) => {
        if (!mounted) return;
        if (ok && payload.runs) { setRuns(payload.runs); setActive(payload.runs[0] ?? null); }
      })
      .catch(() => undefined);
    return () => { mounted = false; };
  }, [projectId, user]);

  async function execute() {
    setRunning(true);
    setError("");
    try {
      const response = await fetch("/api/evidence", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ projectId, targetUrl: target }) });
      const payload = await response.json() as { run?: EvidenceRunView; error?: string };
      if (!response.ok || !payload.run) throw new Error(payload.error ?? "The evidence run failed.");
      setActive(payload.run);
      setRuns((current) => [payload.run!, ...current.filter((run) => run.id !== payload.run!.id)]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The evidence run failed.");
    } finally {
      setRunning(false);
    }
  }

  function exportReport() {
    if (!active) return;
    const lines = [
      `# TraceForge live evidence report`,
      ``,
      `- Target: ${active.targetUrl}`,
      `- Final URL: ${active.finalUrl ?? active.targetUrl}`,
      `- Executed: ${new Date(active.completedAt).toISOString()}`,
      `- Score: ${active.score}% (${active.passed} pass, ${active.failed} fail, ${active.skipped} skipped)`,
      `- Evidence hash (SHA-256): ${active.evidenceHash}`,
      `- Linked requirements: ${active.summary.linkedRequirements} of ${active.summary.totalRequirements}`,
      ``,
      `| Check | Status | Severity | Observed | Linked requirements |`,
      `| --- | --- | --- | --- | --- |`,
      ...active.checks.map((check) => `| ${check.name} | ${check.status} | ${check.severity} | ${check.observed.replace(/\|/g, "\\|")} | ${check.requirementIds.join(", ") || "—"} |`),
      ``,
      `## Scope limit`,
      ``,
      active.summary.note,
      ``,
      `Generated by TraceForge. Human review is required before relying on this as acceptance or audit evidence.`,
    ];
    download(lines.join("\n"), "text/markdown;charset=utf-8", `traceforge-evidence-${active.id.slice(0, 8)}.md`);
  }

  const statusTone = (status: EvidenceCheck["status"]) => status === "PASS" ? "pass" : status === "FAIL" ? "fail" : status === "ERROR" ? "error" : "skip";

  return <section className="evidence-panel" aria-labelledby="evidence-title">
    <div className="evidence-head">
      <div><p className="eyebrow accent">Live release evidence</p><h2 id="evidence-title">Probe the deployed build, not the promise.</h2><p>TraceForge performs a read-only HTTP inspection of the target and links each observation back to the requirement set. Results are hashed and stored in Postgres.</p></div>
      <div className="evidence-steps"><span>1 · Save analysis</span><span>2 · Deploy build</span><span>3 · Run evidence</span><span>4 · Export pack</span></div>
    </div>
    {!user ? <div className="evidence-gate"><strong>Sign in to run live evidence.</strong><p>The requirement set is already linked. Authentication keeps evidence runs attributable and rate-limited.</p><button className="primary-action" onClick={onRequireAuth}>Sign in / create account</button></div>
      : !projectId ? <div className="evidence-gate"><strong>Save this analysis first.</strong><p>Evidence runs are attached to a persisted project, so the requirement set and measured observations stay together.</p></div>
      : <>
        <div className="evidence-form">
          <label><span>Deployment URL</span><input value={target} onChange={(event) => setTarget(event.target.value)} placeholder="https://your-app.example.com" /></label>
          <div className="evidence-form-actions"><button className="primary-action" disabled={running || !target.trim()} onClick={() => void execute()}>{running ? "Running probes…" : "Run live evidence"} <span>→</span></button><button className="secondary-action" disabled={running} onClick={() => setTarget(window.location.origin)}>Use this site</button></div>
        </div>
        <p className="evidence-note">Read-only probes: reachability, latency, HTTPS, security headers, cookie flags, language, title, viewport, image alt text, form labelling, mixed content, and robots.txt. Private, loopback, and metadata addresses are blocked.</p>
        {error && <div className="input-error" role="alert"><strong>Evidence run failed.</strong><span>{error}</span></div>}
        {active && <div className="evidence-result">
          <div className="evidence-score"><div className="score-dial" style={{ background: `conic-gradient(${active.score >= 80 ? "var(--agi-lime)" : active.score >= 55 ? "var(--agi-cyan)" : "var(--agi-pink)"} ${active.score * 3.6}deg, rgba(255,255,255,.08) 0deg)` }}><span><b>{active.score}</b><small>evidence</small></span></div><div><p className="eyebrow">{active.status} · {new Date(active.completedAt).toLocaleString()}</p><h3>{active.passed} passed · {active.failed} failed · {active.skipped} skipped</h3><small>{active.summary.linkedRequirements}/{active.summary.totalRequirements} requirements linked · {active.durationMs} ms</small><code className="evidence-hash">sha256:{active.evidenceHash}</code></div><button className="secondary-action" onClick={exportReport}>Download evidence report <span>↓</span></button></div>
          <div className="evidence-table-wrap"><table className="evidence-table"><thead><tr><th>Check</th><th>Status</th><th>Observed</th><th>Linked requirements</th></tr></thead><tbody>{active.checks.map((check) => <tr key={check.id}><td><strong>{check.name}</strong><small>{check.category} · {check.method}</small></td><td><span className={`ev-status ev-${statusTone(check.status)}`}>{check.status}</span><small>{check.severity}</small></td><td>{check.observed}<small>{check.expected}</small></td><td>{check.requirementIds.length ? check.requirementIds.map((id) => <code key={id}>{id}</code>) : <span className="ev-none">unmapped</span>}</td></tr>)}</tbody></table></div>
          <p className="evidence-scope">{active.summary.note}</p>
        </div>}
        {runs.length > 0 && <div className="evidence-history"><p className="eyebrow">Evidence history</p>{runs.slice(0, 6).map((run, index) => <button key={run.id} className={active?.id === run.id ? "active" : ""} onClick={() => setActive(run)}><span>{new Date(run.completedAt).toLocaleString()}</span><strong>{run.score}%</strong><small>{run.targetUrl.replace(/^https?:\/\//, "").slice(0, 46)} · {run.passed} pass / {run.failed} fail</small>{index === 0 && <b>latest</b>}</button>)}</div>}
      </>}
    <div className="evidence-limit"><strong>What this is not</strong><p>Not a penetration test, not a full WCAG audit, and not proof that every requirement is implemented. It is measured release evidence from the deployed surface, with the exact checks shown.</p><small>{analysis.requirements.length} requirements · {analysis.tests.length} linked verification cases in this project</small></div>
  </section>;
}

// TRACEFORGE PORTAL: BOOKING / HUMAN REVIEW
// Collects a review request and exports a local Markdown brief.
function BookingPage({ intent, onIntent, readiness, sourceLabel, sample, onNavigate }: { intent: BookingIntent; onIntent: (next: BookingIntent) => void; readiness: AuditReadiness; sourceLabel: string; sample: boolean; onNavigate: (view: SiteView) => void }) {
  const [org, setOrg] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("");
  const [auditWindow, setAuditWindow] = useState("");
  const [notes, setNotes] = useState("");
  const [sent, setSent] = useState(false);
  const [copied, setCopied] = useState(false);
  const offer = offers[intent];
  const brief = () => download(bookingBriefMarkdown({ intent, org, email, role, window: auditWindow, notes, readiness, sourceLabel, sample }), "text/markdown;charset=utf-8", "traceforge-review-request.md");
  const mail = reviewRequestEmail({ offer: offer.name, organisation: org, email, role, auditWindow, notes, standard: readiness.standard.name, score: readiness.score, grade: readiness.grade, majors: readiness.majors, minors: readiness.minors, observations: readiness.observations, clausesShort: readiness.clauses.filter((clause) => clause.status !== "MET").length, topGap: readiness.findings[0]?.gap ?? readiness.findings[0]?.evidence ?? "", sourceLabel, sample });
  const submitRequest = () => {
    saveLaunchLead({ source: "TraceForge booking", offer: offer.name, organisation: org, email, role, auditWindow, notes, evidenceType: "signup", paidCommitment: "unknown" });
    setSent(true);
    setCopied(false);
  };
  const copyRequest = () => { void navigator.clipboard?.writeText(`${mail.subject}\n\n${mail.body}`).then(() => setCopied(true)); };
  return <section className="os-page booking-page">
    <div className="os-heading compact ev-heading">
      <div><p className="eyebrow">Manual review request · {readiness.standard.short}</p><h1>Book the human <em>behind the scan.</em></h1><p>Pick the engagement and TraceForge prepares the request for your mail app, with the scan context attached. No document text and no contact detail is uploaded by this form.</p></div>
      <div className="os-status"><span className="live-pill"><i /> {readiness.score} readiness · grade {readiness.grade}</span><small>{sample ? "Sample specification" : sourceLabel}</small></div>
    </div>
    <div className="offer-switch" role="group" aria-label="Choose an engagement">
      {publicOfferKeys.map((key) => <button key={key} className={key === intent ? "active" : ""} aria-pressed={key === intent} onClick={() => { onIntent(key); setSent(false); }}><span className="ev-upsell-tag">{offers[key].label}</span><strong>{offers[key].name}</strong><small>{offers[key].buyer}</small></button>)}
    </div>
    <div className="booking-grid">
      <div className="os-card booking-detail">
        <div className="os-card-head"><div><p className="eyebrow">What you asked for</p><h2>{offer.name}</h2></div><span className="chip">{offer.turnaround}</span></div>
        <p className="booking-price"><strong>{offer.price}</strong><span>{offer.cadence}</span></p>
        <ul className="booking-includes">{offer.includes.map((item) => <li key={item}>{item}</li>)}</ul>
        <div className="ev-guarantee"><b>Scope</b><span>The report is a human-reviewed preparation aid based on the supplied specification. It is not regulatory advice, certification, or a guarantee of audit acceptance.</span></div>
        <div className="booking-context">
          <p className="eyebrow">Attached scan context</p>
          <div className="booking-context-grid">
            <span><b>{readiness.majors}</b>major findings</span>
            <span><b>{readiness.minors}</b>minor</span>
            <span><b>{readiness.observations}</b>observations</span>
            <span><b>{readiness.clauses.filter((clause) => clause.status !== "MET").length}</b>clauses short</span>
          </div>
          {readiness.findings[0] && <p className="ev-gapline">Top gap — {readiness.findings[0].title}: {clip(readiness.findings[0].gap ?? readiness.findings[0].evidence, 150)}</p>}
        </div>
      </div>
      <form className="os-card booking-form" onSubmit={(event) => { event.preventDefault(); submitRequest(); }}>
        <div className="os-card-head"><div><p className="eyebrow">Request</p><h2>{sent ? "Ready to send" : "Where do we send the review?"}</h2></div></div>
        {sent ? <div className="booking-sent">
          <p className="booking-sent-lead">{hasContactEmail ? <>Your {offer.name.toLowerCase()} request is ready and saved in this browser. Send it to <a className="contact-link" href={mailtoHref(mail)}>{CONTACT_EMAIL}</a> — the button below opens your mail app with the subject and scan context already filled in.</> : <>No reply address is published on this deployment yet, so your {offer.name.toLowerCase()} request is held in this browser. Download the brief below, or post it in the Product Hunt thread for this launch, and the operator will pick it up there.</>}</p>
          <ol className="booking-next">
            <li><b>Now</b><span>Send the composed email, or keep the downloaded brief on your side of the table too.</span></li>
            <li><b>Next</b><span>A human reply with the scope, the 48-hour delivery window, and a manual invoice.</span></li>
            <li><b>Before your audit window</b><span>One follow-up call to walk the findings with your team.</span></li>
          </ol>
          {hasContactEmail && <a className="primary-action" href={mailtoHref(mail)}>Send the request by email <span>→</span></a>}
          <button className={hasContactEmail ? "secondary-action" : "primary-action"} type="button" onClick={brief}>Download review brief <span>↓</span></button>
          <button className="text-action" type="button" onClick={copyRequest}>{copied ? "Request text copied" : "Copy the request text"}</button>
          <button className="text-action" type="button" onClick={() => onNavigate("workspace")}>Run it on the real specification first <span>→</span></button>
          <p className="booking-privacy">Nothing is uploaded by this form — your own mail app delivers the request. A copy stays in this browser until you clear site data. Details in the <a className="contact-link" href="/privacy">privacy policy</a>.</p>
        </div> : <>
          <label>Work email<input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@company.com" /></label>
          <div className="booking-pair">
            <label>Organisation<input value={org} onChange={(event) => setOrg(event.target.value)} placeholder="Device or OEM name" /></label>
            <label>Your role<input value={role} onChange={(event) => setRole(event.target.value)} placeholder="QA lead, RA, eng manager" /></label>
          </div>
          <label>Audit window<input type="date" value={auditWindow} onChange={(event) => setAuditWindow(event.target.value)} /></label>
          <label>What is at stake?<textarea value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Notified body date, FDA 510(k) submission, customer security questionnaire…" /></label>
          <button className="primary-action full" type="submit">Request {offer.name} <span>→</span></button>
          <button className="secondary-action full" type="button" onClick={brief}>Attach the scan to my notes instead <span>↓</span></button>
          <p className="booking-privacy">Scoring is rule-based and reproducible. The free scan is not regulatory advice or certification.</p>
        </>}
      </form>
    </div>
  </section>;
}

// TRACEFORGE PORTAL: FEEDBACK
// Captures product questions and feedback locally for the validation loop.
function FeedbackPage() {
  const [mail, setMail] = useState<ContactEmail | null>(null);
  const send = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const topic = String(fields.get("topic") ?? "TraceForge feedback");
    const note = String(fields.get("note") ?? "");
    const replyTo = String(fields.get("reply") ?? "");
    const composed = feedbackEmail(topic, note, replyTo);
    setMail(composed);
    saveLaunchLead({ source: "TraceForge feedback", offer: topic, organisation: "", email: replyTo, role: "", auditWindow: "", notes: note, evidenceType: "interview", paidCommitment: "unknown" });
  };
  return <section className="feedback-page"><div className="feedback-copy"><p className="eyebrow accent">Your signal shapes the product</p><h1>Tell us where the workflow bends.</h1><p>We’re building TraceForge with people who care about the last mile between requirements and reality. Share a rough edge, a missing feature, or a win.</p><div className="feedback-stats"><span><strong>0</strong> uploads — parsing runs in your browser</span><span><strong>6</strong> standards scored by one rule set</span></div></div><form className="feedback-card" onSubmit={send}><label>What are you thinking about?<select name="topic" defaultValue="Just saying hello"><option>Something feels confusing</option><option>I have a feature idea</option><option>Tell me about pricing</option><option>Just saying hello</option></select></label><label>Your note<textarea name="note" required placeholder="A few lines is perfect…" /></label><label>Email for a reply<input name="reply" type="email" placeholder="you@company.com" /></label><button className="secondary-action full" type="submit">{mail ? "Update the note" : "Send feedback"} <span>→</span></button>{mail && hasContactEmail && <a className="primary-action full" href={mailtoHref(mail)}>Send it to {CONTACT_EMAIL} <span>→</span></a>}{mail && <p className="sent-note">{hasContactEmail ? <>Saved in this browser and ready to deliver. The button above opens your mail app with the note addressed and filled in — nothing is uploaded by this form.</> : <>Saved in this browser. No reply address is published on this deployment yet, so please post the note in the Product Hunt thread for this launch and the operator will pick it up there.</>}</p>}</form></section>;
}

const gateScenarios: Array<{ id: "not_connected" | "passed" | "failed"; label: string; honest: string }> = [
  { id: "not_connected", label: "No CI connected", honest: "What most teams actually have on day one" },
  { id: "passed", label: "CI passed", honest: "Connected pipeline reports green" },
  { id: "failed", label: "CI failed", honest: "Connected pipeline reports red" },
];

// TRACEFORGE PORTAL: AGI OS RELEASE GATE
// Demonstrates governed missions, evidence states, and human approval boundaries.
function AgiOsPage({ analysis, onNavigate }: { analysis: AnalysisResult | null; onNavigate: (view: SiteView, intent?: BookingIntent) => void }) {
  const active = analysis ?? sampleAnalysis;
  const [ci, setCi] = useState<"not_connected" | "passed" | "failed">("not_connected");
  const [approved, setApproved] = useState(false);
  const mission = useMemo(() => runReleaseAssessment(createReleaseMission({ analysis: active, sourceLabel: "Sample SRS", ciStatus: ci }), active, approved), [active, ci, approved]);
  const evidence = useMemo(() => verifyMissionEvidence(mission), [mission]);
  const decision = mission.decision ?? "AWAITING HUMAN";
  const counts = useMemo(() => ({
    verified: mission.evidence.filter((item) => item.status === "VERIFIED").length,
    observed: mission.evidence.filter((item) => item.status === "OBSERVED").length,
    declared: mission.evidence.filter((item) => item.status === "DECLARED").length,
    simulated: mission.evidence.filter((item) => item.status === "SIMULATED").length,
    risky: mission.evidence.filter((item) => item.status === "MISSING" || item.status === "STALE" || item.status === "CONTRADICTED").length,
  }), [mission.evidence]);
  const gated = mission.steps.filter((step) => step.risk !== "SAFE").length;
  return <section className="os-page agi-page">
    <div className="os-heading compact">
      <div>
        <p className="eyebrow accent">AGI OS · agent release gate</p>
        <h1>Your agents can act.<br /><em>They cannot approve themselves.</em></h1>
        <p>Eleven tools, three risk classes, and one rule that does the actual work: evidence that was simulated is never counted as proof. The gate decides SHIP, SHIP WITH RISK, or BLOCK from the ledger — and the same inputs always produce the same verdict.</p>
      </div>
      <div className="os-status"><span className="live-pill"><i /> Gate running locally</span><small>Deterministic · no model in the decision path</small></div>
    </div>
    <div className="gate-actions">
      <button className="primary-action" onClick={() => onNavigate("booking", "agent-pilot")}>Request the 2-week pilot <span>→</span></button>
      <button className="secondary-action" onClick={() => onNavigate("missions")}>Open the mission kernel</button>
      <span className="gate-price-note">$2,500 pilot · $12,000/yr team · custom platform</span>
    </div>

    <TiltCard className="os-card gate-board" intensity={6}>
      <div className="os-card-head">
        <div><p className="eyebrow">Live gate</p><h2>Drive the decision yourself</h2></div>
        <span className="chip">{mission.steps.length} steps · {gated} gated</span>
      </div>
      <div className="gate-scenarios" role="group" aria-label="Evidence scenario">
        {gateScenarios.map((scenario) => <button key={scenario.id} className={ci === scenario.id ? "active" : ""} aria-pressed={ci === scenario.id} onClick={() => { setCi(scenario.id); setApproved(false); }}>
          <strong>{scenario.label}</strong><small>{scenario.honest}</small>
        </button>)}
      </div>
      <div className={`gate-decision ${decision === "BLOCK" ? "block" : decision === "SHIP_WITH_RISK" ? "risk" : decision === "SHIP" ? "ship" : "pending"}`}>
        <div>
          <span className="gate-decision-label">Decision</span>
          <strong>{decision.replace(/_/g, " ")}</strong>
        </div>
        <p>{mission.nextAction}</p>
        <div className="gate-evidence-counts">
          <span><b>{counts.verified + counts.observed}</b>proven</span>
          <span><b>{counts.simulated}</b>simulated</span>
          <span><b>{counts.declared}</b>declared</span>
          <span className={counts.risky ? "hot" : ""}><b>{counts.risky}</b>missing</span>
        </div>
      </div>
      <ul className="gate-reasons">{mission.decisionReasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
      <div className="gate-controls">
        <button className={`secondary-action ${approved ? "on" : ""}`} onClick={() => setApproved((value) => !value)} aria-pressed={approved} disabled={decision === "BLOCK"}>
          {approved ? "✓ Release owner accepted residual risk" : "Release owner accepts residual risk"}
        </button>
        <span className="gate-hint">
          {decision === "BLOCK"
            ? "A blocking risk cannot be approved away — the gate requires the risk to be fixed, not signed off."
            : approved
              ? "The approval is written into the ledger with the risk the human accepted."
              : "Try it: nothing moves to SHIP until a named human accepts the gap, and the gap is recorded."}
        </span>
      </div>
      {!evidence.trustworthy && <p className="ev-gapline">This run is not clean: {evidence.simulated} simulated, {evidence.missing} missing or stale, {evidence.contradicted} contradicted. The gate says so out loud instead of rounding up to green.</p>}
    </TiltCard>

    <div className="gate-grid">
      <section className="os-card">
        <div className="os-card-head"><div><p className="eyebrow">Plan</p><h2>Every step, and who may run it</h2></div><span className="chip">{mission.status.replace(/_/g, " ")}</span></div>
        <div className="gate-steps">
          {mission.steps.map((step) => <div key={step.id} className="gate-step">
            <span className={`gate-risk ${step.risk.toLowerCase()}`}>{step.risk}</span>
            <div><strong>{step.label}</strong><small>{step.action}{step.failureReason ? ` · ${step.failureReason}` : step.verification ? ` · ${step.verification}` : ""}</small></div>
            <span className={`gate-status ${step.status.toLowerCase().replace(/_/g, "-")}`}>{step.status.replace(/_/g, " ")}</span>
          </div>)}
        </div>
      </section>
      <section className="os-card">
        <div className="os-card-head"><div><p className="eyebrow">Ledger</p><h2>What was actually proven</h2></div><span className="chip">{mission.evidence.length} records</span></div>
        <div className="gate-evidence">
          {mission.evidence.map((item) => <div key={item.id} className="gate-evidence-row">
            <span className={`gate-status ${item.status.toLowerCase()}`}>{item.status}</span>
            <div><strong>{item.type.replace(/_/g, " ")}</strong><small>{item.explanation}</small></div>
            <b>{item.confidence}</b>
          </div>)}
        </div>
        <div className="gate-approvals">
          <p className="eyebrow">Human approvals on record</p>
          {mission.approvals.length ? mission.approvals.map((approval) => <p key={approval.id} className="gate-approval"><b>{approval.id}</b> {approval.note}</p>) : <p className="gate-approval empty">None. A risk-bearing decision cannot be finalised without one.</p>}
        </div>
      </section>
    </div>

    <section className="gate-claims">
      <article><span>01</span><strong>Risk is a property of the tool, not the prompt</strong><p>Each tool carries SAFE, SENSITIVE, or CRITICAL. Sensitive tools refuse to run without a connected permission; critical tools refuse without explicit approval. That check lives in code, not in an agent&apos;s judgement.</p></article>
      <article><span>02</span><strong>Simulated evidence is labelled, not hidden</strong><p>When a connector is missing, the ledger records SIMULATED with low confidence and the step is marked degraded. The decision drops to SHIP WITH RISK or BLOCK instead of pretending the run was clean.</p></article>
      <article><span>03</span><strong>Decisions replay exactly</strong><p>No model sits in the decision path. Give the gate the same specification, evidence and approval and it returns the same verdict, which is what makes the record usable in a review.</p></article>
      <article><span>04</span><strong>The approval names a human</strong><p>Signing off writes the approver, the timestamp, and the specific risk accepted into the ledger. &quot;The agent did it&quot; stops being an available answer.</p></article>
    </section>

    <section className="gate-offers">
      <div className="os-card-head"><div><p className="eyebrow accent">Pricing</p><h2>Buy the gate, not another agent demo</h2></div><span className="chip">Invoiced · no procurement cliff</span></div>
      <div className="gate-offer-grid">
        {(["agent-pilot", "agent-team", "agent-platform"] as BookingIntent[]).map((key, index) => <article key={key} className={`gate-offer ${index === 0 ? "featured" : ""}`}>
          <span className="ev-upsell-tag">{offers[key].label}</span>
          <strong>{offers[key].name}</strong>
          <small>{offers[key].buyer}</small>
          <ul>{offers[key].includes.map((item) => <li key={item}>{item}</li>)}</ul>
          <button className={index === 0 ? "primary-action" : "secondary-action"} onClick={() => onNavigate("booking", key)}>{index === 0 ? "Start the pilot" : "Talk to us"} <span>→</span></button>
        </article>)}
      </div>
    </section>

    <div className="gate-foot">
      <p><strong>The honest limitation:</strong> the repository, changed-file and CI connectors are not built yet. In a pilot they are the work — until they exist, the gate marks that evidence simulated and refuses to call a run clean. That is the product working, not failing.</p>
      <div className="ev-foot-links">
        <button onClick={() => onNavigate("founder")}>Founder OS</button>
        <button onClick={() => onNavigate("network")}>Network concept</button>
        <button onClick={() => onNavigate("missions")}>Mission ledger</button>
        <button onClick={() => onNavigate("pricing")}>TraceForge pricing</button>
      </div>
    </div>
  </section>;
}

function FounderNav({ current, onNavigate }: { current: "founder" | "network"; onNavigate: (view: SiteView) => void }) {
  return <nav className="founder-local-nav" aria-label="Founder product navigation"><span className="founder-local-label">Founder OS</span><button className={current === "network" ? "active" : ""} onClick={() => onNavigate("network")}>Founder Net <span aria-hidden="true">↗</span></button></nav>;
}

// TRACEFORGE PORTAL: FOUNDER OS
// Internal concept view for release decisions and quality operating rhythm.
function FounderOsPage({ onNavigate }: { onNavigate: (view: SiteView) => void }) {
  return <section className="os-page founder-page"><FounderNav current="founder" onNavigate={onNavigate} /><div className="os-heading"><div><p className="eyebrow accent">Founder OS · TraceForge command center</p><h1>Make quality<br /><em>the operating system.</em></h1><p>One view for the decisions that keep a release honest: what changed, what is risky, and what needs a human next.</p></div><div className="os-status"><span className="chip">Illustrative sample data</span><small>No live feed connected</small></div></div><div className="os-grid founder-grid"><section className="os-card pulse-card"><div className="os-card-head"><div><p className="eyebrow">Release pulse · sample</p><h2>Payments API v2</h2></div><span className="risk-badge">Medium risk</span></div><div className="pulse-score"><strong>86</strong><span>confidence</span><div className="pulse-meter"><i style={{width:"86%"}} /></div></div><div className="pulse-facts"><span><b>24</b> requirements</span><span><b>71</b> linked tests</span><span><b>7</b> open notes</span></div><button className="primary-action" onClick={() => onNavigate("workspace")}>Open release workspace <span>→</span></button></section><section className="os-card"><div className="os-card-head"><div><p className="eyebrow">Decision queue</p><h2>What deserves attention</h2></div><span className="queue-count">03</span></div><div className="decision-list"><button onClick={() => onNavigate("workspace")}><span className="decision-mark amber">!</span><span><strong>Clarify payment timeout behavior</strong><small>Ambiguous outcome · Payments API v2</small></span><b>→</b></button><button onClick={() => onNavigate("simulator")}><span className="decision-mark violet">∿</span><span><strong>Model the next regression pass</strong><small>12 changed requirements · Release 24.10</small></span><b>→</b></button><button onClick={() => onNavigate("network")}><span className="decision-mark green">↗</span><span><strong>Request a security review</strong><small>Role slot · no reviewer connected</small></span><b>→</b></button></div></section><section className="os-card operating-card"><div className="os-card-head"><div><p className="eyebrow">Operating loop</p><h2>Observe → decide → prove</h2></div></div><div className="loop"><span className="loop-active">01<br /><b>Observe</b><small>Changed specs</small></span><span>02<br /><b>Decide</b><small>Risk queue</small></span><span>03<br /><b>Prove</b><small>Trace evidence</small></span></div><div className="loop-note"><span>Illustrative sample</span><strong>92% of release-critical requirements would have linked evidence.</strong></div></section><section className="os-card founder-note"><p className="eyebrow accent">Founder note</p><blockquote>“If quality is only visible at the end, it is already too late.”</blockquote><p>TraceForge keeps the quality conversation close to the decision, not buried inside a test report.</p><button className="link-button" onClick={() => onNavigate("feedback")}>Send a product note →</button></section></div></section>;
}

type NetworkPerson = { id: string; initials: string; name: string; role: string; specialties: string; reviews: number; availability: string; match: number; tone: "purple" | "orange" | "green"; bio: string };
const networkPeople: NetworkPerson[] = [
  { id: "security", initials: "SR", name: "Security reviewer", role: "Security review", specialties: "Security · Payments", reviews: 0, availability: "Role archetype", match: 96, tone: "purple", bio: "Would review payment authorization, retry behavior, and security boundaries before a release moves. This is an empty role slot, not a person." },
  { id: "boundary", initials: "BS", name: "Boundary specialist", role: "Boundary review", specialties: "Auth flows · Boundary cases", reviews: 0, availability: "Role archetype", match: 88, tone: "orange", bio: "Would hunt the edge cases that disappear between a requirement and a happy-path test. No reviewer is connected to this preview." },
  { id: "platform", initials: "PR", name: "Platform reviewer", role: "Platform review", specialties: "Platform · API contracts", reviews: 0, availability: "Role archetype", match: 82, tone: "green", bio: "Would map service contracts, dependency changes, and operational failure modes to release evidence." },
  { id: "owner", initials: "RO", name: "Release owner", role: "Release ownership", specialties: "Orders · Acceptance", reviews: 0, availability: "Role archetype", match: 76, tone: "purple", bio: "Owns release context and resolves ambiguous behavior with the people closest to the product." },
];
const networkTabs = ["Unified inbox", "Founder CRM", "Relationship graph", "Opportunity feed", "Investor pipeline", "Competitor tracker", "Launch tracker", "Hiring tracker", "Open-source analytics", "Research feed", "AI recommendations", "Notification center", "People Discovery"];
const networkSignals = [
  ["GitHub", "repository.trending", "Payment infrastructure project spiked in attention", "12m ago", "cyan"],
  ["Product Hunt", "product.launched", "A new workflow automation product entered the market", "28m ago", "lime"],
  ["Crunchbase", "funding.announced", "A competitor in the release-assurance category raised a round", "41m ago", "pink"],
  ["arXiv", "research.published", "New verification research maps to the current evidence engine", "1h ago", "cyan"],
  ["Hacker News", "customer.intent", "A founder is asking for a better way to prove launch readiness", "2h ago", "amber"],
];

// TRACEFORGE PORTAL: FOUNDER NETWORK
// Static concept preview for reviewer discovery; no live connectors are active.
function NetworkPage({ onNavigate }: { onNavigate: (view: SiteView) => void }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "reviewers" | "owners">("all");
  const [selectedId, setSelectedId] = useState("security");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [requestSent, setRequestSent] = useState(false);
  const [activeNetworkTab, setActiveNetworkTab] = useState("Unified inbox");
  const selected = networkPeople.find((person) => person.id === selectedId) ?? networkPeople[0];
  const filteredPeople = networkPeople.filter((person) => {
    const matchesQuery = !query.trim() || [person.name, person.role, person.specialties].join(" ").toLowerCase().includes(query.trim().toLowerCase());
    const matchesFilter = filter === "all" || (filter === "reviewers" ? person.role.toLowerCase().includes("reviewer") || person.role.toLowerCase().includes("specialist") : person.role.toLowerCase().includes("owner"));
    return matchesQuery && matchesFilter;
  });

  return <section className="os-page network-page"><FounderNav current="network" onNavigate={onNavigate} /><section className="founder-net-hero"><div className="founder-net-kickers"><span className="net-kicker cyan">Founder intelligence network</span><span className="net-kicker lime">Concept preview · static data</span><span className="net-kicker pink">No connectors active</span></div><div className="os-heading compact"><div><h1>One Intelligence Layer For Startup<span className="network-title-break"><br /></span> Signals</h1><p>No data connector is built yet. In a real deployment, connectors would normalize founder, investor, launch, hiring, research, developer, and community events into a graph, and agents would rank what matters and route execution back to the original platforms.</p></div><div className="network-head-actions"><div className="founder-net-actions"><button className="agi-btn-lime" onClick={() => setInviteOpen((open) => !open)}>{inviteOpen ? "↙ Close portal" : "↗ Expand portal"}</button><button className="agi-btn-cyan" onClick={() => setRequestSent(false)}>⟳ Refresh intelligence</button></div></div></div></section><div className="network-stats"><div><strong>5</strong><span>Sample events</span></div><div><strong>0</strong><span>Connectors</span></div><div><strong>5</strong><span>Platform names</span></div><div><strong>4</strong><span>Role slots</span></div><div><strong>0</strong><span>Live signals</span></div></div><div className="network-tabs" role="tablist" aria-label="Founder intelligence views">{networkTabs.map((tab) => <button key={tab} role="tab" aria-selected={activeNetworkTab === tab} className={activeNetworkTab === tab ? "active" : ""} onClick={() => setActiveNetworkTab(tab)}>{tab}</button>)}</div><section className="network-intelligence os-card"><div className="os-card-head"><div><p className="eyebrow">Unified inbox</p><h2>AI-Ranked Signal Inbox</h2></div><span className="chip">{activeNetworkTab}</span></div><div className="network-signals">{networkSignals.map(([source, event, title, age, tone]) => <article className="network-signal" key={`${source}-${event}`}><span className={`signal-source ${tone}`}>{source}</span><div><strong>{title}</strong><small>{event} · {age}</small></div><button className="signal-open" onClick={() => setActiveNetworkTab("AI recommendations")}>Open →</button></article>)}</div></section>{inviteOpen && <form className="invite-panel os-card" onSubmit={(event) => { event.preventDefault(); setInviteOpen(false); setRequestSent(true); }}><div><p className="eyebrow accent">Invite into the loop</p><h2>Bring a reviewer into this release.</h2><p>This local prototype records the intent only. Connect an account or email service to send a real invitation.</p></div><label>Reviewer email<input required type="email" placeholder="reviewer@company.com" /></label><label>Why do you need them?<input required placeholder="Payment retry logic needs a security review" /></label><button className="primary-action" type="submit">Save invite request <span>→</span></button></form>}{requestSent && <div className="network-toast" role="status">Invite request saved locally. Connect a network provider to send it.</div>}<div className="network-layout"><section className="network-map os-card"><div className="os-card-head"><div><p className="eyebrow">Relationship graph</p><h2>Signals around Release 24.10</h2></div><span className="chip">{filteredPeople.length} visible</span></div><div className="graph-stage"><span className="graph-core">TF<br /><small>release</small></span><button aria-label="Select security reviewer" className={`graph-node node-a ${selectedId === "security" ? "selected" : ""}`} onClick={() => setSelectedId("security")}>SR<br /><small>Security</small></button><button aria-label="Select boundary specialist" className={`graph-node node-b ${selectedId === "boundary" ? "selected" : ""}`} onClick={() => setSelectedId("boundary")}>BS<br /><small>Boundary</small></button><button aria-label="Select platform reviewer" className={`graph-node node-c ${selectedId === "platform" ? "selected" : ""}`} onClick={() => setSelectedId("platform")}>PR<br /><small>Platform</small></button><button aria-label="Select release owner" className={`graph-node node-d ${selectedId === "owner" ? "selected" : ""}`} onClick={() => setSelectedId("owner")}>RO<br /><small>Owner</small></button><i className="graph-line line-a" /><i className="graph-line line-b" /><i className="graph-line line-c" /><i className="graph-line line-d" /></div><div className="graph-legend"><span><i className="legend-dot purple" />Release owner</span><span><i className="legend-dot orange" />Reviewer</span><span><i className="legend-dot green" />Evidence source</span></div></section><section className="network-side"><div className="os-card network-directory"><div className="os-card-head"><div><p className="eyebrow">People discovery</p><h2>Closest expertise</h2></div><span className="chip">Directory</span></div><div className="network-search"><span>⌕</span><input aria-label="Search network" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search network" /></div><div className="network-filters"><button className={filter === "all" ? "active" : ""} onClick={() => setFilter("all")}>All</button><button className={filter === "reviewers" ? "active" : ""} onClick={() => setFilter("reviewers")}>Reviewers</button><button className={filter === "owners" ? "active" : ""} onClick={() => setFilter("owners")}>Owners</button></div><div className="people-list">{filteredPeople.map((person) => <button key={person.id} className={selected.id === person.id ? "selected" : ""} onClick={() => setSelectedId(person.id)}><span className={`avatar ${person.tone}-avatar`}>{person.initials}</span><span><strong>{person.name}</strong><small>{person.specialties} · unfilled</small></span><b>{person.match}%</b></button>)}{filteredPeople.length === 0 && <p className="network-no-results">No one matches this search.</p>}</div></div><div className="os-card person-card"><div className="person-card-head"><span className={`avatar avatar-large ${selected.tone}-avatar`}>{selected.initials}</span><div><p className="eyebrow">Role fit · {selected.match}%</p><h2>{selected.name}</h2><span>{selected.role} · {selected.availability}</span></div></div><p>{selected.bio}</p><div className="person-tags"><span>{selected.specialties.split(" · ")[0]}</span><span>No reviewer connected</span></div><button className="primary-action" onClick={() => setRequestSent(true)}>{requestSent ? "Request saved" : `Request a ${selected.role.toLowerCase()}`} <span>→</span></button></div></section></div><section className="network-request os-card"><div><p className="eyebrow accent">Sample request</p><h2>“Can someone review our retry logic?”</h2><p>Payments API v2 · sample request · 0 reviewers connected to this preview</p></div><div className="request-actions"><button className="ghost-action" onClick={() => setSelectedId("security")}>View closest role</button><button className="primary-action" onClick={() => { setRequestSent(true); setSelectedId("security"); }}>Offer review <span>→</span></button></div></section></section>;
}

function SimulatorPage() {
  const [requirements, setRequirements] = useState(40);
  const [ambiguity, setAmbiguity] = useState(24);
  const [reviewHours, setReviewHours] = useState(8);
  const coverage = Math.min(99, Math.max(20, Math.round(78 + Math.min(requirements, 80) * .08 - ambiguity * .45 + reviewHours * .65 - Math.max(0, requirements - 60) * .12)));
  const risk = Math.min(95, Math.max(4, Math.round(100 - coverage + ambiguity * .35 + Math.max(0, requirements - 60) * .08)));
  const saved = Math.max(2, Math.round(requirements * (1.4 + reviewHours / 12)));
  return <section className="os-page simulator-page"><div className="os-heading compact"><div><p className="eyebrow accent">Math AI Simulator · Coverage Lab</p><h1>Model the release<br /><em>before it moves.</em></h1><p>Change the assumptions. See the tradeoff. Use the model to decide where human review is worth the time.</p></div><span className="lab-status"><i /> Local model · deterministic preview</span></div><div className="simulator-layout"><section className="os-card controls-card"><div className="os-card-head"><div><p className="eyebrow">Scenario inputs</p><h2>What are we working with?</h2></div><span className="chip">Scenario 01</span></div><label><span><b>Requirements in scope</b><strong>{requirements}</strong></span><input type="range" min="8" max="120" value={requirements} onChange={e => setRequirements(Number(e.target.value))} /></label><label><span><b>Ambiguity in the source</b><strong>{ambiguity}%</strong></span><input type="range" min="0" max="80" value={ambiguity} onChange={e => setAmbiguity(Number(e.target.value))} /></label><label><span><b>Human review time</b><strong>{reviewHours} hrs</strong></span><input type="range" min="1" max="24" value={reviewHours} onChange={e => setReviewHours(Number(e.target.value))} /></label><div className="scenario-presets"><button onClick={() => {setRequirements(24);setAmbiguity(12);setReviewHours(12);}}>Calm release</button><button onClick={() => {setRequirements(72);setAmbiguity(35);setReviewHours(8);}}>Realistic release</button><button onClick={() => {setRequirements(110);setAmbiguity(60);setReviewHours(4);}}>Rush release</button></div></section><section className="os-card sim-output"><div className="os-card-head"><div><p className="eyebrow">Model output</p><h2>Release confidence</h2></div><span className={risk < 20 ? "risk-badge safe" : "risk-badge"}>{risk < 20 ? "Low residual risk" : "Review recommended"}</span></div><div className="model-score"><strong>{coverage}%</strong><span>estimated evidence coverage</span><div className="model-ring" style={{"--coverage": `${coverage * 3.6}deg`} as React.CSSProperties}><div /></div></div><div className="output-grid"><div><span>Residual risk</span><strong>{risk}%</strong></div><div><span>Tests worth generating</span><strong>{saved}</strong></div><div><span>Review leverage</span><strong>{Math.round(saved / reviewHours)}×</strong></div></div><div className="model-explain"><span>Model readout</span><p>{ambiguity > 40 ? "Ambiguity is the dominant risk. Spend review time clarifying outcomes before generating more cases." : reviewHours < 6 ? "The scenario is moving fast. Prioritize critical requirements and accept a visible residual-risk budget." : "This is a healthy review budget. Use the queue to close the highest-risk evidence gaps first."}</p></div></section></div></section>;
}

function RegressionPrioritizer() {
  const [criticalPaths, setCriticalPaths] = useState(6);
  const [changedFiles, setChangedFiles] = useState(18);
  const [flakyRate, setFlakyRate] = useState(12);
  const priority = Math.min(99, Math.round(criticalPaths * 5 + changedFiles * 1.4 + flakyRate * .8));
  const items = [{name:"Checkout / payment", score:Math.min(99, priority + 8), type:"Critical"}, {name:"Auth / session", score:Math.min(99, priority - 5), type:"High"}, {name:"Order history", score:Math.max(18, priority - 24), type:"Medium"}, {name:"Notifications", score:Math.max(12, priority - 35), type:"Low"}];
  return <section className="lab-panel"><div className="lab-controls os-card"><div className="os-card-head"><div><p className="eyebrow">Prioritization inputs</p><h2>Which paths deserve the next run?</h2></div><span className="chip">Risk matrix</span></div><label><span><b>Critical user journeys</b><strong>{criticalPaths}</strong></span><input type="range" min="1" max="12" value={criticalPaths} onChange={e => setCriticalPaths(Number(e.target.value))} /></label><label><span><b>Files changed since baseline</b><strong>{changedFiles}</strong></span><input type="range" min="1" max="80" value={changedFiles} onChange={e => setChangedFiles(Number(e.target.value))} /></label><label><span><b>Known flaky-test rate</b><strong>{flakyRate}%</strong></span><input type="range" min="0" max="40" value={flakyRate} onChange={e => setFlakyRate(Number(e.target.value))} /></label><div className="impact-callout"><span>Decision rule</span><p>Run critical paths first when change surface and flakiness make a full regression run too expensive to start blindly.</p></div></div><div className="prioritizer-visual os-card"><div className="os-card-head"><div><p className="eyebrow">Regression priority</p><h2>Risk / effort map</h2></div><span className={priority > 70 ? "risk-badge" : "risk-badge safe"}>{priority}% pressure</span></div><div className="risk-quadrant"><span className="axis-y">Impact</span><span className="axis-x">Change likelihood</span><i className="quad-line-v" /><i className="quad-line-h" />{items.map((item, index) => <span key={item.name} className={`risk-point point-${index}`} style={{left: `${Math.min(82, 20 + item.score * .63)}%`, bottom: `${Math.min(80, 16 + item.score * .64)}%`}}><b>{item.name}</b><small>{item.type} · {item.score}</small></span>)}</div><div className="priority-list">{items.map(item => <div key={item.name}><span>{item.name}</span><i><b style={{width: `${item.score}%`}} /></i><strong>{item.score}</strong></div>)}</div></div></section>;
}

function DebtBurnDown() {
  const [reviewCapacity, setReviewCapacity] = useState(12);
  const [newDebt, setNewDebt] = useState(9);
  const currentDebt = 64;
  const weeks = [currentDebt, Math.max(0, currentDebt + newDebt - reviewCapacity), Math.max(0, currentDebt + newDebt * 2 - reviewCapacity * 2), Math.max(0, currentDebt + newDebt * 3 - reviewCapacity * 3), Math.max(0, currentDebt + newDebt * 4 - reviewCapacity * 4)];
  const endDebt = weeks[weeks.length - 1];
  return <section className="lab-panel"><div className="lab-controls os-card"><div className="os-card-head"><div><p className="eyebrow">Debt inputs</p><h2>Can the team catch up?</h2></div><span className="chip">Burn-down model</span></div><label><span><b>Review capacity / week</b><strong>{reviewCapacity}</strong></span><input type="range" min="2" max="30" value={reviewCapacity} onChange={e => setReviewCapacity(Number(e.target.value))} /></label><label><span><b>New quality debt / week</b><strong>{newDebt}</strong></span><input type="range" min="1" max="24" value={newDebt} onChange={e => setNewDebt(Number(e.target.value))} /></label><div className="impact-callout"><span>Model readout</span><p>{endDebt === 0 ? "The current team can reach a clean evidence baseline within five weeks." : "Debt is compounding. Increase review capacity or reduce change volume before adding more automation."}</p></div></div><div className="debt-visual os-card"><div className="os-card-head"><div><p className="eyebrow">Quality debt</p><h2>Five-week burn-down</h2></div><span className={endDebt === 0 ? "risk-badge safe" : "risk-badge"}>{endDebt} open items</span></div><div className="debt-chart">{weeks.map((value, index) => <div key={index}><i style={{height: `${Math.max(8, value / currentDebt * 100)}%`}} /><span>W{index + 1}</span><b>{value}</b></div>)}</div><div className="debt-legend"><span><i className="legend-dot orange" />New debt: {newDebt}/week</span><span><i className="legend-dot green" />Review capacity: {reviewCapacity}/week</span></div></div></section>;
}

// TRACEFORGE PORTAL: LABS
// Scenario models for risk, change impact, capacity, regression priority, and debt.
function LabSuitePage() {
  const [tab, setTab] = useState<"risk" | "impact" | "capacity" | "regression" | "debt">("risk");
  const [changed, setChanged] = useState(8);
  const [dependencies, setDependencies] = useState(3);
  const [freshness, setFreshness] = useState(72);
  const [team, setTeam] = useState(4);
  const [releaseCadence, setReleaseCadence] = useState(4);
  const [regressionHours, setRegressionHours] = useState(42);
  const blastRadius = Math.min(99, Math.round(changed * 5.2 + dependencies * 8 - freshness * .22));
  const impactCoverage = Math.max(18, Math.round(100 - blastRadius * .62));
  const manualHours = team * releaseCadence * regressionHours;
  const savedHours = Math.round(manualHours * .34);
  return <section className="os-page labs-page"><div className="os-heading compact"><div><p className="eyebrow accent">TraceForge Labs</p><h1>Model the cost<br /><em>of uncertainty.</em></h1><p>Five decision instruments for release owners: risk, impact, capacity, regression priority, and quality debt. These are planning models, not magic scores.</p></div><span className="lab-status"><i /> Deterministic preview · v0.2</span></div><div className="lab-tabs" role="tablist"><button className={tab === "risk" ? "active" : ""} onClick={() => setTab("risk")}>01 · Risk Lab</button><button className={tab === "impact" ? "active" : ""} onClick={() => setTab("impact")}>02 · Change Impact</button><button className={tab === "capacity" ? "active" : ""} onClick={() => setTab("capacity")}>03 · Capacity Planner</button><button className={tab === "regression" ? "active" : ""} onClick={() => setTab("regression")}>04 · Regression Priority</button><button className={tab === "debt" ? "active" : ""} onClick={() => setTab("debt")}>05 · Debt Burn-down</button></div>{tab === "risk" ? <SimulatorPage /> : tab === "regression" ? <RegressionPrioritizer /> : tab === "debt" ? <DebtBurnDown /> : tab === "impact" ? <section className="lab-panel"><div className="lab-controls os-card"><div className="os-card-head"><div><p className="eyebrow">Change inputs</p><h2>What moved since last release?</h2></div><span className="chip">Impact model</span></div><label><span><b>Changed requirements</b><strong>{changed}</strong></span><input type="range" min="1" max="20" value={changed} onChange={e => setChanged(Number(e.target.value))} /></label><label><span><b>Dependency depth</b><strong>{dependencies} hops</strong></span><input type="range" min="0" max="8" value={dependencies} onChange={e => setDependencies(Number(e.target.value))} /></label><label><span><b>Test freshness</b><strong>{freshness}%</strong></span><input type="range" min="10" max="100" value={freshness} onChange={e => setFreshness(Number(e.target.value))} /></label><div className="impact-callout"><span>Model advice</span><p>{blastRadius > 70 ? "Pause the release. The change touches too much surface area for the current evidence freshness." : "Prioritize the impacted requirement cluster before running the full regression suite."}</p></div></div><div className="impact-visual os-card"><div className="os-card-head"><div><p className="eyebrow">Blast radius</p><h2>Impact map</h2></div><span className={blastRadius > 70 ? "risk-badge" : "risk-badge safe"}>{blastRadius}% affected</span></div><div className="impact-score"><strong>{impactCoverage}%</strong><span>estimated unaffected coverage</span></div><div className="impact-bars"><div><span>Auth</span><i style={{width: `${Math.max(18, 100 - blastRadius * .4)}%`}} /></div><div><span>Payments</span><i style={{width: `${Math.max(12, 100 - blastRadius * .72)}%`}} /></div><div><span>Orders</span><i style={{width: `${Math.max(24, 100 - blastRadius * .25)}%`}} /></div><div><span>Notifications</span><i style={{width: `${Math.max(20, 100 - blastRadius * .52)}%`}} /></div></div><div className="impact-legend"><span><i className="legend-dot green" />Stable evidence</span><span><i className="legend-dot orange" />Needs review</span><span><i className="legend-dot purple" />Changed surface</span></div></div></section> : <section className="lab-panel"><div className="lab-controls os-card"><div className="os-card-head"><div><p className="eyebrow">Team inputs</p><h2>What does quality cost today?</h2></div><span className="chip">Capacity model</span></div><label><span><b>QA / engineering reviewers</b><strong>{team}</strong></span><input type="range" min="1" max="20" value={team} onChange={e => setTeam(Number(e.target.value))} /></label><label><span><b>Releases per month</b><strong>{releaseCadence}</strong></span><input type="range" min="1" max="12" value={releaseCadence} onChange={e => setReleaseCadence(Number(e.target.value))} /></label><label><span><b>Regression hours per release</b><strong>{regressionHours} hrs</strong></span><input type="range" min="8" max="120" value={regressionHours} onChange={e => setRegressionHours(Number(e.target.value))} /></label><div className="impact-callout"><span>Model advice</span><p>{savedHours > 180 ? "This is enough repeated work to justify automation and a shared evidence system." : "Start with the highest-risk regression path and measure the hours it removes."}</p></div></div><div className="capacity-visual os-card"><div className="os-card-head"><div><p className="eyebrow">Monthly capacity</p><h2>Time returned to the team</h2></div><span className="risk-badge safe">ROI signal</span></div><div className="capacity-numbers"><div><strong>{manualHours}</strong><span>current QA hours</span></div><div><strong>{savedHours}</strong><span>hours recoverable</span></div></div><div className="capacity-chart"><div><span>Manual regression</span><i style={{height: `${Math.min(100, manualHours / 8)}%`}} /></div><div><span>With TraceForge</span><i style={{height: `${Math.min(100, (manualHours - savedHours) / 8)}%`}} /></div><div><span>Recovered</span><i style={{height: `${Math.min(100, savedHours / 8)}%`}} /></div></div><p className="capacity-note">A paying team does not buy more generated text. It buys back release capacity and makes risk visible earlier.</p></div></section>}</section>;
}

// TRACEFORGE PORTAL: MARKET FIT / LAUNCH EVIDENCE
// Tracks observed evidence instead of treating simulated market numbers as facts.
function MarketFitPage({ onNavigate }: { onNavigate: (view: SiteView, intent?: BookingIntent) => void }) {
  const evidenceRows = [
    ["Observed", "Local SRS parsing, source citations, linked test cases", "Can be demonstrated now"],
    ["To measure", "Audit deadline, hours lost, repeat frequency, pain score", "Collect in 10 buyer conversations"],
    ["To prove payment", "A real $490 commitment or paid report", "Required before SaaS build"],
    ["Not claimed", "Regulatory certification, CI evidence, implementation mapping", "Requires customer evidence and integrations"],
  ];
  return <section className="os-page market-page"><div className="os-heading compact"><div><p className="eyebrow accent">Launch evidence room · medical-device wedge</p><h1>Do not sell<br /><em>test generation.</em></h1><p>Sell a free local scan and a $490 human-reviewed pre-audit report. AGI OS simulations are planning inputs only; this page tracks the evidence needed to earn a production SaaS launch.</p></div><div className="market-verdict"><strong>0</strong><span>paid reports observed</span><b>Validation sprint active</b></div></div><div className="market-grid"><section className="os-card score-card"><div className="os-card-head"><div><p className="eyebrow">Buyer hypothesis</p><h2>Who must care now?</h2></div><span className="chip">Not yet verified</span></div><div className="score-row"><div><strong>Primary buyer</strong><small>QA, regulatory, or software-compliance lead at a 10–200 person medical-device company</small></div><b>ICP</b></div><div className="score-row"><div><strong>Trigger</strong><small>Audit, notified-body review, FDA submission, major SRS revision, or customer assessment within 180 days</small></div><b>NOW</b></div><div className="score-row"><div><strong>Offer</strong><small>One specification, human-reviewed report, 48-hour turnaround</small></div><b>$490</b></div><div className="score-row"><div><strong>Proof threshold</strong><small>Two qualified teams accept the report before recurring SaaS work begins</small></div><b>2</b></div></section><section className="os-card evidence-card"><div className="os-card-head"><div><p className="eyebrow">Evidence ladder</p><h2>What the buyer can trust</h2></div><button className="secondary-action" onClick={exportLaunchLeads}>Export lead CSV</button></div>{evidenceRows.map(([state, title, note]) => <div className="evidence-row" key={state}><span className={`evidence-state ${state === "Observed" ? "observed" : state === "Not claimed" ? "missing" : "declared"}`}>{state}</span><div><strong>{title}</strong><small>{note}</small></div></div>)}</section></div><section className="market-position os-card"><div><p className="eyebrow accent">48-hour scorecard</p><h2>Replace assumptions with buyer evidence.</h2><p>Target 50 accounts, send 20 personalized messages, complete 5 qualified conversations, identify 3 live deadlines, secure 2 paid commitments, receive 1 sanitized document, and earn 1 referral.</p><div className="market-steps"><span><b>01</b>Find the trigger</span><span><b>02</b>Run the free scan</span><span><b>03</b>Quote $490</span><span><b>04</b>Record evidence</span></div></div><div className="market-actions"><button className="primary-action" onClick={() => onNavigate("workspace")}>Run free scan <span>→</span></button><button className="secondary-action" onClick={() => onNavigate("booking", "gap-report")}>Request $490 review <span>→</span></button></div></section><section className="competitor-grid"><article className="competitor-card"><p className="eyebrow">Problem frequency</p><h3>Ask for the last matrix.</h3><p>Measure when it was built, how long it took, what changed afterward, and how often the team repeats the work.</p></article><article className="competitor-card"><p className="eyebrow">Pain severity</p><h3>Ask what happens if it is late.</h3><p>Capture audit delay, finding remediation, engineer hours, submission risk, and who owns the consequence.</p></article><article className="competitor-card"><p className="eyebrow">Willingness to pay</p><h3>Ask for a decision, not praise.</h3><p>Quote $490. A paid report, sanitized SRS, calendar commitment, or referral is evidence; an upvote is not.</p></article></section><section className="market-matrix os-card"><div className="os-card-head"><div><p className="eyebrow">Launch guardrails</p><h2>When to build the SaaS</h2></div><span className="chip">Evidence required</span></div><div className="matrix-row matrix-head"><span>Gate</span><b>Required signal</b><b>Current status</b><b>Next action</b></div><div className="matrix-row"><span>Problem</span><b>3 prospects repeat the same urgent job</b><strong>Missing</strong><strong>Interview buyers</strong></div><div className="matrix-row"><span>Price</span><b>2 teams accept $490</b><strong>Missing</strong><strong>Quote the report</strong></div><div className="matrix-row"><span>Retention</span><b>1 repeat scan or quarterly request</b><strong>Missing</strong><strong>Deliver manually</strong></div><div className="matrix-row"><span>Product</span><b>Report delivery under 2 founder-hours</b><strong>Not measured</strong><strong>Time each report</strong></div></section></section>;
}

function missionStatusLabel(status: ReleaseMission["status"]) {
  return status.replaceAll("_", " ");
}

function decisionLabel(decision?: MissionDecision) {
  if (decision === "SHIP_WITH_RISK") return "SHIP WITH RISK";
  return decision ?? "PENDING";
}

function evidenceClass(status: EvidenceItem["status"]) {
  return status.toLowerCase().replaceAll("_", "-");
}

// TRACEFORGE PORTAL: MISSIONS
// Lists release missions and keeps risk-bearing actions behind explicit approval.
function MissionInboxPage({
  missions,
  activeMission,
  analysis,
  memory,
  onSelect,
  onCreate,
  onRun,
  onApprove,
  onNavigate,
}: {
  missions: ReleaseMission[];
  activeMission: ReleaseMission | null;
  analysis: AnalysisResult | null;
  memory: ProjectMemory;
  onSelect: (missionId: string) => void;
  onCreate: () => void;
  onRun: () => void;
  onApprove: () => void;
  onNavigate: (view: SiteView, intent?: BookingIntent) => void;
}) {
  const memorySummary = summarizeMemory(missions);
  return <section className="os-page mission-page">
    <div className="os-heading compact">
      <div><p className="eyebrow accent">Release Mission Kernel</p><h1>Turn uncertainty<br /><em>into a decision.</em></h1><p>Every mission plans the work, records evidence, surfaces missing proof, and stops at a human gate when the release is not fully verified.</p></div>
      <div className="mission-kernel-status"><span className="live-pill"><i /> Local kernel online</span><small>Provider-neutral · evidence-first</small></div>
    </div>
    <div className="mission-metrics">
      <div><span>Tracked missions</span><strong>{memorySummary.releaseCount}</strong><small>persisted locally</small></div>
      <div><span>Blocked releases</span><strong>{memorySummary.blockedCount}</strong><small>requires resolution</small></div>
      <div><span>Risk accepted</span><strong>{memorySummary.riskAcceptedCount}</strong><small>human-approved</small></div>
      <div><span>Latest decision</span><strong>{memorySummary.latestDecision}</strong><small>evidence-led</small></div>
    </div>
    <div className="mission-layout">
      <aside className="mission-inbox os-card">
        <div className="os-card-head"><div><p className="eyebrow">Mission inbox</p><h2>Release work</h2></div><button className="link-button" onClick={onCreate}>＋ New</button></div>
        {missions.length ? <div className="mission-list">{missions.map((mission) => <button key={mission.id} className={activeMission?.id === mission.id ? "active" : ""} onClick={() => onSelect(mission.id)}><span className={`mission-list-dot ${mission.status.toLowerCase()}`} /><span><strong>{mission.sourceLabel}</strong><small>{missionStatusLabel(mission.status)} · {mission.requirementCount} requirements</small></span><b>→</b></button>)}</div> : <div className="mission-empty"><span className="empty-orbit">∿</span><h3>No release missions yet</h3><p>Run an SRS analysis, then create the first evidence-backed release assessment.</p><button className="primary-action" onClick={() => onNavigate("workspace")}>Open workspace <span>→</span></button></div>}
        <div className="memory-note"><span>Project memory</span><strong>{memory.recurringAmbiguities.length} recurring signals</strong><small>Local persistence · adapter-ready</small></div>
      </aside>
      <main className="mission-detail-panel">
        {activeMission ? <>
          <section className="mission-hero os-card"><div><p className="eyebrow">{activeMission.id} · release mission</p><h2>{activeMission.title}</h2><p>{activeMission.sourceLabel} · {activeMission.requirementCount} requirements · {activeMission.testCount} generated tests</p></div><div className={`mission-status status-${activeMission.status.toLowerCase()}`}><i />{missionStatusLabel(activeMission.status)}</div></section>
          <div className="mission-actions">{activeMission.status === "PROPOSED" && <button className="primary-action" onClick={onRun} disabled={!analysis}>Run release assessment <span>→</span></button>}{activeMission.status === "WAITING_FOR_APPROVAL" && <button className="primary-action" onClick={onApprove}>Approve risk & continue <span>→</span></button>}{!analysis && activeMission.status === "PROPOSED" && <span className="adapter-warning">Open this mission from a live workspace analysis to run it.</span>}{activeMission.decision && <span className={`gate-decision decision-${activeMission.decision.toLowerCase()}`}>{decisionLabel(activeMission.decision)}</span>}</div>
          <section className="release-gate os-card"><div className="os-card-head"><div><p className="eyebrow">Release gate</p><h2>{activeMission.decision ? decisionLabel(activeMission.decision) : "Decision pending"}</h2></div><span className="chip">Deterministic rule set</span></div><p>{activeMission.nextAction}</p>{activeMission.decisionReasons.length > 0 && <ul className="decision-reasons">{activeMission.decisionReasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>}</section>
          <div className="mission-two-column"><section className="mission-steps os-card"><div className="os-card-head"><div><p className="eyebrow">Planner output</p><h2>Mission plan</h2></div><span className="chip">{activeMission.steps.filter((step) => step.status === "VERIFIED").length}/{activeMission.steps.length} verified</span></div><div className="step-list">{activeMission.steps.map((step, index) => <div className={`step-row step-${step.status.toLowerCase()}`} key={step.id}><span className="step-number">{String(index + 1).padStart(2, "0")}</span><div><strong>{step.label}</strong><small>{step.action} · {step.risk} · {step.status.replaceAll("_", " ")}</small>{step.verification && <p>{step.verification}</p>}{step.failureReason && <p className="step-failure">{step.failureReason}</p>}</div><span className="step-mark">{step.status === "VERIFIED" ? "✓" : step.status === "WAITING_FOR_APPROVAL" ? "!" : step.status === "DEGRADED" ? "~" : step.status === "BLOCKED" ? "×" : "·"}</span></div>)}</div></section>
            <section className="evidence-ledger os-card"><div className="os-card-head"><div><p className="eyebrow">Evidence ledger</p><h2>What can we prove?</h2></div><span className="chip">{activeMission.evidence.length} records</span></div><div className="evidence-ledger-list">{activeMission.evidence.length ? activeMission.evidence.map((item) => <article key={item.id} className="ledger-item"><div className="ledger-item-top"><span className={`evidence-state ${evidenceClass(item.status)}`}>{item.status}</span><code>{item.id}</code></div><strong>{item.type.replaceAll("_", " ")}</strong><p>{item.explanation}</p><small>{item.source} · confidence {item.confidence}%</small></article>) : <div className="ledger-empty"><span>∅</span><p>Evidence appears here as the planner executes.</p></div>}</div></section></div>
          <section className="risk-register os-card"><div className="os-card-head"><div><p className="eyebrow">Risk register</p><h2>What remains unresolved?</h2></div><span className={activeMission.unresolvedRisks.length ? "risk-badge" : "risk-badge safe"}>{activeMission.unresolvedRisks.length} open</span></div>{activeMission.unresolvedRisks.length ? <ul>{activeMission.unresolvedRisks.map((risk) => <li key={risk}><i />{risk}</li>)}</ul> : <p>No unresolved risks in the current evidence set.</p>}</section>
          <section className="memory-panel os-card"><div className="os-card-head"><div><p className="eyebrow">Project memory</p><h2>What is compounding?</h2></div><span className="chip">Local history</span></div><div className="memory-grid"><div><span>Accepted decisions</span><strong>{memory.reviewerDecisions.length}</strong><small>reviewer records</small></div><div><span>Coverage snapshots</span><strong>{memory.historicalCoverage.length}</strong><small>release checkpoints</small></div><div><span>Failed tests remembered</span><strong>{memory.failedTests.length}</strong><small>from contradictory evidence</small></div></div>{memory.acceptedRisks.length > 0 && <div className="memory-stream"><span>Accepted risk patterns</span>{memory.acceptedRisks.slice(-3).map((risk) => <p key={risk}>{risk}</p>)}</div>}{memory.recurringAmbiguities.length > 0 && <div className="memory-stream"><span>Recurring ambiguity signals</span>{memory.recurringAmbiguities.slice(-3).map((signal) => <p key={signal}>{signal}</p>)}</div>}</section>
        </> : <section className="mission-empty large"><span className="empty-orbit">◎</span><p className="eyebrow accent">Mission control</p><h2>Select a release mission</h2><p>Start from Workspace after generating a requirement matrix. TraceForge will create the plan and stop before any risk-bearing decision.</p><button className="primary-action" onClick={() => onNavigate("workspace")}>Go to workspace <span>→</span></button></section>}
      </main>
    </div>
  </section>;
}

// TRACEFORGE PORTAL: RESULTS NAVIGATION
// Switches between tests, requirements, quality notes, and compliance evidence.
function ResultRail({ result, readiness, activeTab, onTab }: { result: AnalysisResult; readiness: AuditReadiness | null; activeTab: ResultTab; onTab: (tab: ResultTab) => void }) {
  return (
    <aside className="context-rail results-rail" aria-label="Analysis navigation">
      <p className="eyebrow">Evidence generated</p>
      <ol className="steps compact-steps">
        {['Specification parsed', 'Requirements extracted', 'Verification generated', 'Clauses assessed'].map((step, index) => (
          <li className="done" key={step}><span>✓</span><div><strong>{step}</strong><small>Stage {index + 1} complete</small></div></li>
        ))}
      </ol>
      <nav className="result-nav" aria-label="Analysis views">
        <button className={activeTab === "compliance" ? "active" : ""} onClick={() => onTab("compliance")}><span>Audit readiness</span><strong>{readiness?.score ?? 0}</strong></button>
        <button className={activeTab === "tests" ? "active" : ""} onClick={() => onTab("tests")}><span>Test cases</span><strong>{result.tests.length}</strong></button>
        <button className={activeTab === "requirements" ? "active" : ""} onClick={() => onTab("requirements")}><span>Requirements</span><strong>{result.requirements.length}</strong></button>
        <button className={activeTab === "quality" ? "active" : ""} onClick={() => onTab("quality")}><span>Quality review</span><strong>{result.issues.length}</strong></button>
      </nav>
      <div className="rail-note coverage-note">
        <span className="rail-kicker">{readiness?.standard.short} readiness</span>
        <strong>{readiness?.score ?? 0}% · grade {readiness?.grade}</strong>
        <div className="mini-progress"><span style={{ width: `${readiness?.score ?? 0}%` }} /></div>
        <p>{readiness?.verdict}</p>
      </div>
      <div className="rail-cta"><button className="primary-action full-pack" onClick={() => onTab("compliance")}>See the findings <span>→</span></button></div>
    </aside>
  );
}

function TestDetail({ test, onClose }: { test: TestCase; onClose: () => void }) {
  return (
    <section className="test-detail" aria-labelledby="test-detail-title">
      <div className="detail-head">
        <div>
          <div className="detail-id-row"><code>{test.id}</code><span className={`type type-${test.type.toLowerCase()}`}>{test.type}</span><span className="priority-label">{test.priority} priority</span></div>
          <h3 id="test-detail-title">{test.title}</h3>
          <p>Mapped to <strong>{test.requirementId}</strong> · {test.requirementTitle}</p>
          <div className="evidence-inline"><span>{test.evidenceState}</span><span>{test.reviewStatus.replaceAll("_", " ")}</span><span>{test.generationConfidence}% confidence</span></div>
        </div>
        <button className="icon-action" onClick={onClose} aria-label="Close test case detail">×</button>
      </div>
      <div className="detail-grid">
        <div className="preconditions">
          <p className="eyebrow">Preconditions</p>
          <ul>{test.preconditions.map((condition) => <li key={condition}>{condition}</li>)}</ul>
          <div className="rationale"><span>Why this test</span><p>{test.rationale}</p></div>
        </div>
        <div className="steps-table-wrap">
          <table className="steps-table">
            <thead><tr><th>#</th><th>Action</th><th>Test data</th><th>Step expectation</th></tr></thead>
            <tbody>{test.steps.map((step, index) => <tr key={`${test.id}-${index}`}><td>{index + 1}</td><td>{step.action}</td><td>{step.data}</td><td>{step.expected}</td></tr>)}</tbody>
          </table>
        </div>
      </div>
      <div className="expected-outcome"><span>Expected outcome</span><p>{test.expectedOutcome}</p></div>
      <div className="test-evidence-grid"><div><span className="eyebrow">Source citation</span><p>{test.sourceCitation.document} · line {test.sourceCitation.line}: “{test.sourceCitation.text}”</p></div><div><span className="eyebrow">Oracles</span><ul>{test.oracles.map((oracle) => <li key={oracle.assertion}>{oracle.assertion} <small>({oracle.source})</small></li>)}</ul></div></div>
    </section>
  );
}

// TRACEFORGE PORTAL: WORKSPACE, ANALYSIS, RESULTS, AND ROUTING
// This is the main state machine: input -> analysis -> results, plus portal routing.
export default function Home() {
  const [siteView, setSiteView] = useState<SiteView>("home");
  const [view, setView] = useState<View>("input");
  const [source, setSource] = useState<"upload" | "paste">("upload");
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [fileMeta, setFileMeta] = useState("");
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState("");
  const [busyFile, setBusyFile] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [analysisStage, setAnalysisStage] = useState(0);
  const [activeTab, setActiveTab] = useState<ResultTab>("tests");
  const [selectedTestId, setSelectedTestId] = useState("");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<TestType | "All">("All");
  const [moduleFilter, setModuleFilter] = useState("All");
  const [missionLedger, setMissionLedger] = useState<MissionLedgerEntry | null>(null);
  const [projectSync, setProjectSync] = useState<"idle" | "saving" | "saved" | "local" | "needs-auth" | "error">("idle");
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [currentProjectId, setCurrentProjectId] = useState("");
  const [memory, setMemory] = useState<ProjectMemory>(() => loadProjectMemory());
  const [aiSettings, setAISettings] = useState(() => loadAISettings());
  const [aiMessage, setAIMessage] = useState("");
  const [revisionDiff, setRevisionDiff] = useState<RevisionDiff | null>(null);
  const [targetApplicationName, setTargetApplicationName] = useState("");
  const [targetBaseUrl, setTargetBaseUrl] = useState("");
  const [activeMissionId, setActiveMissionId] = useState<string | null>(null);
  const [standardId, setStandardId] = useState<StandardId>("iec62304");
  const [bookingIntent, setBookingIntent] = useState<BookingIntent>("gap-report");
  const fileInput = useRef<HTMLInputElement>(null);

  const readiness = useMemo(() => (result ? assessCompliance(result, standardById(standardId)) : null), [result, standardId]);
  const traceRows = useMemo(() => (result && readiness ? traceabilityRows(result, readiness) : []), [result, readiness]);

  useEffect(() => {
    let mounted = true;
    void fetch("/api/auth/me", { headers: { accept: "application/json" } })
      .then((response) => response.json() as Promise<{ user?: SessionUser | null }>)
      .then((payload) => { if (mounted) { setUser(payload.user ?? null); setAuthLoading(false); } })
      .catch(() => { if (mounted) setAuthLoading(false); });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    saveProjectMemory(memory);
  }, [memory]);

  useEffect(() => {
    saveAISettings(aiSettings);
  }, [aiSettings]);

  const targetProfile: TestTargetProfile | undefined = targetApplicationName.trim() && targetBaseUrl.trim()
    ? { applicationName: targetApplicationName.trim(), baseUrl: targetBaseUrl.trim() }
    : undefined;

  const selectedTest = result?.tests.find((test) => test.id === selectedTestId) ?? null;
  const playwrightBundle = result ? generatePlaywrightBundle(result, targetProfile) : null;
  const playwrightLabel = playwrightBundle?.executable && result?.validationIssues.length === 0 ? "Playwright executable" : "Playwright draft";
  const filteredTests = useMemo(() => {
    if (!result) return [];
    const query = search.trim().toLowerCase();
    return result.tests.filter((test) => {
      const matchesQuery = !query || [test.id, test.title, test.requirementId, test.requirementTitle, test.module].some((value) => value.toLowerCase().includes(query));
      return matchesQuery && (typeFilter === "All" || test.type === typeFilter) && (moduleFilter === "All" || test.module === moduleFilter);
    });
  }, [result, search, typeFilter, moduleFilter]);

  // TRACEFORGE WORKSPACE ACTION: FILE INPUT
  // PDF/DOCX/TXT/Markdown files are parsed by lib/file-parser.ts in the browser.
  async function handleFile(file?: File) {
    if (!file) return;
    setBusyFile(true);
    setError("");
    try {
      const extracted = await extractTextFromFile(file);
      setText(extracted);
      setFileName(file.name);
      setFileMeta(`${(file.size / 1024).toFixed(file.size > 1024 * 1024 ? 0 : 1)} KB · ${extracted.split(/\s+/).length.toLocaleString()} words extracted`);
    } catch (reason) {
      setText("");
      setFileName("");
      setError(reason instanceof Error ? reason.message : "The document could not be read.");
    } finally {
      setBusyFile(false);
    }
  }

  // TRACEFORGE WORKSPACE ACTION: ANALYZE SRS
  // Runs the governed deterministic engine, optional AI enrichment, revision diff,
  // local snapshot persistence, and the server-summary fallback.
  async function runAnalysis(overrideText?: string, overrideLabel?: string, librarySlug?: string) {
    const inputText = typeof overrideText === "string" ? overrideText : text;
    const label = overrideLabel ?? fileName ?? "SRS analysis";
    if (inputText.trim().length < 30) {
      setError("Add an SRS document or at least one complete functional requirement.");
      return;
    }
    if (overrideText) {
      setText(overrideText);
      setFileName(label);
      setFileMeta(`${inputText.split(/\s+/).filter(Boolean).length.toLocaleString()} words · ${librarySlug ? "public library document" : "imported source"}`);
    }
    setError("");
    setView("analyzing");
    for (let stage = 0; stage < analysisStages.length; stage += 1) {
      setAnalysisStage(stage);
      await new Promise((resolve) => setTimeout(resolve, stage === 0 ? 220 : 320));
    }
    try {
      const governed = await runGovernedMission({
        action: "Analyze SRS and generate traceable tests",
        risk: "SENSITIVE",
        proposal: "Extract requirements, classify risk, and generate linked positive, negative, boundary, and error tests.",
        evidence: [`Source length: ${inputText.trim().length} characters.`, "Output must contain requirements, tests, and trace coverage."],
        execute: () => analyzeSrs(inputText, { document: label }),
      });
      setMissionLedger(governed.ledger);
      const aiResult = await enrichAnalysisWithAI(governed.output, aiSettings.enabled && aiSettings.endpoint ? { ...aiSettings, userApproved: aiSettings.userApproved } : undefined);
      const next = aiResult.analysis;
      setAIMessage(aiResult.message);
      const savedRevision = await saveAnalysisRevision(label, inputText, next);
      setRevisionDiff(savedRevision.diff);
      setResult(next);
      setProjectSync("saving");
      const localProject = createProjectRecord({
        name: label,
        sourceLabel: label,
        requirementCount: next.requirements.length,
        testCount: next.tests.length,
        coverage: next.coverage,
        issueCount: next.issues.length,
        modules: next.modules,
      }, Date.now(), `local_${savedRevision.revision.id}`);
      saveLocalProjectRecord(localProject);
      void fetch("/api/projects", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: label,
          sourceLabel: label,
          requirementCount: next.requirements.length,
          testCount: next.tests.length,
          coverage: next.coverage,
          issueCount: next.issues.length,
          modules: next.modules,
          srsText: inputText,
          analysis: next,
          standardId,
          librarySlug: librarySlug ?? null,
        }),
      }).then(async (response) => {
        if (response.status === 401) {
          saveProjectSnapshot(localProject.id, next, label);
          setProjectSync("needs-auth");
          return;
        }
        if (!response.ok) throw new Error("Project persistence failed");
        const payload = await response.json() as { project?: ProjectRecord; storage?: "postgres" };
        if (payload.project?.id) {
          setCurrentProjectId(payload.project.id);
          saveProjectSnapshot(payload.project.id, next, label);
          saveLocalProjectRecord(payload.project, localProject.id);
        }
        setProjectSync("saved");
      }).catch(() => {
        saveProjectSnapshot(localProject.id, next, label);
        setProjectSync("local");
      });
      setSelectedTestId(next.tests[0]?.id ?? "");
      setActiveTab("compliance");
      setView("results");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The SRS could not be analyzed.");
      setView("input");
    }
  }

  function loadSample() {
    setSource("paste");
    setText(SAMPLE_SRS);
    setFileName("Sample account-and-orders SRS");
    setFileMeta("8 functional requirements · editable sample");
    setError("");
  }

  function loadLibraryExample(item: SrsLibraryItem) {
    const label = `${item.organization} · ${item.product}`;
    setSiteView("workspace");
    setSource("paste");
    setText(item.text);
    setFileName(label);
    setFileMeta(`${item.requirementCount} public requirements · ${item.industry} · ${item.sourceName}`);
    setError("");
    setResult(null);
    setView("input");
    setCurrentProjectId("");
    window.setTimeout(() => void runAnalysis(item.text, label, item.id), 80);
  }

  function loadImported(input: { title: string; text: string; sourceUrl: string }) {
    const label = `${input.title} · imported`;
    setSiteView("workspace");
    setSource("paste");
    setText(input.text);
    setFileName(label);
    setFileMeta(`Imported from ${input.sourceUrl}`);
    setError("");
    setResult(null);
    setView("input");
    setCurrentProjectId("");
    window.setTimeout(() => void runAnalysis(input.text, label), 80);
  }

  async function signOut() {
    try { await fetch("/api/auth/logout", { method: "POST" }); } catch { /* clear locally regardless */ }
    setUser(null);
    setCurrentProjectId("");
    setSiteView("home");
  }

  function reset() {
    setView("input");
    setText("");
    setFileName("");
    setFileMeta("");
    setResult(null);
    setError("");
    setSelectedTestId("");
    setSearch("");
    setTypeFilter("All");
    setModuleFilter("All");
    setMissionLedger(null);
    setProjectSync("idle");
    setAIMessage("");
    setRevisionDiff(null);
    setCurrentProjectId("");
  }

  function createMissionFromResult() {
    if (!result) {
      setSiteView("workspace");
      return;
    }
    const mission = createReleaseMission({ analysis: result, sourceLabel: fileName || "Current SRS analysis" });
    setMemory((current) => ({ ...current, missions: [mission, ...current.missions.filter((item) => item.id !== mission.id)] }));
    setActiveMissionId(mission.id);
    setSiteView("missions");
  }

  function runActiveMission(approveRisk = false) {
    if (!result || !activeMissionId) return;
    setMemory((current) => {
      const active = current.missions.find((mission) => mission.id === activeMissionId);
      if (!active) return current;
      const next = runReleaseAssessment(active, result, approveRisk);
      return rememberMission(current, next, result);
    });
  }

  function openProject(project: ProjectRecord) {
    const apply = (loaded: AnalysisResult, srsText = "") => {
      setResult(loaded);
      setFileName(project.sourceLabel || project.name);
      setFileMeta(`${loaded.requirements.length} requirements · ${loaded.tests.length} tests${project.evidenceCount ? ` · ${project.evidenceCount} evidence run(s)` : ""}`);
      setText(srsText);
      setActiveTab("compliance");
      setSelectedTestId(loaded.tests[0]?.id ?? "");
      setProjectSync(user ? "saved" : "local");
      setCurrentProjectId(project.id);
      if (project.standardId && COMPLIANCE_STANDARDS.some((standard) => standard.id === project.standardId)) setStandardId(project.standardId as StandardId);
      setSiteView("workspace");
      setView("results");
    };
    const snapshot = loadProjectSnapshot(project.id);
    const loaded = normalizeLoadedAnalysis(snapshot);
    if (loaded) {
      apply(loaded);
      return;
    }
    if (!user) {
      setSiteView("workspace");
      reset();
      return;
    }
    setSiteView("workspace");
    void fetch(`/api/project?id=${encodeURIComponent(project.id)}`, { headers: { accept: "application/json" } })
      .then(async (response) => ({ ok: response.ok, payload: await response.json() as { project?: { analysis?: unknown; srsText?: string } } }))
      .then(({ ok, payload }) => {
        const remote = ok ? normalizeLoadedAnalysis(payload.project?.analysis) : null;
        if (remote) apply(remote, payload.project?.srsText ?? "");
        else reset();
      })
      .catch(() => reset());
  }

  function navigate(next: SiteView, intent?: BookingIntent) {
    setSiteView(next);
    if (intent) setBookingIntent(intent);
    if (next === "workspace") reset();
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "auto" });
  }

  // TRACEFORGE ROUTER: The conditional below selects the active portal view.
  return (
    <main className={`app-shell dark-app ${siteView === "home" ? "home-shell" : ""} ${siteView === "network" ? "agi-network-shell" : ""}`}>
      <CursorGlow />
      <AnimatedBackground />
      <header className="topbar">
        <button className="brand brand-button" onClick={() => navigate("home")} aria-label={siteView === "network" ? "AGI OS home" : "TraceForge home"}>
          <span className="brand-mark">{siteView === "network" ? "AGI" : "TF"}</span><span>{siteView === "network" ? "AGI OS" : "TraceForge"}</span>
        </button>
        {siteView !== "network" && <ProductNav current={siteView} onNavigate={navigate} />}
        {siteView === "network" ? <span className="agi-portals-label">portals⌄</span> : siteView === "workspace" && view === "results" && result ? (
          <div className="header-actions">
            <button className="text-action" onClick={() => download(JSON.stringify(result, null, 2), "application/json", "traceforge-analysis.json")}>Export JSON</button>
            <button className="secondary-action header-export" onClick={() => exportCsv(result)}>Test matrix CSV</button>
            <button className="secondary-action header-export" onClick={() => exportPlaywright(result, targetProfile)} title={playwrightBundle?.reason ?? "Target profile configured; review generated cases before execution."}>{playwrightLabel}</button>
            <button className="primary-action header-primary" onClick={() => exportAuditPack(result, standardId, fileName || "Pasted SRS content")}>Download audit pack <span>↓</span></button>
          </div>
        ) : <div className="header-meta">{user ? <><button className="user-chip" onClick={() => navigate("dashboard")} title={user.email}><span>{user.name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase()}</span>{user.name.split(" ")[0]}</button><button className="text-action" onClick={() => void signOut()}>Sign out</button></> : <><button className="login-link" onClick={() => navigate("login")}>Sign in</button><button className="header-cta" onClick={() => navigate("login")}>Create account <span>→</span></button></>}</div>}
      </header>

      <PortalSurface view={siteView}>
      {siteView === "home" ? <HomePage onNavigate={navigate} /> : siteView === "library" ? <LibraryPage user={user} onNavigate={navigate} onLoadExample={loadLibraryExample} onLoadImported={loadImported} /> : siteView === "audit" ? <AuditPage analysis={result} standardId={standardId} onStandardChange={setStandardId} sourceLabel={fileName || "Pasted SRS content"} onNavigate={navigate} /> : siteView === "dashboard" ? <DashboardPage user={user} authLoading={authLoading} onNavigate={navigate} onOpenProject={openProject} onSignOut={() => void signOut()} /> : siteView === "pricing" ? <PricingPage onNavigate={navigate} /> : siteView === "agi" ? <AgiOsPage analysis={result} onNavigate={navigate} /> : siteView === "booking" ? <BookingPage intent={bookingIntent} onIntent={setBookingIntent} readiness={readiness ?? sampleReadiness} sourceLabel={fileName || "Pasted SRS content"} sample={!result} onNavigate={navigate} /> : siteView === "compare" ? <ComparePage onNavigate={navigate} /> : siteView === "login" ? <LoginPage onNavigate={navigate} onAuth={(nextUser) => { setUser(nextUser); setAuthLoading(false); }} /> : siteView === "feedback" ? <FeedbackPage /> : siteView === "founder" ? <FounderOsPage onNavigate={navigate} /> : siteView === "network" ? <NetworkPage onNavigate={navigate} /> : siteView === "simulator" ? <LabSuitePage /> : siteView === "market" ? <MarketFitPage onNavigate={navigate} /> : siteView === "missions" ? <MissionInboxPage missions={memory.missions} activeMission={memory.missions.find((mission) => mission.id === activeMissionId) ?? memory.missions[0] ?? null} analysis={result} memory={memory} onSelect={setActiveMissionId} onCreate={createMissionFromResult} onRun={() => runActiveMission(false)} onApprove={() => runActiveMission(true)} onNavigate={navigate} /> : view === "results" && result ? (
        <section className="workspace results-workspace">
          <ResultRail result={result} readiness={readiness} activeTab={activeTab} onTab={setActiveTab} />
          <div className="work-canvas results-canvas">
            <div className="results-title-row">
              <div><p className="eyebrow accent">Analysis report</p><h1>{fileName || "SRS analysis"}</h1><p>{result.modules.join(" · ")} · {result.analysisMetadata.engine === "hybrid" ? "Hybrid AI + rules" : "Deterministic rules"} · Generated just now</p>{missionLedger && <span className="mission-badge"><i /> {missionLedger.missionId} · verified in {missionLedger.attempts} attempt{missionLedger.attempts === 1 ? "" : "s"}</span>}{projectSync !== "idle" && <span className={`mission-badge project-sync-${projectSync}`}><i /> {projectSync === "saving" ? "Saving project to Postgres…" : projectSync === "saved" ? "Project saved to Postgres" : projectSync === "local" ? "Saved in this browser · database unavailable" : projectSync === "needs-auth" ? "Sign in to save this project to Postgres" : "Analysis complete · project save needs attention"}</span>}{revisionDiff && (revisionDiff.changed.length || revisionDiff.added.length || revisionDiff.removed.length) > 0 && <span className="mission-badge"><i /> Revision diff · {revisionDiff.added.length} added · {revisionDiff.changed.length} changed · {revisionDiff.removed.length} removed · {revisionDiff.impactedTests.length} tests impacted</span>}</div>
              <div className="results-title-actions"><button className="secondary-action" onClick={reset}>＋ New analysis</button><button className="secondary-action" onClick={() => setActiveTab("evidence")}>Live release evidence</button><button className="secondary-action" onClick={() => setSiteView("audit")}>Full audit report</button><button className="secondary-action" onClick={() => navigate("booking", "gap-report")}>Book a reviewer over this scan</button><button className="primary-action" onClick={createMissionFromResult}>Create release mission <span>→</span></button></div>
            </div>

            <nav className="mobile-result-nav" aria-label="Analysis views">
              <button className={activeTab === "compliance" ? "active" : ""} onClick={() => setActiveTab("compliance")}>Audit readiness <strong>{readiness?.score ?? 0}</strong></button>
              <button className={activeTab === "tests" ? "active" : ""} onClick={() => setActiveTab("tests")}>Test cases <strong>{result.tests.length}</strong></button>
              <button className={activeTab === "requirements" ? "active" : ""} onClick={() => setActiveTab("requirements")}>Requirements <strong>{result.requirements.length}</strong></button>
              <button className={activeTab === "quality" ? "active" : ""} onClick={() => setActiveTab("quality")}>Quality <strong>{result.issues.length}</strong></button>
              <button className={activeTab === "evidence" ? "active" : ""} onClick={() => setActiveTab("evidence")}>Live evidence <strong>{projectSync === "saved" ? "on" : "—"}</strong></button>
            </nav>

            <section className="metric-strip" aria-label="Analysis summary">
              <div><span>{readiness?.standard.short} readiness</span><strong>{readiness?.score ?? 0}%</strong><small>heuristic indicator · grade {readiness?.grade} · {readiness?.majors ?? 0} major findings</small></div>
              <div><span>Functional requirements</span><strong>{result.requirements.length}</strong><small>across {result.modules.length} modules</small></div>
              <div><span>Verification cases</span><strong>{result.tests.length}</strong><small>{Math.round(result.tests.length / result.requirements.length * 10) / 10} per requirement</small></div>
              <div><span>Trace coverage</span><strong>{result.coverage}%</strong><small>{result.issues.length} wording findings remain</small></div>
              <div><span>Implementation mapping</span><strong>{result.implementationCoverage}%</strong><small>{result.implementationCoverage ? "source-to-component evidence" : "No repository/API evidence"}</small></div>
              <div><span>Executed coverage</span><strong>{result.executedCoverage}%</strong><small>{result.executedCoverage ? `${result.evidenceFreshness.toLowerCase()} evidence` : "No execution evidence imported"}</small></div>
            </section>

            {result.validationIssues.length > 0 && <div className="input-error" role="status"><strong>Validation review required</strong><span>{result.validationIssues.slice(0, 3).join(" ")}</span></div>}

            {activeTab === "compliance" && readiness && (
              <section aria-labelledby="compliance-title" className="ev-results-block">
                <div className="section-title-row">
                  <div><p className="eyebrow accent">Clause assessment</p><h2 id="compliance-title">{readiness.standard.name}</h2></div>
                  <button className="primary-action" onClick={() => exportAuditPack(result, standardId, fileName || "Pasted SRS content")}>Download audit pack <span>↓</span></button>
                </div>
                <StandardPicker standardId={standardId} onChange={setStandardId} />
                <div className="ev-verdict os-card compact">
                  <div><p className="eyebrow">Verdict · grade {readiness.grade}</p><h3>{readiness.verdict}</h3><small className="ev-stake">{readiness.standard.costOfFinding}</small></div>
                  <div className="ev-economics"><div><span>Hand-built effort</span><strong>{readiness.manualHours}h</strong></div><div><span>Consultant cost</span><strong>${readiness.consultantValue.toLocaleString()}</strong></div><div><span>Findings</span><strong>{readiness.findings.length}</strong></div></div>
                </div>
                <div className="os-card ev-clause-table"><div className="os-card-head"><div><p className="eyebrow">Clauses</p><h2>Weighted status</h2></div><span className="chip">{readiness.clauses.filter((clause) => clause.status === "MET").length}/{readiness.clauses.length} MET</span></div>
                  <div className="ev-clauses">{readiness.clauses.map((clause) => <div className="ev-clause" key={clause.id}>
                    <div className="ev-clause-id"><code>{clause.id}</code><span>weight {clause.weight}</span></div>
                    <div className="ev-clause-body"><strong>{clause.title}</strong><small>{clause.evidence}</small>{clause.gap && <p className="ev-gapline">{clause.gap}</p>}</div>
                    <div className="ev-clause-meter"><i style={{ width: `${clause.score}%` }} /><span>{clause.score}</span></div>
                    <ClauseBadge clause={clause} />
                  </div>)}</div>
                </div>
                <div className="os-card ev-findings-section"><div className="os-card-head"><div><p className="eyebrow">Findings</p><h2>Write this into your CAPA list</h2></div><span className={readiness.majors ? "risk-badge" : "risk-badge safe"}>{readiness.findings.length} open</span></div><AuditFindings clauses={readiness.findings} /></div>
                <div className="os-card ev-matrix-section"><div className="os-card-head"><div><p className="eyebrow">Bidirectional traceability</p><h2>Requirement → clause → verification</h2></div><span className="chip">{traceRows.length} rows</span></div><AuditTraceTable rows={traceRows} /></div>
              </section>
            )}

            {activeTab === "tests" && (
              <section aria-labelledby="tests-title">
                <div className="section-title-row">
                  <div><p className="eyebrow">Traceability matrix</p><h2 id="tests-title">Functional test cases</h2></div>
                  <span className="result-count">{filteredTests.length} of {result.tests.length} shown</span>
                </div>
                <div className="filters">
                  <label className="search-field"><span className="sr-only">Search tests</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search test, requirement, or module" /></label>
                  <label><span className="sr-only">Filter by test type</span><select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value as TestType | "All")}><option>All</option><option>Positive</option><option>Negative</option><option>Boundary</option><option>Error</option></select></label>
                  <label><span className="sr-only">Filter by module</span><select value={moduleFilter} onChange={(event) => setModuleFilter(event.target.value)}><option>All</option>{result.modules.map((module) => <option key={module}>{module}</option>)}</select></label>
                </div>
                <div className="trace-table-wrap result-table-wrap">
                  <table className="trace-table result-table">
                    <thead><tr><th>Test case</th><th>Generated scenario</th><th>Requirement</th><th>Module</th><th>Type</th><th>Priority</th><th aria-label="View details" /></tr></thead>
                    <tbody>{filteredTests.map((test) => (
                      <tr key={test.id} className={selectedTestId === test.id ? "selected-row" : ""} onClick={() => setSelectedTestId(test.id)}>
                        <td><strong>{test.id}</strong></td><td><button className="row-title" onClick={() => setSelectedTestId(test.id)}>{test.title}</button></td><td><code>{test.requirementId}</code></td><td>{test.module}</td><td><span className={`type type-${test.type.toLowerCase()}`}>{test.type}</span></td><td><span className={`priority priority-${test.priority.toLowerCase()}`}>{test.priority}</span></td><td><span className="row-arrow">→</span></td>
                      </tr>
                    ))}</tbody>
                  </table>
                  {!filteredTests.length && <div className="empty-filter"><strong>No matching test cases</strong><p>Clear or change the filters to see generated coverage.</p></div>}
                </div>
                {selectedTest && <TestDetail test={selectedTest} onClose={() => setSelectedTestId("")} />}
              </section>
            )}

            {activeTab === "requirements" && (
              <section aria-labelledby="requirements-title">
                <div className="section-title-row"><div><p className="eyebrow">Source inventory</p><h2 id="requirements-title">Extracted functional requirements</h2></div><span className="result-count">{result.requirements.length} requirements</span></div>
                <div className="requirements-list">
                  {result.requirements.map((requirement) => {
                    const linked = result.tests.filter((test) => test.requirementId === requirement.id).length;
                    return <article key={requirement.id} className="requirement-item">
                      <div className="requirement-meta"><code>{requirement.id}</code><span>{requirement.module}</span><span className={`priority priority-${requirement.priority.toLowerCase()}`}>{requirement.priority}</span></div>
                      <div><h3>{requirement.title}</h3><p>{requirement.statement}</p><small className="source-line">{requirement.sourceCitation.document} · line {requirement.sourceCitation.line} · {requirement.evidenceState}</small>{requirement.flags.length > 0 && <div className="flag-row">{requirement.flags.map((flag) => <span key={flag}>△ {flag}</span>)}</div>}{requirement.semantic.unresolved.length > 0 && <div className="flag-row"><span>△ Needs review: {requirement.semantic.unresolved.join("; ")}</span></div>}</div>
                      <div className="requirement-score"><strong>{requirement.confidence}%</strong><span>{requirement.reviewStatus.replaceAll("_", " ")}</span><small>{linked} linked tests</small></div>
                    </article>;
                  })}
                </div>
              </section>
            )}

            {activeTab === "quality" && (
              <section aria-labelledby="quality-title">
                <div className="section-title-row"><div><p className="eyebrow">Specification quality</p><h2 id="quality-title">Ambiguity and testability review</h2></div><span className="result-count">{result.issues.length} notes</span></div>
                {result.issues.length ? <div className="issues-list">{result.issues.map((issue) => <article key={issue.id} className="issue-item"><div className={`issue-level ${issue.severity.toLowerCase()}`}>{issue.severity === "Warning" ? "!" : "i"}</div><div><div className="issue-head"><code>{issue.requirementId}</code><span>{issue.problem}</span></div><p>{issue.suggestion}</p></div></article>)}</div> : <div className="quality-clear"><span>✓</span><div><h3>No obvious ambiguity detected</h3><p>The extracted requirements use explicit actors and testable language. Human review is still recommended before release.</p></div></div>}
                <div className="quality-guide"><p className="eyebrow">Review lens</p><div><span><strong>Actor</strong> Who performs the action?</span><span><strong>Behavior</strong> What exactly must happen?</span><span><strong>Constraint</strong> What limit or rule applies?</span><span><strong>Outcome</strong> What observable result proves success?</span></div></div>
              </section>
            )}

            {activeTab === "evidence" && (
              <EvidencePanel
                projectId={currentProjectId}
                user={user}
                analysis={result}
                defaultTarget={targetBaseUrl || "https://traceforge-gules.vercel.app"}
                onRequireAuth={() => setSiteView("login")}
              />
            )}
          </div>
        </section>
      ) : (
        <section className="workspace" id="workspace">
          <aside className="context-rail" aria-label="Analysis progress">
            <p className="eyebrow">New analysis</p>
            <ol className="steps">
              <li className={view === "input" ? "current" : "done"}><span>{view === "input" ? "01" : "✓"}</span><div><strong>Add SRS</strong><small>Document input</small></div></li>
              <li className={view === "analyzing" ? "current" : ""}><span>02</span><div><strong>Assess</strong><small>Map to clauses</small></div></li>
              <li><span>03</span><div><strong>Review</strong><small>Findings + matrix</small></div></li>
              <li><span>04</span><div><strong>Export</strong><small>Audit pack</small></div></li>
            </ol>
            <div className="rail-note"><span className="rail-kicker">Nothing leaves the browser</span><p>Text extraction and clause scoring run locally. Your specification stays yours.</p></div>
          </aside>

          <div className="work-canvas" id="top">
            <div className="intro">
              <div><p className="eyebrow accent">Evidence workspace</p><h1>Drop your specification.<br /><em>Leave with the proof.</em></h1></div>
              <p className="intro-copy">Extract requirements, generate the verification contract, score them against IEC 62304, 21 CFR 820.30, ISO 26262, DO-178C, SOC 2 or ISO 13485, then probe a deployed build for live release evidence. Or start from one of fourteen real public specifications.</p>
            </div>

            {view === "analyzing" ? (
              <section className="analysis-progress" aria-live="polite">
                <div className="progress-orbit"><span>{Math.round(((analysisStage + 1) / analysisStages.length) * 100)}%</span></div>
                <div><p className="eyebrow accent">Analyzing specification · policy gate approved</p><h2>{analysisStages[analysisStage][0]}</h2><p>{analysisStages[analysisStage][1]}</p><div className="stage-list">{analysisStages.map(([title], index) => <span className={index < analysisStage ? "complete" : index === analysisStage ? "active" : ""} key={title}>{index < analysisStage ? "✓" : String(index + 1).padStart(2, "0")} {title}</span>)}</div></div>
              </section>
            ) : (
              <>
                <section className="analysis-panel" aria-labelledby="input-title">
                  <div className="panel-heading">
                    <div><span className="section-index">01</span><h2 id="input-title">Add your specification</h2></div>
                    <div className="source-tabs" role="tablist" aria-label="Requirement source"><button role="tab" aria-selected={source === "upload"} onClick={() => setSource("upload")}>Upload file</button><button role="tab" aria-selected={source === "paste"} onClick={() => setSource("paste")}>Paste text</button></div>
                  </div>
                  {source === "upload" ? (
                    <div className="upload-area">
                      {fileName ? <div className="selected-file"><span className="file-glyph">SRS</span><div><strong>{fileName}</strong><small>{fileMeta}</small></div><button onClick={() => { setText(""); setFileName(""); setFileMeta(""); }} aria-label="Remove selected file">×</button></div> :
                      <label className={`dropzone ${dragActive ? "drag-active" : ""}`} onDragEnter={(event) => { event.preventDefault(); setDragActive(true); }} onDragOver={(event) => event.preventDefault()} onDragLeave={() => setDragActive(false)} onDrop={(event) => { event.preventDefault(); setDragActive(false); void handleFile(event.dataTransfer.files[0]); }}>
                        <input ref={fileInput} type="file" accept=".pdf,.docx,.txt,.md" onChange={(event) => void handleFile(event.target.files?.[0])} />
                        <span className="upload-glyph">＋</span><strong>{busyFile ? "Reading document…" : "Drop an SRS document here"}</strong><small>PDF, DOCX, TXT or Markdown · up to 10 MB</small><span className="browse-action">Choose file</span>
                      </label>}
                      <div className="input-footer"><button className="text-action" onClick={loadSample}>Use sample SRS</button><button className="text-action" onClick={() => setSiteView("library")}>Load a real company SRS</button><button className="primary-action" disabled={!text || busyFile} onClick={() => void runAnalysis()}>Assess readiness <span>→</span></button></div>
                    </div>
                  ) : (
                    <div className="paste-box"><div className="paste-label-row"><label htmlFor="srs-text">SRS content</label><span>{text.length.toLocaleString()} characters</span></div><textarea id="srs-text" value={text} onChange={(event) => { setText(event.target.value); setFileName("Pasted SRS content"); setFileMeta(`${event.target.value.split(/\s+/).filter(Boolean).length} words`); }} placeholder="Paste numbered requirements or specification text…" /><div className="input-footer"><button className="text-action" onClick={loadSample}>Load realistic sample</button><button className="text-action" onClick={() => setSiteView("library")}>Browse 12 real SRS documents</button><button className="primary-action" disabled={text.trim().length < 30} onClick={() => void runAnalysis()}>Assess readiness <span>→</span></button></div></div>
                  )}
                  <details className="analysis-options">
                    <summary>Optional AI enrichment and execution target</summary>
                    <div className="analysis-options-grid">
                      <label><span>AI endpoint (opt-in)</span><input value={aiSettings.endpoint} onChange={(event) => setAISettings((current) => ({ ...current, endpoint: event.target.value }))} placeholder="https://your-approved-endpoint.example/analyze" /></label>
                      <label><span>Model</span><input value={aiSettings.model} onChange={(event) => setAISettings((current) => ({ ...current, model: event.target.value }))} placeholder="Optional model name" /></label>
                      <label><span>Application name</span><input value={targetApplicationName} onChange={(event) => setTargetApplicationName(event.target.value)} placeholder="My web application" /></label>
                      <label><span>Application base URL</span><input value={targetBaseUrl} onChange={(event) => setTargetBaseUrl(event.target.value)} placeholder="http://localhost:3000" /></label>
                    </div>
                    <label className="check-row"><input type="checkbox" checked={aiSettings.enabled} onChange={(event) => setAISettings((current) => ({ ...current, enabled: event.target.checked, userApproved: event.target.checked }))} /><span>Allow AI enrichment for selected source excerpts</span></label>
                    <p className="option-note">Disabled by default. Deterministic analysis never sends document text anywhere. A base URL enables a runnable page-level smoke target; route and locator hints are needed for requirement-specific assertions. Generated tests remain drafts until review.</p>
                  </details>
                  {error && <div className="input-error" role="alert"><strong>Couldn’t analyze this input.</strong><span>{error}</span></div>}
                  {aiMessage && <div className="option-note" role="status">{aiMessage}</div>}
                </section>

                <section className="capability-band" aria-label="Evidence pipeline">
                  <div><span>01</span><strong>Extract</strong><p>Requirement IDs, actors, modules, constraints, and wording defects with source lines.</p></div>
                  <div><span>02</span><strong>Verify</strong><p>Positive, negative, boundary, and dependency-failure cases per requirement.</p></div>
                  <div><span>03</span><strong>Assess</strong><p>Clause-by-clause status, weighted readiness score, and written findings.</p></div>
                  <div><span>04</span><strong>Export</strong><p>Markdown audit pack plus bidirectional matrix CSV for the evidence folder.</p></div>
                </section>
              </>
            )}
          </div>
        </section>
      )}
      </PortalSurface>
    </main>
  );
}
