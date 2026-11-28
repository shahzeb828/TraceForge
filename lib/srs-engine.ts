// TRACEFORGE ENGINE: REQUIREMENT EXTRACTION AND TEST GENERATION
// TypeScript domain model for requirements, evidence states, and functional tests.
export type RequirementPriority = "Critical" | "High" | "Medium" | "Low";
export type TestType = "Positive" | "Negative" | "Boundary" | "Error";
export type ReviewStatus = "READY" | "NEEDS_REVIEW" | "HUMAN_APPROVED";
export type EvidenceState = "OBSERVED" | "AI_INFERRED" | "VALIDATED" | "HUMAN_APPROVED" | "EXECUTED" | "UNVERIFIED";

export type SourceCitation = {
  document: string;
  line: number;
  endLine: number;
  text: string;
  page?: number;
  section?: string;
};

export type SemanticRequirement = {
  actor?: string;
  action?: string;
  object?: string;
  behavior: string;
  preconditions: string[];
  inputs: string[];
  constraints: string[];
  expectedResult?: string;
  failureConditions: string[];
  unresolved: string[];
};

export type TestOracle = {
  assertion: string;
  source: "requirement" | "derived" | "unresolved";
};

export type ExecutionEvidence = {
  status: "PASS" | "FAIL" | "ERROR" | "SKIPPED";
  startedAt: string;
  durationMs?: number;
  artifacts?: string[];
  message?: string;
};

export type SoftwareTarget = {
  route?: string;
  api?: string;
  component?: string;
  locatorHint?: string;
  confidence: number;
  state: EvidenceState;
};

export type Requirement = {
  id: string;
  title: string;
  statement: string;
  priority: RequirementPriority;
  module: string;
  confidence: number;
  sourceLine: number;
  flags: string[];
  sourceCitation: SourceCitation;
  semantic: SemanticRequirement;
  reviewStatus: ReviewStatus;
  evidenceState: EvidenceState;
  softwareTarget?: SoftwareTarget;
};

export type TestStep = {
  action: string;
  data: string;
  expected: string;
};

export type TestCase = {
  id: string;
  title: string;
  requirementId: string;
  requirementTitle: string;
  type: TestType;
  priority: RequirementPriority;
  module: string;
  preconditions: string[];
  steps: TestStep[];
  expectedOutcome: string;
  rationale: string;
  sourceCitation: SourceCitation;
  oracles: TestOracle[];
  generationConfidence: number;
  reviewStatus: ReviewStatus;
  evidenceState: EvidenceState;
  executable: boolean;
  execution?: ExecutionEvidence;
};

export type RequirementIssue = {
  id: string;
  requirementId: string;
  severity: "Warning" | "Review";
  problem: string;
  suggestion: string;
};

export type AnalysisResult = {
  requirements: Requirement[];
  tests: TestCase[];
  issues: RequirementIssue[];
  modules: string[];
  coverage: number;
  averageConfidence: number;
  implementationCoverage: number;
  executedCoverage: number;
  evidenceFreshness: "CURRENT" | "STALE" | "UNVERIFIED";
  validationIssues: string[];
  analysisMetadata: {
    engine: "deterministic" | "hybrid";
    promptVersion?: string;
    model?: string;
    provider?: string;
    responseHash?: string;
  };
};

export const SAMPLE_SRS = `Software Requirements Specification - Account & Orders

FR-AUTH-01: The system shall allow registered users to sign in using a verified email address and password.
FR-AUTH-02: The system must lock an account for 15 minutes after five consecutive failed login attempts.
FR-AUTH-03: Users shall be able to reset a forgotten password through a single-use email link that expires after 30 minutes.
FR-ORD-01: An authenticated customer shall add available products to a shopping cart and update quantities between 1 and 10.
FR-ORD-02: The system shall prevent checkout when any cart item is out of stock and display the affected product.
FR-PAY-01: The system must submit the final order total to the payment gateway and create an order only after payment authorization succeeds.
FR-PAY-02: If the payment gateway is unavailable, the system shall preserve the cart and show a retryable error without creating an order.
FR-NOT-01: The system should quickly send an order confirmation email after a successful purchase.`;

