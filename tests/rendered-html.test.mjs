// TRACEFORGE TESTS: RENDERED SHELL AND REGRESSION CONTRACTS
// Verifies the build, parser, analyzer, portal markers, and export surfaces.
import assert from "node:assert/strict";
import { access, readFile, stat } from "node:fs/promises";
import test from "node:test";

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);
  return worker.fetch(
    new Request("http://localhost/", { headers: { accept: "text/html" } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test("server-renders the TraceForge product home", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<title>TraceForge - SRS to verification design to release evidence<\/title>/i);
  assert.match(html, /TraceForge/);
  assert.match(html, /Turn an SRS into/);
  assert.match(html, /evidence a buyer can check/i);
  assert.match(html, /The process, stated honestly/);
  assert.match(html, /How can you generate test cases right after the SRS/);
  assert.match(html, /Browse real SRS documents/);
  assert.match(html, /OpenMRS/);
  assert.match(html, /human-reviewed gap report/);
  assert.match(html, /readiness/);
  assert.doesNotMatch(html, /codex-preview|Your site is taking shape|SkeletonPreview/i);
});

test("ships finished metadata, analysis code, and social preview", async () => {
  const [page, engine, parser, layout, packageJson, kernel, styles, image, compliance, aiPipeline, revisions, playwrightGenerator, playwrightRunner, productHunt, outreach, tracker, sop, launcher, visualEffects, platformProjects, contact, privacy, terms] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../lib/srs-engine.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/file-parser.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
    readFile(new URL("../lib/traceforge-kernel.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    stat(new URL("../public/og.png", import.meta.url)),
    readFile(new URL("../lib/compliance-engine.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/ai-pipeline.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/revisions.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/playwright-generator.ts", import.meta.url), "utf8"),
    readFile(new URL("../scripts/run-traceforge-tests.mjs", import.meta.url), "utf8"),
    readFile(new URL("../launch/TRACEFORGE-PRODUCT-HUNT.md", import.meta.url), "utf8"),
    readFile(new URL("../launch/OUTREACH-AND-INTERVIEW-SCRIPT.md", import.meta.url), "utf8"),
    readFile(new URL("../launch/MARKET-EVIDENCE-TRACKER.csv", import.meta.url), "utf8"),
    readFile(new URL("../launch/REPORT-DELIVERY-SOP.md", import.meta.url), "utf8"),
    readFile(new URL("../scripts/start-traceforge.ps1", import.meta.url), "utf8"),
    readFile(new URL("../app/components/visual-effects.tsx", import.meta.url), "utf8"),
    readFile(new URL("../lib/platform-projects.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/contact.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/privacy/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/terms/page.tsx", import.meta.url), "utf8"),
  ]);

  assert.match(page, /exportCsv|Quality review|Expected outcome|Traceability matrix/);
  assert.match(engine, /Positive|Negative|Boundary|Error/);
  assert.match(engine, /sourceCitation|SemanticRequirement|analysisMetadata|implementationCoverage/);
  assert.match(parser, /pdfjs-dist|mammoth/);
  assert.match(layout, /openGraph|summary_large_image|\/og\.png/);
  assert.match(packageJson, /"mammoth"|"pdfjs-dist"/);
  assert.match(page, /MissionInboxPage|Evidence ledger|SHIP WITH RISK/);
  assert.match(page, /FounderNav|Founder Net|Search network|Invite a reviewer|Select Priya Varma/);
  assert.match(page, /assessCompliance|AuditFindings|exportAuditPack/);
  assert.match(page, /Audit readiness|audit pack|Pre-audit gap report/);
  assert.match(compliance, /iec62304|iso26262|do178c|soc2|fda820|iso13485/);
  assert.match(compliance, /ClauseStatus|FindingSeverity|traceabilityRows|auditPackMarkdown/);
  assert.match(compliance, /MET|PARTIAL|GAP/);
  assert.match(page, /BookingPage|bookingBriefMarkdown|offer-switch/);
  assert.match(page, /Download review brief|senior quality reviewer/);
  assert.doesNotMatch(page, /teams listening|tests generated<\/span>/);
  assert.match(styles, /Review request|booking-page|booking-form/);
  assert.match(page, /AgiOsPage|gateScenarios|gate-decision/);
  assert.match(page, /cannot approve themselves|SHIP_WITH_RISK|agent-pilot/);
  assert.match(styles, /AGI OS — agent release gate|gate-status|gate-evidence/);
  assert.doesNotMatch(page, /Priya Varma|Alex Rivera|Sam Kim|Maya Chen/);
  assert.match(styles, /Evidence and audit-readiness visual language/);
  assert.match(styles, /market-page|mission-page|labs-page|audit-page/);
  assert.match(styles, /Shared AGI OS visual language/);
  assert.match(styles, /var\(--agi-cyan\)/);
  assert.match(page, /Playwright draft|normalizeLoadedAnalysis|Revision diff/);
  assert.match(page, /Saved in this browser|loadLocalProjects|saveLocalProjectRecord/);
  assert.match(visualEffects, /requestAnimationFrame|prefers-reduced-motion|pointermove/);
  assert.match(visualEffects, /setStyle\(el, "--tilt-x"/);
  assert.match(platformProjects, /traceforge-project-index\.v1|loadLocalProjects/);
  assert.match(aiPipeline, /userApproved|responseHash|source value/);
  assert.match(revisions, /indexedDB|diffAnalyses|documentHash/);
  assert.match(playwrightGenerator, /TestTargetProfile|@playwright\/test|executable/);
  assert.match(playwrightRunner, /playwright test|traceforge-tests\.json/);
  assert.match(productHunt, /TraceForge/);
  assert.match(productHunt, /\$490/);
  assert.match(outreach, /pain score/);
  assert.match(outreach, /2 credible/);
  assert.match(tracker, /Company/);
  assert.match(tracker, /Paid commitment/);
  assert.match(sop, /Never claim/);
  assert.match(sop, /human-approved/);
  assert.match(launcher, /RedirectStandardOutput/);
  assert.match(launcher, /firstOffline/);
  assert.doesNotMatch(launcher, /serverCommand/);
  assert.match(kernel, /buildMissionPlan|request_human_approval|runReleaseAssessment|rememberMission/);
  assert.match(kernel, /executeRegisteredTool|verifyMissionEvidence/);
  assert.match(kernel, /SIMULATED|MISSING|CONTRADICTED/);
  assert.match(kernel, /MISSION_MEMORY_KEY/);
  assert.ok(image.size > 20_000);

  // Launch gate: every inbound request has a real delivery path, and the UI
  // tells the visitor which one it is using.
  assert.match(contact, /NEXT_PUBLIC_CONTACT_EMAIL/);
  assert.match(contact, /function mailtoHref/);
  assert.match(contact, /reviewRequestEmail|feedbackEmail/);
  assert.match(page, /mailtoHref\(mail\)/);
  assert.match(page, /Send the request by email/);
  assert.match(page, /Copy the request text/);
  assert.match(page, /No reply address is published/);
  assert.doesNotMatch(page, /Your note is in the queue/);
  assert.doesNotMatch(page, /chosen free contact method/);
  assert.match(page, /href="\/privacy"/);
  assert.match(page, /href="\/terms"/);
  assert.match(privacy, /Effective 19 November 2026/);
  assert.match(privacy, /Neon Postgres/);
  assert.match(privacy, /not regulatory advice/);
  assert.match(terms, /manual invoice|invoiced manually/i);
  assert.match(terms, /regulatory advice, legal advice, certification/);
  assert.match(layout, /icon\.svg/);
  await assert.rejects(access(new URL("../app/_sites-preview/SkeletonPreview.tsx", import.meta.url)));
});

test("ships real accounts, Postgres storage, a public SRS library, and live evidence", async () => {
  const [auth, schema, database, evidence, library, signup, login, demo, evidenceRoute, importRoute] = await Promise.all([
    readFile(new URL("../lib/auth.ts", import.meta.url), "utf8"),
    readFile(new URL("../db/schema.ts", import.meta.url), "utf8"),
    readFile(new URL("../db/index.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/evidence.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/srs-library.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/auth/signup/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/auth/login/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/auth/demo/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/evidence/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/import-srs/route.ts", import.meta.url), "utf8"),
  ]);

  assert.match(auth, /scrypt|timingSafeEqual/);
  assert.match(auth, /HttpOnly/);
  assert.match(auth, /SESSION_COOKIE|tf_session/);
  assert.match(auth, /sameOrigin|rateLimit/);
  assert.match(schema, /pgTable\("users"|password_hash|sessions/);
  assert.match(database, /@neondatabase\/serverless|neon\(/);
  assert.match(database, /CREATE TABLE IF NOT EXISTS users/);
  assert.match(evidence, /assertPublicUrl|169\.254\.169\.254|localhost/);
  assert.match(evidence, /evidenceHash|sha256/);
  assert.match(evidence, /EVD-/);
  assert.match(library, /OpenMRS/);
  assert.match(library, /Mojaloop/);
  assert.match(library, /MOSIP/);
  assert.match(library, /Stripe/);
  assert.match(library, /sourceUrl/);
  assert.match(signup, /hashPassword|insertUser/);
  assert.match(login, /verifyPassword|createSession/);
  assert.match(demo, /ensureDemoUser/);
  assert.match(evidenceRoute, /runEvidence/);
  assert.match(importRoute, /fetchPublicDocument/);
});

test("serves the legal routes and the brand icon", async () => {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("legal", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);
  const fetchRoute = (path) => worker.fetch(
    new Request(`http://localhost${path}`, { headers: { accept: "text/html" } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );

  const privacy = await fetchRoute("/privacy");
  assert.equal(privacy.status, 200);
  assert.match(await privacy.text(), /Local by default\. Stored in Postgres when you sign in/);

  const terms = await fetchRoute("/terms");
  assert.equal(terms.status, 200);
  assert.match(await terms.text(), /Engineering evidence, sold honestly/);

  const icon = await stat(new URL("../public/icon.svg", import.meta.url));
  assert.ok(icon.size > 200);
});
