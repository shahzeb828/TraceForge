# TraceForge Code Tour

This guide is for the college demonstration. TraceForge is a multi-file web platform, so the complete source is the project folder rather than one giant code file.

In VS Code, open the project folder and press `Ctrl+Shift+F`. Search for any marker beginning with `TRACEFORGE PORTAL:`, `TRACEFORGE ENGINE:`, or `TRACEFORGE STORAGE:`. Each marker takes you directly to the relevant code section.

## One-sentence explanation

TraceForge accepts an SRS document, extracts requirements locally, generates linked functional tests, checks audit readiness, stores project evidence, and exports reviewable results.

## Languages used

| Language | Where it appears | Why it is used |
| --- | --- | --- |
| TypeScript | `app/`, `lib/`, `db/`, `worker/` | Main application logic with types for requirements, tests, evidence, missions, projects, and API data |
| TSX | `app/page.tsx`, `app/layout.tsx`, `app/components/` | React components and portal interfaces |
| CSS | `app/globals.css` | Layout, responsive design, visual system, cursor halo, portal motion, focus states |
| JavaScript ES modules | `scripts/*.mjs`, `tests/*.mjs` | Local Playwright runner and Node.js regression tests |
| PowerShell | `scripts/start-traceforge.ps1` | Windows launcher backend, port discovery, server startup, and logs |
| JSON | `package.json`, `package-lock.json`, generated test bundles | Dependencies, scripts, configuration, and canonical test data |
| SQL | `drizzle/*.sql` | Generated migration for the SQLite / Cloudflare D1 persistence layer |
| Markdown | `README.md`, `SELLING-PLAN.md`, this guide | Human documentation, launch plan, and code-tour notes |
| SVG / image assets | `public/` | Logo and static web assets |

## Technology used

| Technology | Role in TraceForge |
| --- | --- |
| React 19 | Component-based user interface and portal state |
| TypeScript | Typed product and analysis logic |
| Vinext | Next-style application routing and server rendering on top of Vite |
| Vite 8 | Development server and production build tool |
| Vercel | Public deployment and preview hosting |
| PDF.js | Browser-side PDF text extraction |
| Mammoth | Browser-side DOCX text extraction |
| Deterministic TypeScript engine | Requirement extraction, test generation, quality checks, and stable fallback behavior |
| Optional AI endpoint | Source-grounded semantic enrichment only after configuration and approval |
| Drizzle ORM | Typed database access and schema definitions |
| Cloudflare D1 | Optional SQLite-compatible server persistence |
| Browser localStorage | Local project index, snapshots, revisions, mission memory, and lead notes when D1 is unavailable |
| Playwright | Generated test format and local browser execution |
| Cloudflare Worker | Deployment runtime entry point and asset/API handling |
| ESLint and Node test runner | Static checks and rendered HTML regression tests |

## Portal map and exact code markers

The main portal switch is in `app/page.tsx`, inside the `Home` component. Each portal has a searchable marker.

| Portal | What it does | Search marker |
| --- | --- | --- |
| Home | Explains the problem, product value, limitations, and next actions | `TRACEFORGE PORTAL: HOME` |
| Workspace | Accepts a file or pasted SRS and starts analysis | `TRACEFORGE PORTAL: WORKSPACE` and `TRACEFORGE WORKSPACE ACTION: ANALYZE SRS` |
| Results | Shows requirements, tests, findings, citations, and exports | `TRACEFORGE PORTAL: RESULTS NAVIGATION` and `TRACEFORGE PORTAL: WORKSPACE` |
| Audit Readiness | Scores clauses and builds a traceability matrix | `TRACEFORGE PORTAL: AUDIT READINESS` |
| Dashboard | Loads saved projects and reports D1 versus browser persistence honestly | `TRACEFORGE PORTAL: DASHBOARD` |
| Missions | Runs governed release checks and waits for human approval when needed | `TRACEFORGE PORTAL: MISSIONS` |
| Labs | Models risk, change impact, capacity, regression priority, and debt | `TRACEFORGE PORTAL: LABS` |
| Pricing | Explains the free scan and manual paid offers | `TRACEFORGE PORTAL: PRICING` |
| Compare | Compares TraceForge with spreadsheets, AI chat, and consultants | `TRACEFORGE PORTAL: COMPARE` |
| Booking | Creates a local human-review request brief | `TRACEFORGE PORTAL: BOOKING / HUMAN REVIEW` |
| Feedback | Captures product feedback locally | `TRACEFORGE PORTAL: FEEDBACK` |
| Login | Honest beta placeholder for future authentication | `TRACEFORGE PORTAL: LOGIN / BETA PLACEHOLDER` |
| AGI OS | Demonstrates governed agent release evidence | `TRACEFORGE PORTAL: AGI OS RELEASE GATE` |
| Founder OS | Internal quality and release command-center concept | `TRACEFORGE PORTAL: FOUNDER OS` |
| Founder Network | Static reviewer-discovery concept with no live connectors | `TRACEFORGE PORTAL: FOUNDER NETWORK` |
| Market Fit | Tracks launch evidence and distinguishes assumptions from observations | `TRACEFORGE PORTAL: MARKET FIT / LAUNCH EVIDENCE` |

### Current jump-to line numbers

These are the current line numbers in `app/page.tsx`. If you add code later, search the marker text because line numbers may move.