const moduleRules: Array<[RegExp, string, number]> = [
  [/\b(payment|payments|refund|refunds|invoice|invoices|billing|price|total|amount)\b/i, "Payments", 5],
  [/\b(email|emails|sms|notification|notifications|alert|alerts|message|messages)\b/i, "Notifications", 4],
  [/\b(cart|order|orders|checkout|product|products|inventory|stock)\b/i, "Orders", 3],
  [/\b(login|sign in|password|account|accounts|authenticate|authenticated|authentication|session|role|permission)\b/i, "Authentication", 2],
  [/\b(report|reports|dashboard|analytics|export)\b/i, "Reporting", 1],
  [/\b(upload|download|document|documents|file|files|attachment|attachments)\b/i, "Documents", 1],
  [/\b(search|filter|sort|catalog)\b/i, "Search", 1],
  [/\b(admin|administrator|configuration|setting|settings)\b/i, "Administration", 1],
];

const actionPattern = /\b(shall|must|should|will|required to|allow|allows|enable|enables|support|supports|provide|provides|display|displays|validate|validates|send|sends|prevent|prevents|calculate|calculates|generate|generates|create|creates|update|updates|delete|deletes|authenticate|authenticates|store|stores|record|records|notify|notifies|accept|accepts|reject|rejects|lock|locks|reset|resets|submit|submits|preserve|preserves)\b/i;

const ambiguousPattern = /\b(should|may|might|could|quickly|soon|user[- ]friendly|easy|simple|appropriate|adequate|reasonable|as needed|normally|generally|etc\.?|and\/or)\b/i;

function cleanText(value: string) {
  return value
    .replace(/[\t\u00a0]+/g, " ")
    .replace(/[•◦▪►]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

function detectModule(statement: string) {
  const hasIdentityWorkflow = /\b(login|sign in|password|account|accounts|authenticate|authentication|session|role|permission|reset a forgotten password|lock an account)\b/i.test(statement);
  const hasOrderWorkflow = /\b(cart|checkout|product|products|inventory|stock|shopping cart)\b/i.test(statement);
  if (hasIdentityWorkflow && !hasOrderWorkflow) return "Authentication";
  const matches = moduleRules.filter(([pattern]) => pattern.test(statement));
  if (!matches.length) return "Core";
  return matches.sort((left, right) => right[2] - left[2])[0][1];
}

function inferPriority(statement: string): RequirementPriority {
  if (/\b(security|payment|authorization|privacy|permission|delete|lock|prevent|must not|shall not)\b/i.test(statement)) return "Critical";
  if (/\b(must|shall|required)\b/i.test(statement)) return "High";
  if (/\bshould|will\b/i.test(statement)) return "Medium";
  return "Low";
}

function titleFrom(statement: string) {
  const simplified = statement
    .replace(/^((the\s+)?(system|application|platform|service|user|users|customer|customers|administrator|admin)\s+)?(shall|must|should|will|is required to|are required to|can|may)\s+/i, "")
    .replace(/[.;:]$/, "")
    .trim();
  const words = simplified.split(/\s+/).slice(0, 11);
  const title = words.join(" ");
  return title ? title.charAt(0).toUpperCase() + title.slice(1) : "Functional behavior";
}

function makeRequirementId(raw: string, module: string, index: number, used: Set<string>) {
  const explicit = raw.match(/^\s*(?:[-*]\s*)?((?:REQ|FR|NFR|BR|UC|FUNC|SYS)[-_]?[A-Z0-9][A-Z0-9_.-]*)\s*(?::|-|\s)\s*/i)?.[1];
  const numbered = raw.match(/^\s*(?:[-*]\s*)?(\d+(?:\.\d+){0,3})[.)]?\s+/)?.[1];
  const moduleCode = module.replace(/[^A-Z]/gi, "").slice(0, 4).toUpperCase() || "CORE";
  const base = (explicit ?? (numbered ? `REQ-${numbered.replace(/\./g, "-")}` : `REQ-${moduleCode}-${String(index).padStart(2, "0")}`)).toUpperCase();
  let id = base;
  let suffix = 2;
  while (used.has(id)) id = `${base}-${suffix++}`;
  used.add(id);
  return id;
}

function stripRequirementPrefix(raw: string) {
  return cleanText(raw)
    .replace(/^[-*]\s*/, "")
    .replace(/^((?:REQ|FR|NFR|BR|UC|FUNC|SYS)[-_]?[A-Z0-9][A-Z0-9_.-]*)\s*(?::|-|\s)\s*/i, "")
    .replace(/^\d+(?:\.\d+){0,3}[.)]?\s+/, "")
    .trim();
}

