# TraceForge

TraceForge turns a Software Requirements Specification into the evidence an auditor asks for: a bidirectional requirement-to-clause-to-test matrix, a weighted readiness score per standard, and an exportable audit pack. The document itself is parsed locally in the browser and never uploaded; the resulting project summary can be registered through the platform API for dashboard history and release workflows.

## What it does

- Reads PDF, DOCX, TXT, and Markdown SRS documents up to 10 MB.
- Extracts requirement IDs, statements, modules, priority, and confidence.
- Flags ambiguous wording, missing measurable constraints, unclear actors, and compound requirements.
- Generates positive, negative, boundary, and dependency-failure test cases with preconditions, steps, test data, and expected outcomes.
- Maps every test case to its source requirement and reports coverage.
- Preserves source citations, semantic requirement fields, review status, evidence state, and validation findings.
- Exports a canonical JSON bundle plus a Playwright specification for a configured local application target.
- Stores analysis revisions locally and reports added, removed, changed, and impacted requirements.
- Scores the specification against clause libraries for IEC 62304, 21 CFR 820.30, ISO 26262, DO-178C, SOC 2, and ISO 13485, and converts weak clauses into findings with severity, business risk, and remediation wording.
- Exports a Markdown audit pack and a traceability CSV, or the full analysis as CSV/JSON.
- Books a human review on top of the scan, carrying the score and open findings into the request brief.

Scoring is deterministic and rule-based: the same specification always produces the same clause scores, which is what makes the pack defensible in a review.

The optional hybrid AI layer is disabled by default. When a user configures and explicitly approves an endpoint, TraceForge sends the selected requirement excerpts for semantic enrichment, validates the returned JSON against the cited source, and records the provider, model, prompt version, and response hash. The deterministic engine remains the fallback when no endpoint is configured.

## Run locally

Requirements: Node.js 22.13 or later.

### Windows one-click launcher

In Windows Explorer, double-click **`Start TraceForge.cmd`** in the project folder. It installs dependencies on the first run, starts the local service, waits until it is ready, and opens TraceForge in your default browser. Later launches reuse the already running service.

If startup fails, the launcher keeps the window open with its error message. Server output is saved to `.traceforge/traceforge-server.log`.

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Verify

```bash
npm test
```

The command builds the Cloudflare-compatible application and checks the rendered product shell, metadata, document parsers, analyzer, and social preview asset.

## Architecture

- `app/page.tsx` contains the marketing site, the analysis workspace, the standalone readiness report, the review-request flow, and the AGI OS agent release gate.
- `lib/file-parser.ts` performs client-side PDF and DOCX text extraction.
- `lib/srs-engine.ts` extracts requirements, assesses quality, and generates mapped tests.
- `lib/ai-pipeline.ts` provides opt-in, source-grounded AI enrichment with deterministic validation.
- `lib/revisions.ts` stores local analysis baselines and computes requirement/test impact diffs.
- `lib/playwright-generator.ts` exports canonical test bundles and Playwright specifications.
- `lib/compliance-engine.ts` holds the clause libraries, the weighted scoring, the auditor-voice findings, and the audit-pack and matrix-CSV generators.
- `lib/traceforge-kernel.ts` is the agent governance kernel: risk-classed tools, the evidence ledger, and the deterministic release decision.

## The agent release gate

The **AGI OS** page runs the kernel against sample evidence and shows the decision it produces. Tools marked `SENSITIVE` throw without a permission grant; tools marked `CRITICAL` throw without explicit approval. Evidence is tagged `OBSERVED`, `DECLARED`, `SIMULATED`, `STALE`, `MISSING`, `VERIFIED` or `CONTRADICTED`, and a failed CI signal produces `BLOCK` that cannot be approved away.

Repository, changed-file, and CI connectors are not built yet, so that evidence is recorded as simulated and the gate refuses to call a run clean. The page states this limitation itself.

## Launch model

TraceForge is currently launching as a free local scan plus a manually delivered `$490` pre-audit gap report. The report is human-reviewed and scoped to the supplied specification; it is not regulatory advice, certification, or a claim of audit acceptance. A `$1,500` quarterly founding team licence is available only as a manual engagement after the first reports prove repeat demand.

The public market wedge is medical-device software teams with an audit, submission, notified-body review, or verification deadline within 180 days. AGI OS is an internal research and evidence cockpit; its simulated market-fit values are not customer or revenue evidence.

The zero-cost launch materials are in `launch/TRACEFORGE-PRODUCT-HUNT.md`, `launch/OUTREACH-AND-INTERVIEW-SCRIPT.md`, `launch/MARKET-EVIDENCE-TRACKER.csv`, and `launch/REPORT-DELIVERY-SOP.md`. The app's Market Fit page mirrors the same evidence gates and can export locally captured lead records.

Self-serve subscription, real accounts, billing, tenant isolation, and persistent customer evidence are intentionally not presented as live capabilities until qualified conversations and paid report delivery prove the workflow.

## Current implementation boundary
- `.openai/hosting.json` contains the Sites deployment binding configuration.
- `app/api/projects/route.ts` exposes the first platform API: list and create project records.
- `db/schema.ts` defines the D1-ready `projects` and `project_events` tables; the generated first migration is in `drizzle/0000_black_hannibal_king.sql`.

The review-request page carries the live score, grade, and open findings into a local launch lead record; the generated brief and market-evidence CSV are downloadable so the founder can contact the lead manually without adding a paid CRM or email service.

### Platform storage

Local preview uses an explicit in-process fallback while `.openai/hosting.json` has no D1 binding. The dashboard labels this as `Local dev project store`. When a D1 database is provisioned, set its binding name to `DB`, apply the generated migration, and the same API automatically reports `Persisted in D1`.

The browser never uploads the original SRS to this API. Only the project summary—name, counts, coverage, issues, and modules—is registered after analysis.

The deterministic analysis engine is explainable, so the application works without an API key or external model call. The optional hybrid layer uses the typed requirement and test-case contracts as a validation boundary in front of a configured LLM.

Generated Playwright tests are drafts unless a target profile is configured and the requirement has no unresolved review flags. Export `traceforge-tests.json` and `traceforge.generated.spec.ts`, then run `npm run traceforge:test -- traceforge-tests.json` after installing `@playwright/test` and a browser.