| Destination | Current line | VS Code search target |
| --- | ---: | --- |
| Global navigation | 361 | `TRACEFORGE PORTAL: GLOBAL NAVIGATION` |
| Home | 370 | `TRACEFORGE PORTAL: HOME` |
| Dashboard | 456 | `TRACEFORGE PORTAL: DASHBOARD` |
| Audit Readiness | 532 | `TRACEFORGE PORTAL: AUDIT READINESS` |
| Pricing | 612 | `TRACEFORGE PORTAL: PRICING` |
| Compare | 635 | `TRACEFORGE PORTAL: COMPARE` |
| Login | 650 | `TRACEFORGE PORTAL: LOGIN / BETA PLACEHOLDER` |
| Booking | 656 | `TRACEFORGE PORTAL: BOOKING / HUMAN REVIEW` |
| Feedback | 726 | `TRACEFORGE PORTAL: FEEDBACK` |
| AGI OS | 739 | `TRACEFORGE PORTAL: AGI OS RELEASE GATE` |
| Founder OS | 873 | `TRACEFORGE PORTAL: FOUNDER OS` |
| Founder Network | 895 | `TRACEFORGE PORTAL: FOUNDER NETWORK` |
| Labs | 942 | `TRACEFORGE PORTAL: LABS` |
| Market Fit | 959 | `TRACEFORGE PORTAL: MARKET FIT / LAUNCH EVIDENCE` |
| Missions | 984 | `TRACEFORGE PORTAL: MISSIONS` |
| Results navigation | 1040 | `TRACEFORGE PORTAL: RESULTS NAVIGATION` |
| Main application state and routing | 1099 | `TRACEFORGE PORTAL: WORKSPACE, ANALYSIS, RESULTS, AND ROUTING` |
| File upload / parsing action | 1158 | `TRACEFORGE WORKSPACE ACTION: FILE INPUT` |
| Main analysis action | 1178 | `TRACEFORGE WORKSPACE ACTION: ANALYZE SRS` |
| Portal route switch | 1322 | `TRACEFORGE ROUTER` |

Core engine files have a marker on line 1 so they are one search away:

| File | Line 1 marker |
| --- | --- |
| `lib/srs-engine.ts` | `TRACEFORGE ENGINE: REQUIREMENT EXTRACTION AND TEST GENERATION` |
| `lib/file-parser.ts` | `TRACEFORGE ENGINE: DOCUMENT INPUT` |
| `lib/ai-pipeline.ts` | `TRACEFORGE ENGINE: OPTIONAL AI ENRICHMENT` |
| `lib/compliance-engine.ts` | `TRACEFORGE ENGINE: AUDIT READINESS AND TRACEABILITY` |
| `lib/playwright-generator.ts` | `TRACEFORGE ENGINE: PLAYWRIGHT OUTPUT` |
| `lib/platform-projects.ts` | `TRACEFORGE STORAGE: PROJECT INDEX AND SNAPSHOTS` |
| `lib/revisions.ts` | `TRACEFORGE ENGINE: REVISION DIFFS` |
| `lib/traceforge-kernel.ts` | `TRACEFORGE GOVERNANCE: RELEASE MISSION KERNEL` |

## Core code path to explain to the teacher

1. `app/page.tsx` receives the file or pasted text in the Workspace.
2. `lib/file-parser.ts` extracts text from PDF and DOCX files in the browser.
3. `lib/srs-engine.ts` creates the canonical requirements and requirement-specific tests.
4. `lib/ai-pipeline.ts` optionally enriches selected excerpts and rejects unsupported output.
5. `lib/revisions.ts` compares the current analysis with the previous local baseline.
6. `lib/compliance-engine.ts` creates readiness findings, traceability rows, CSV, and audit-pack output.
7. `lib/playwright-generator.ts` creates canonical JSON and a draft or executable Playwright spec.
8. `lib/platform-projects.ts` stores local project summaries and snapshots for the Dashboard.
9. `lib/traceforge-kernel.ts` governs release missions and approval boundaries.
10. `app/api/projects/route.ts`, `db/schema.ts`, and `db/index.ts` provide the optional D1-ready persistence path.

## Best live code demonstration

Use this order when the teacher asks to see the implementation:

1. Open `app/page.tsx` and search `TRACEFORGE PORTAL: WORKSPACE`.
2. Show `handleFile` for file input and `runAnalysis` for the main workflow.
3. Open `lib/file-parser.ts` and show PDF.js and Mammoth imports.
4. Open `lib/srs-engine.ts` and show the requirement and test types.
5. Open `lib/ai-pipeline.ts` and show that AI is optional and validated.
6. Open `lib/compliance-engine.ts` and show the readiness and matrix functions.
7. Open `lib/playwright-generator.ts` and show the target profile and executable flag.
8. Open `lib/platform-projects.ts` and show browser-local persistence.
9. Open `lib/traceforge-kernel.ts` and show the human approval state.
10. Open `app/components/visual-effects.tsx` and show the shared pointer and reduced-motion system.
11. Open `app/api/projects/route.ts` and `db/schema.ts` to explain the server persistence boundary.

## Useful VS Code actions during the demo

- `Ctrl+Shift+F`: search for a portal or engine marker across the whole project.
- `Ctrl+P`: open a file quickly, for example `lib/srs-engine.ts`.
- `Ctrl+G`: jump to a known line number.
- `F12`: go to a TypeScript function or type definition.
- `Shift+F12`: find every place a function or type is used.
- `Ctrl+K`, then `Ctrl+O`: open the complete project folder.
- `npm run dev -- --port 3001`: run the platform locally.
- `npm test`: build and run the rendered HTML regression tests.
- `npm run lint`: run TypeScript/React lint checks.

## Honest implementation boundary

The current release demonstrates a local-first analysis platform. It does not claim live regulatory certification, implementation-level repository mapping, executed-test coverage without a configured target, or complete multi-user SaaS tenancy. Those limits are intentionally visible in the UI and should be stated during the demo.