function confidenceFor(raw: string, statement: string, flags: string[]) {
  let score = 68;
  if (/^\s*(?:[-*]\s*)?(?:REQ|FR|NFR|BR|UC|FUNC|SYS)[-_]/i.test(raw)) score += 12;
  if (/\b(shall|must|required to)\b/i.test(statement)) score += 10;
  if (/\d/.test(statement)) score += 5;
  score -= flags.length * 7;
  if (statement.length < 35) score -= 10;
  return Math.max(45, Math.min(98, score));
}

function flagsFor(statement: string) {
  const flags: string[] = [];
  if (ambiguousPattern.test(statement)) flags.push("Ambiguous language");
  if (/\b(fast|quick|responsive|performance|delay|real[- ]time|soon)\b/i.test(statement) && !/\d/.test(statement)) flags.push("Missing measurable constraint");
  if (/\b(it|they|this|that|these|those)\b/i.test(statement.slice(0, 24))) flags.push("Unclear actor or reference");
  const conjunctions = statement.match(/\b(and|or)\b/gi)?.length ?? 0;
  if (conjunctions >= 3) flags.push("Compound requirement");
  return flags;
}

function extractSemantic(statement: string, flags: string[]): SemanticRequirement {
  const modal = statement.match(/^(.*?)(?:\s+)(shall|must|should|will|required to|are required to|is required to)\s+(.+)$/i);
  const actor = modal?.[1]?.trim() || undefined;
  const behavior = cleanText(modal?.[3] ?? statement);
  const firstClause = behavior.split(/\s+(?:when|if|after|before|unless|without)\s+/i)[0].trim();
  const actionMatch = firstClause.match(/^(?:to\s+)?([a-z]+(?:\s+[a-z]+){0,2})\b\s*(.*)$/i);
  const action = actionMatch?.[1]?.trim() || undefined;
  const object = actionMatch?.[2]?.replace(/^(?:the|a|an)\s+/i, "").trim() || undefined;
  const constraints = Array.from(new Set([
    ...Array.from(statement.matchAll(/\b(?:between|after|before|within|at least|at most|up to|no more than|minimum|maximum)\s+[^,.]+/gi), (match) => match[0].trim()),
    ...Array.from(statement.matchAll(/\b\d+\s+(?:characters?|attempts?|minutes?|seconds?|hours?|days?|items?|files?|records?)\b/gi), (match) => match[0].trim()),
    ...(/single-use|expires?|only after|must not|shall not|authenticated|verified/i.test(statement) ? ["Explicit state, authorization, or sequencing constraint"] : []),
  ]));
  const preconditions = Array.from(new Set([
    ...(actor ? [`Actor: ${actor}`] : []),
    ...(/authenticated|authorized|verified|registered/i.test(statement) ? ["The required account state or authorization is present."] : []),
  ]));
  const failureConditions = Array.from(new Set([
    ...Array.from(statement.matchAll(/\b(?:if|when|unless|without|prevent|reject|unavailable|timeout|failure|failed)\b[^.]*\.?/gi), (match) => match[0].trim()),
  ]));
  const expectedResult = /\b(display|show|send|create|update|delete|lock|preserve|prevent|reject|allow|accept|complete|submit)\w*\b/i.test(behavior)
    ? cleanText(behavior)
    : undefined;
  const unresolved = [...flags];
  if (!actor) unresolved.push("Actor is not explicit");
  if (!expectedResult) unresolved.push("Observable expected result is not explicit");
  if ((/quickly|soon|fast|responsive|real[- ]time/i.test(statement)) && !/\d/.test(statement)) unresolved.push("Timing threshold is missing");
  return {
    actor,
    action,
    object,
    behavior,
    preconditions,
    inputs: object ? [object] : [],
    constraints,
    expectedResult,
    failureConditions,
    unresolved: Array.from(new Set(unresolved)),
  };
}

function extractCandidates(text: string) {
  const lines = text.replace(/\r/g, "").split("\n");
  const candidates: Array<{ raw: string; line: number }> = [];

  lines.forEach((line, lineIndex) => {
    const cleaned = cleanText(line);
    if (cleaned.length < 18) return;
    const parts = cleaned.length > 260 ? cleaned.split(/(?<=[.!?])\s+/) : [cleaned];
    parts.forEach((part) => {
      const stripped = stripRequirementPrefix(part);
      const hasId = /^(?:[-*]\s*)?(?:REQ|FR|NFR|BR|UC|FUNC|SYS)[-_]/i.test(part);
      const hasNumber = /^(?:[-*]\s*)?\d+(?:\.\d+){0,3}[.)]?\s+/.test(part);
      const looksLikeHeading = stripped.length < 55 && !/\b(shall|must|should|will|required to)\b/i.test(stripped) && /requirements?|scope|introduction|overview/i.test(stripped);
      if (!looksLikeHeading && (hasId || hasNumber || actionPattern.test(stripped))) {
        candidates.push({ raw: part, line: lineIndex + 1 });
      }
    });
  });

  if (candidates.length) return candidates.slice(0, 240);

  return text
    .replace(/\r/g, "")
    .split(/(?<=[.!?])\s+|\n+/)
    .map((raw, index) => ({ raw: cleanText(raw), line: index + 1 }))
    .filter(({ raw }) => raw.length >= 28 && raw.length <= 500)
    .slice(0, 30);
}

