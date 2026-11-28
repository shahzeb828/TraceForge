// TRACEFORGE INTEGRATION: AGI OS ADAPTER
// Provider-neutral boundary used by the governed analysis and mission flows.
/**
 * TraceForge's small, provider-neutral slice of the AGI-OS contract.
 *
 * We keep the product useful without a remote agent server while preserving
 * the important boundary: AI may propose, deterministic code decides, and
 * evidence is recorded before a mission is considered complete.
 */

export type GovernanceRisk = "SAFE" | "SENSITIVE" | "CRITICAL";
export type MissionStatus = "proposed" | "approved" | "running" | "verified" | "degraded" | "blocked";

export type MissionLedgerEntry = {
  missionId: string;
  action: string;
  risk: GovernanceRisk;
  status: MissionStatus;
  attempts: number;
  evidence: string[];
  createdAt: string;
};

export type GovernedMissionInput<T> = {
  action: string;
  risk: GovernanceRisk;
  proposal: string;
  evidence: string[];
  execute: () => Promise<T> | T;
  approveCritical?: boolean;
};

export type GovernedMissionResult<T> = {
  output: T;
  ledger: MissionLedgerEntry;
};

const MAX_ATTEMPTS = 3;

export async function runGovernedMission<T>({
  action,
  risk,
  proposal,
  evidence,
  execute,
  approveCritical = false,
}: GovernedMissionInput<T>): Promise<GovernedMissionResult<T>> {
  const missionId = `M-${Date.now().toString(36).toUpperCase()}`;
  const ledger: MissionLedgerEntry = {
    missionId,
    action,
    risk,
    status: "proposed",
    attempts: 0,
    evidence: [proposal, ...evidence],
    createdAt: new Date().toISOString(),
  };

  if (risk === "CRITICAL" && !approveCritical) {
    ledger.status = "blocked";
    throw new Error(`Mission ${missionId} requires explicit approval before it can run.`);
  }

  ledger.status = "approved";
  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    ledger.attempts = attempt;
    ledger.status = "running";
    try {
      const output = await execute();
      ledger.status = "verified";
      ledger.evidence.push(`Deterministic execution completed on attempt ${attempt}.`);
      return { output, ledger };
    } catch (error) {
      lastError = error;
      ledger.evidence.push(`Attempt ${attempt} failed; retry policy remained within the ${MAX_ATTEMPTS}-attempt limit.`);
    }
  }

  ledger.status = "degraded";
  throw new Error(`Mission ${missionId} entered degraded mode after ${ledger.attempts} attempts: ${String(lastError)}`);
}
