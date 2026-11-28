# TraceForge Live Demo Guide

This is the exact teacher demonstration sequence. It uses the prepared files in this folder and the local site at `http://localhost:3001/`.

## Before the teacher arrives

1. Double-click `Start TraceForge.cmd`.
2. Wait until the browser opens `http://localhost:3001/`.
3. Keep these files ready:
   - `demo/TraceForge_Live_Demo_SRS.txt`
   - `demo/TraceForge_Revision_SRS.txt`
   - `demo/TraceForge_Target_Profile.json`
4. Keep the project open in VS Code. The code-tour markers are searchable with `Ctrl+Shift+F`.

## What to say first

> “TraceForge takes a software requirements document and creates linked, reviewable test evidence. The original requirement stays connected to its source line, generated test cases, expected outcomes, quality findings, and audit-readiness view.”

## Demo 1: Home portal

1. Open `http://localhost:3001/`.
2. Point to the headline and explain the problem: requirements are written in documents, while test evidence is often maintained separately.
3. Click `Workspace` in the top navigation.

Output: no analysis is generated yet. Home is the explanation and entry portal.

Code to show if asked: open `app/page.tsx`, search `TRACEFORGE PORTAL: HOME`.

## Demo 2: Workspace input and analysis

1. Click `Workspace`.
2. In `Add your specification`, keep `Upload file` selected.
3. Click `Choose file`.
4. Select `demo/TraceForge_Live_Demo_SRS.txt`.
5. Confirm the selected file appears.
6. Leave AI disabled. This proves deterministic mode.
7. Open `Optional AI enrichment and execution target`.
8. Enter:

   - Application name: `TraceForge demo portal`
   - Application base URL: `http://localhost:3001`

9. Do not enable AI for the first run.
10. Click `Assess readiness`.

Expected visible analysis stages:

1. Reading structure
2. Extracting requirements
3. Building verification
4. Assessing clause readiness

Expected output for this prepared SRS:

- 8 functional requirements
- Requirements from Authentication, Orders, Payments, and Notifications
- Requirement-specific positive and negative tests
- Boundary tests for values such as 5 failed attempts, 15 minutes, 30 minutes, and quantities 1 to 10
- Payment failure coverage
- An assertion that no order is created before payment authorization succeeds
- Source document and source-line citations
- Quality findings where the wording is uncertain
- A heuristic readiness score
- A local browser project snapshot and a Dashboard project summary
- A Playwright result labelled `Playwright draft` or `Playwright executable` depending on unresolved review flags and target data

Code to show if asked:

- `app/page.tsx` → search `TRACEFORGE WORKSPACE ACTION: FILE INPUT`
- `app/page.tsx` → search `TRACEFORGE WORKSPACE ACTION: ANALYZE SRS`
- `lib/file-parser.ts` → PDF.js and Mammoth extraction
- `lib/srs-engine.ts` → requirement model and test generation

## Demo 3: Results portal

After analysis completes, the Results view opens automatically.

### A. Audit readiness tab

1. Confirm the `Audit readiness` tab is selected.
2. Point to the readiness percentage.
3. Say:

   > “This is a heuristic readiness indicator. It is not regulatory certification.”

4. Point to the clause statuses and open findings.
5. Click `Download audit pack` if the teacher wants to see the export.

Output:

- Clause assessment
- Weighted scores
- Findings and remediation wording
- Bidirectional traceability table
- Markdown audit pack download
- CSV traceability matrix download

### B. Test cases tab

1. Click `Test cases`.
2. Click the row containing `FR-PAY-01`.
3. Point to:
   - Requirement ID
   - Module
   - Test type
   - Preconditions
   - Ordered actions
   - Expected outcome
   - Oracles / assertions
   - Source citation
4. Say:

   > “The payment test does not use a generic placeholder. It preserves the actual payment authorization rule and asserts that no order is created before authorization succeeds.”

5. In the results action area, use the exact buttons:
   - `Export JSON` for the complete analysis JSON
   - `Test matrix CSV` for the test-case spreadsheet
   - `Playwright draft` or `Playwright executable` for the generated browser bundle

Output:

- A requirement-to-test matrix
- Detailed test case drawer
- Exact expected outcomes
- Source citations
- CSV test-case export

### C. Requirements tab

1. Click `Requirements`.
2. Point to the extracted requirement IDs and source lines.
3. Point to `Needs review` flags if present.

Output: the normalized requirement inventory with module, priority, confidence, evidence state, and linked test count.

### D. Quality tab

1. Click `Quality`.
2. Point to ambiguity and testability notes.