function compact(value: string, max = 86) {
  return value.length <= max ? value : `${value.slice(0, max - 1).trim()}…`;
}

function numericBoundary(statement: string) {
  const between = statement.match(/\bbetween\s+(\d+)\s+and\s+(\d+)\b/i);
  if (between) return { label: `${between[1]} to ${between[2]}`, below: String(Math.max(0, Number(between[1]) - 1)), at: `${between[1]} / ${between[2]}`, above: String(Number(between[2]) + 1) };
  const after = statement.match(/\b(after|at least|minimum(?: of)?|maximum(?: of)?|up to|no more than)\s+(\d+)\b/i);
  if (after) {
    const value = Number(after[2]);
    return { label: `${after[1]} ${value}`, below: String(Math.max(0, value - 1)), at: String(value), above: String(value + 1) };
  }
  const quantity = statement.match(/\b(\d+)\s+(characters?|attempts?|minutes?|seconds?|hours?|days?|items?|files?|megabytes?|mb|records?)\b/i);
  if (quantity) {
    const value = Number(quantity[1]);
    return { label: `${value} ${quantity[2]}`, below: String(Math.max(0, value - 1)), at: String(value), above: String(value + 1) };
  }
  return null;
}

function createTests(requirement: Requirement, startIndex: number) {
  const tests: TestCase[] = [];
  const basePreconditions = ["The application is available.", "A user with the required role and baseline data exists."];
  const add = (test: Omit<TestCase, "id" | "requirementId" | "requirementTitle" | "module" | "sourceCitation" | "generationConfidence" | "reviewStatus" | "evidenceState" | "executable">) => {
    tests.push({
      ...test,
      id: `TC-${String(startIndex + tests.length).padStart(3, "0")}`,
      requirementId: requirement.id,
      requirementTitle: requirement.title,
      module: requirement.module,
      sourceCitation: requirement.sourceCitation,
      generationConfidence: Math.max(45, Math.min(98, requirement.confidence - (requirement.semantic.unresolved.length * 5))),
      reviewStatus: requirement.semantic.unresolved.length ? "NEEDS_REVIEW" : "READY",
      evidenceState: "VALIDATED",
      executable: false,
    });
  };

  const behavior = requirement.semantic.behavior;
  const exactConstraint = requirement.semantic.constraints.join("; ") || "No explicit constraint was found; reviewer input is required.";
  const paymentAuthorizationOracle = /\b(payment authorization|authorized payment)\b/i.test(requirement.statement) && /\b(order|create an order)\b/i.test(requirement.statement)
    ? "No order is created before payment authorization succeeds."
    : undefined;
  const positiveOutcome = requirement.semantic.expectedResult
    ? [
      `The system satisfies the stated behavior: ${behavior}.`,
      paymentAuthorizationOracle,
    ].filter(Boolean).join(" ")
    : `The system produces an observable result for ${requirement.id}; the expected result must be confirmed by a reviewer.`;

  add({
    title: compact(`Verify: ${requirement.title}`),
    type: "Positive",
    priority: requirement.priority,
    preconditions: [...basePreconditions, ...requirement.semantic.preconditions],
    steps: [
      { action: `Open the ${requirement.module} workflow for ${requirement.semantic.actor ?? "the responsible actor"}.`, data: requirement.semantic.inputs.join("; ") || "Requirement-specific valid data", expected: "The workflow is available without errors." },
      { action: `Perform the stated behavior: ${behavior}.`, data: exactConstraint, expected: positiveOutcome },
      { action: "Observe the resulting state and persisted data.", data: "Application state after the operation", expected: positiveOutcome },
    ],
    expectedOutcome: positiveOutcome,
    oracles: [
      { assertion: positiveOutcome, source: requirement.semantic.expectedResult ? "requirement" : "unresolved" },
      ...(paymentAuthorizationOracle ? [{ assertion: paymentAuthorizationOracle, source: "requirement" as const }] : []),
    ],
    rationale: "Confirms the requirement's primary success path using the source behavior and constraints.",
  });

  add({
    title: compact(`Reject invalid input: ${requirement.title}`),
    type: "Negative",
    priority: requirement.priority === "Low" ? "Medium" : requirement.priority,
    preconditions: [...basePreconditions, ...requirement.semantic.preconditions],
    steps: [
      { action: `Open the ${requirement.module} workflow.`, data: "Valid authorized user", expected: "The workflow is ready for input." },
      { action: `Attempt the behavior with an invalid, missing, or unauthorized value: ${behavior}.`, data: requirement.semantic.constraints.join("; ") || "Missing, malformed, or unauthorized value", expected: "The invalid condition is identified before completion." },
      { action: "Observe the resulting state and persisted data.", data: "Rejected operation", expected: "The operation is blocked and no unintended state change occurs." },
    ],
    expectedOutcome: "The system prevents the invalid operation, explains the problem, and leaves persisted data unchanged.",
    oracles: [
      { assertion: "The operation is rejected with actionable feedback.", source: "derived" },
      { assertion: "No unintended state change is persisted.", source: "derived" },
    ],
    rationale: "Verifies validation, safety, and state integrity on failure.",
  });

  const boundary = numericBoundary(requirement.statement);
  const hasInputSurface = /\b(field|input|enter|upload|password|amount|quantity|date|search|form|attempt|minute|item|file)\b/i.test(requirement.statement);
  if (boundary || hasInputSurface) {
    add({
      title: compact(`Validate boundaries: ${requirement.title}`),
      type: "Boundary",
      priority: requirement.priority,
      preconditions: [...basePreconditions, ...requirement.semantic.preconditions],
      steps: [
        { action: "Test immediately below the stated or configured boundary.", data: boundary?.below ?? "Boundary is not specified", expected: boundary ? "The lower-bound behavior matches the requirement." : "Stop and request a measurable boundary from the reviewer." },
        { action: "Test exactly at the boundary.", data: boundary?.at ?? "Boundary is not specified", expected: boundary ? "The exact boundary behavior matches the requirement." : "Stop and request a measurable boundary from the reviewer." },
        { action: "Test immediately above the boundary.", data: boundary?.above ?? "Boundary is not specified", expected: boundary ? "The upper-bound behavior matches the requirement." : "Stop and request a measurable boundary from the reviewer." },
      ],
      expectedOutcome: boundary ? `Values around ${boundary.label} produce deterministic accept/reject behavior with no off-by-one error.` : "The requirement does not specify a measurable boundary; this test requires clarification before execution.",
      oracles: [{ assertion: boundary ? `Boundary behavior for ${boundary.label} matches the source requirement.` : "A measurable boundary must be supplied before execution.", source: boundary ? "requirement" : "unresolved" }],
      rationale: "Targets numeric limits and common off-by-one defects without inventing missing thresholds.",
    });
  }

  if (/\b(gateway|api|external service|integration|network|upload|download|unavailable|timeout|send\w*\s+(?:an?\s+)?(?:email|sms)|email link)\b/i.test(requirement.statement)) {
    add({
      title: compact(`Recover from dependency failure: ${requirement.title}`),
      type: "Error",
      priority: requirement.priority === "Low" ? "Medium" : requirement.priority,
      preconditions: [...basePreconditions, ...requirement.semantic.preconditions, "The relevant dependency can be simulated as unavailable."],
      steps: [
        { action: `Start the workflow for: ${behavior}.`, data: [requirement.semantic.inputs.join("; "), exactConstraint].filter(Boolean).join("; ") || "Valid requirement-specific values", expected: "The request reaches the dependency boundary." },
        { action: "Make the downstream dependency unavailable or time out.", data: "Simulated timeout / 503 response", expected: "The failure is detected without a crash or partial commit." },
        { action: "Observe recovery and retained state.", data: "Retry where supported", expected: requirement.semantic.failureConditions.join("; ") || "The user receives a safe, actionable error and recoverable state is preserved." },
      ],
      expectedOutcome: requirement.semantic.failureConditions.join("; ") || "The application fails safely, does not create a partial result, and supports recovery or retry as specified.",
      oracles: [{ assertion: requirement.semantic.failureConditions.join("; ") || "No explicit recovery behavior was found; reviewer confirmation is required.", source: requirement.semantic.failureConditions.length ? "requirement" : "unresolved" }],
      rationale: "Covers the failure mode introduced by an external or asynchronous dependency.",
    });
  }

  return tests;
}

