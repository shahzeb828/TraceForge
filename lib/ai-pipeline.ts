// TRACEFORGE ENGINE: OPTIONAL AI ENRICHMENT
// AI can propose semantic patches; deterministic source-grounding validation decides.
import type { AnalysisResult, Requirement, SemanticRequirement } from "./srs-engine";

export type AIEndpointConfig = {
  endpoint: string;
  model?: string;
  provider?: string;
  promptVersion?: string;
  userApproved: boolean;
};

export type AIEnrichmentResult = {
  analysis: AnalysisResult;
  status: "disabled" | "enriched" | "rejected" | "failed";
  message: string;
};

type AIRequirementPatch = {
  id: string;
  semantic?: Partial<SemanticRequirement>;
  module?: string;
  confidence?: number;
};

const DEFAULT_PROMPT_VERSION = "traceforge-semantic-v1";

function hashResponse(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv1a-${(hash >>> 0).toString(16).padStart(8, "0")}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object";
}

function stringArray(value: unknown) {
  return Array.isArray(value) && value.every((item) => typeof item === "string") ? value : undefined;
}

function safeSemanticPatch(value: unknown): Partial<SemanticRequirement> | null {
  if (!isRecord(value)) return null;
  const patch: Partial<SemanticRequirement> = {};
  for (const key of ["actor", "action", "object", "behavior", "expectedResult"] as const) {
    if (typeof value[key] === "string") patch[key] = value[key];
  }
  for (const key of ["preconditions", "inputs", "constraints", "failureConditions", "unresolved"] as const) {
    const values = stringArray(value[key]);
    if (values) patch[key] = values;
  }
  return patch;
}

function validatePatch(patch: AIRequirementPatch, source: Requirement) {
  if (patch.id !== source.id) return "Requirement IDs cannot be changed by AI.";
  if (patch.semantic?.behavior && !source.sourceCitation.text.toLowerCase().includes(String(patch.semantic.behavior).toLowerCase().slice(0, 18))) {
    return `${source.id}: generated behavior is not grounded in its cited source text.`;
  }
  const sourceNumbers = source.statement.match(/\d+/g) ?? [];
  const patchText = JSON.stringify(patch.semantic ?? {});
  for (const number of sourceNumbers) {
    if (!patchText.includes(number)) return `${source.id}: source value ${number} was dropped by AI enrichment.`;
  }
  return null;
}

function applyPatch(analysis: AnalysisResult, patch: AIRequirementPatch): AnalysisResult {
  return {
    ...analysis,
    requirements: analysis.requirements.map((requirement) => {
      if (requirement.id !== patch.id) return requirement;
      const semantic = { ...requirement.semantic, ...(patch.semantic ?? {}) };
      return {
        ...requirement,
        module: patch.module?.trim() || requirement.module,
        confidence: typeof patch.confidence === "number" ? Math.max(0, Math.min(100, Math.round(patch.confidence))) : requirement.confidence,
        semantic,
        reviewStatus: semantic.unresolved?.length ? "NEEDS_REVIEW" : requirement.reviewStatus,
        evidenceState: "AI_INFERRED",
      };
    }),
    analysisMetadata: { ...analysis.analysisMetadata, engine: "hybrid" },
  };
}

export async function enrichAnalysisWithAI(analysis: AnalysisResult, config?: AIEndpointConfig): Promise<AIEnrichmentResult> {
  if (!config?.endpoint || !config.userApproved) {
    return { analysis, status: "disabled", message: "AI enrichment is disabled; deterministic analysis remains active." };
  }

  const payload = {
    promptVersion: config.promptVersion ?? DEFAULT_PROMPT_VERSION,
    requirements: analysis.requirements.map((requirement) => ({
      id: requirement.id,
      source: requirement.sourceCitation,
      statement: requirement.statement,
      currentSemantic: requirement.semantic,
    })),
    outputContract: "Return JSON: {requirements:[{id,semantic,module,confidence}]} and do not invent unsupported values.",
  };

  try {
    const response = await fetch(config.endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) return { analysis, status: "failed", message: `AI endpoint returned HTTP ${response.status}.` };
    const raw = await response.text();
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || !Array.isArray(parsed.requirements)) return { analysis, status: "rejected", message: "AI response did not match the required JSON contract." };

    let enriched = analysis;
    for (const item of parsed.requirements) {
      if (!isRecord(item) || typeof item.id !== "string") return { analysis, status: "rejected", message: "AI response contained an invalid requirement patch." };
      const patch: AIRequirementPatch = {
        id: item.id,
        semantic: safeSemanticPatch(item.semantic) ?? undefined,
        module: typeof item.module === "string" ? item.module : undefined,
        confidence: typeof item.confidence === "number" ? item.confidence : undefined,
      };
      const source = analysis.requirements.find((requirement) => requirement.id === patch.id);
      if (!source) return { analysis, status: "rejected", message: `AI response referenced unknown requirement ${patch.id}.` };
      const validationError = validatePatch(patch, source);
      if (validationError) return { analysis, status: "rejected", message: validationError };
      enriched = applyPatch(enriched, patch);
    }

    return {
      analysis: {
        ...enriched,
        analysisMetadata: {
          ...enriched.analysisMetadata,
          engine: "hybrid",
          model: config.model,
          provider: config.provider,
          promptVersion: config.promptVersion ?? DEFAULT_PROMPT_VERSION,
          responseHash: hashResponse(raw),
        },
      },
      status: "enriched",
      message: "AI enrichment passed schema and source-grounding validation.",
    };
  } catch (error) {
    return { analysis, status: "failed", message: error instanceof Error ? error.message : "AI enrichment failed." };
  }
}