Output: wording issues and suggestions. Missing measurable outcomes remain review items instead of being invented.

## Demo 4: Audit Readiness portal

1. Click `Audit Readiness` in the top navigation.
2. Change the standard picker to another available standard, such as `ISO 13485` or `21 CFR 820.30`.
3. Point to the updated clause assessment.
4. Click `Download audit pack`.

Output: the same analysis is interpreted against the selected clause library. This portal does not reparse the document; it evaluates the current evidence set.

Code to show: search `TRACEFORGE PORTAL: AUDIT READINESS` in `app/page.tsx`, then open `lib/compliance-engine.ts`.

## Demo 5: Dashboard portal

1. Click `Dashboard`.
2. Point to `Active specs`, `Avg. coverage`, `Tests generated`, and `Open quality notes`.
3. Point to the project status text.
4. Explain:

   > “This demo environment saves the full analysis in the browser. The interface says `Saved in this browser` when server D1 persistence is unavailable.”

5. Click the saved project.
6. Confirm the analysis reopens.
7. Refresh the browser and return to `Dashboard`.

Output: the saved browser-local project remains available after reload.

Code to show: search `TRACEFORGE PORTAL: DASHBOARD`, then open `lib/platform-projects.ts`.

## Demo 6: Missions portal

1. Return to the Results view if necessary.
2. Click `Create release mission`.
3. Click `Missions` in the top navigation.
4. Select the created mission.
5. Click `Run release assessment`.
6. Show the mission steps and evidence statuses.
7. If the mission reaches `WAITING_FOR_APPROVAL`, explain that the system stops before a risk-bearing decision.

Output:

- Release mission plan
- Evidence ledger
- Step statuses such as verified, waiting for approval, degraded, or blocked
- Human approval boundary
- Release decision label such as `AWAITING HUMAN`

Code to show: search `TRACEFORGE PORTAL: MISSIONS`, then open `lib/traceforge-kernel.ts`.

## Demo 7: Labs portal

1. Click `Labs`.
2. Demonstrate `Risk Lab`:
   - Requirements in scope: `72`
   - Ambiguity in the source: `35%`
   - Human review time: `8 hrs`
3. Click `Realistic release` if the preset is available.
4. Click `Change Impact`:
   - Changed requirements: `8`
   - Dependency depth: `3 hops`
   - Test freshness: `70%`
5. Click `Capacity Planner`:
   - Reviewers: `3`
   - Releases per month: `4`
   - Regression hours per release: `40 hrs`

Output: deterministic planning numbers and model advice. These are scenario models, not proof of compliance or measured customer results.

## Demo 8: Booking portal

1. Click `Pricing`.
2. Click `Request the founding review` or navigate to `Booking`.
3. Enter demo-only values:
   - Work email: use a non-confidential demo address
   - Organisation: `TraceForge College Demo`
   - Role: `Software quality student`
   - Audit window: choose a future date
   - Notes: `Teacher demonstration of SRS traceability and review workflow`
4. Click `Download review brief`.

Output: a local Markdown review brief. The current form does not upload confidential SRS content and does not send email automatically.

## Demo 9: Revision diff

1. Return to `Workspace`.
2. Start a new analysis.
3. Upload `demo/TraceForge_Revision_SRS.txt`.
4. Click `Assess readiness`.
5. In Results, look for the `Revision diff` status.

Expected difference:

- `FR-AUTH-02` changed from a 15-minute lockout to a 20-minute lockout.
- `FR-PAY-03` is a newly added requirement.
- Impacted tests are identified for regeneration or review.

Code to show: search `TRACEFORGE ENGINE: REVISION DIFFS` in `lib/revisions.ts`.

## Exact output summary

| Input | Main output |
| --- | --- |
| SRS file | Requirements, test cases, expected outcomes, citations, findings, readiness score |
| Optional application name and base URL | Target profile and a more specific Playwright export; still subject to review flags |
| Audit standard selection | Clause-level readiness view and traceability matrix |
| Saved analysis | Browser-local project and revision snapshot |
| Create release mission | Evidence-led release plan and approval state |
| Labs sliders | Deterministic scenario model and advice |
| Booking form | Local Markdown review brief and optional lead CSV |
| Revised SRS | Added, removed, changed, and impacted-test revision diff |

## What not to claim

- Do not call the readiness percentage a certification.
- Do not say implementation mapping exists without repository or API evidence.
- Do not call a Playwright file executed evidence unless a real target ran it.
- Do not upload confidential documents during the college demo.
- Do not enable AI unless you have an approved endpoint and explicit permission.