export type AnalyzeSrsOptions = {
  document?: string;
  engine?: "deterministic" | "hybrid";
  metadata?: AnalysisResult["analysisMetadata"];
};

function validateAnalysis(requirements: Requirement[], tests: TestCase[]) {
  const issues: string[] = [];
  const requirementIds = new Set(requirements.map((requirement) => requirement.id));
  for (const requirement of requirements) {
    if (!requirement.sourceCitation.text || requirement.sourceCitation.line < 1) issues.push(`${requirement.id}: source citation is missing.`);
  }
  for (const test of tests) {
    if (!requirementIds.has(test.requirementId)) issues.push(`${test.id}: linked requirement does not exist.`);
    if (!test.sourceCitation.text) issues.push(`${test.id}: source citation is missing.`);
    const sourceNumbers: string[] = test.sourceCitation.text.match(/\d+/g) ?? [];
    const testNumbers: string[] = `${test.title} ${test.expectedOutcome} ${test.steps.map((step) => `${step.data} ${step.expected}`).join(" ")}`.match(/\d+/g) ?? [];
    for (const number of sourceNumbers) {
      if (/\b(?:attempts?|minutes?|seconds?|hours?|days?|characters?|items?)\b/i.test(test.sourceCitation.text) && !testNumbers.includes(number)) {
        issues.push(`${test.id}: source value ${number} was not carried into the generated case.`);
      }
    }
  }
  return Array.from(new Set(issues));
}

export function analyzeSrs(text: string, options: AnalyzeSrsOptions = {}): AnalysisResult {
  const candidates = extractCandidates(text);
  if (!candidates.length) throw new Error("No functional requirements were found. Add statements that describe what the system shall or must do.");

  const used = new Set<string>();
  const requirements = candidates.map(({ raw, line }, index) => {
    const statement = stripRequirementPrefix(raw);
    const requirementModule = detectModule(statement);
    const flags = flagsFor(statement);
    const semantic = extractSemantic(statement, flags);
    return {
      id: makeRequirementId(raw, requirementModule, index + 1, used),
      title: titleFrom(statement),
      statement,
      priority: inferPriority(statement),
      module: requirementModule,
      confidence: confidenceFor(raw, statement, flags),
      sourceLine: line,
      flags,
      sourceCitation: {
        document: options.document ?? "Pasted SRS content",
        line,
        endLine: line,
        text: statement,
      },
      semantic,
      reviewStatus: semantic.unresolved.length ? "NEEDS_REVIEW" : "READY",
      evidenceState: "OBSERVED",
    } satisfies Requirement;
  });

  const tests: TestCase[] = [];
  requirements.forEach((requirement) => tests.push(...createTests(requirement, tests.length + 1)));

  let issueIndex = 1;
  const issues = requirements.flatMap((requirement) => requirement.flags.map((flag) => ({
    id: `ISS-${String(issueIndex++).padStart(2, "0")}`,
    requirementId: requirement.id,
    severity: flag === "Ambiguous language" || flag === "Unclear actor or reference" ? "Warning" as const : "Review" as const,
    problem: flag,
    suggestion:
      flag === "Ambiguous language" ? "Replace subjective wording with a measurable threshold or explicit behavior."
      : flag === "Missing measurable constraint" ? "Add a numeric response time, delivery window, capacity, or tolerance."
      : flag === "Unclear actor or reference" ? "Name the actor, object, or prior state explicitly."
      : "Split the statement into independently testable requirements.",
  })));

  const coveredIds = new Set(tests.map((test) => test.requirementId));
  const coverage = requirements.length ? Math.round((coveredIds.size / requirements.length) * 100) : 0;
  const averageConfidence = Math.round(requirements.reduce((total, requirement) => total + requirement.confidence, 0) / requirements.length);
  const validationIssues = validateAnalysis(requirements, tests);

  return {
    requirements,
    tests,
    issues,
    modules: Array.from(new Set(requirements.map((requirement) => requirement.module)),).sort(),
    coverage,
    averageConfidence,
    implementationCoverage: 0,
    executedCoverage: 0,
    evidenceFreshness: "UNVERIFIED",
    validationIssues,
    analysisMetadata: {
      engine: options.engine ?? "deterministic",
      ...(options.metadata ?? {}),
    },
  };
}
