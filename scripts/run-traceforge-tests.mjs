// TRACEFORGE CLI: LOCAL PLAYWRIGHT EXECUTION
// Imports a generated JSON bundle and runs executable scenarios against a target.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";

const inputPath = resolve(process.argv[2] ?? "traceforge-tests.json");
if (!existsSync(inputPath)) {
  console.error(`TraceForge test bundle not found: ${inputPath}`);
  console.error("Export traceforge-tests.json from the workspace first.");
  process.exit(1);
}

const outputDirectory = resolve(process.env.TRACEFORGE_RESULTS_DIR ?? ".traceforge/executions");
mkdirSync(outputDirectory, { recursive: true });
const specPath = resolve(outputDirectory, "traceforge.generated.spec.js");
const configPath = resolve(outputDirectory, "traceforge.playwright.config.cjs");
const bundle = JSON.parse(readFileSync(inputPath, "utf8"));
writeFileSync(resolve(outputDirectory, "traceforge-tests.json"), JSON.stringify(bundle, null, 2));
writeFileSync(specPath, `const { test, expect } = require("@playwright/test");\nconst cases = require("./traceforge-tests.json");\nfor (const scenario of cases.tests) { test(scenario.title, async ({ page }) => { test.skip(!scenario.executable, "Needs review or target profile."); await page.goto(cases.profile.baseUrl + (scenario.target?.route ?? "/")); if (scenario.target?.locatorHint) await expect(page.locator(scenario.target.locatorHint)).toBeVisible(); else await expect(page).toHaveURL(/./); }); }\n`);
writeFileSync(configPath, `module.exports = { testDir: ${JSON.stringify(outputDirectory)}, reporter: [["list"], ["json", { outputFile: ${JSON.stringify(resolve(outputDirectory, "results.json"))} }], ["html", { outputFolder: ${JSON.stringify(resolve(outputDirectory, "html"))}, open: "never" }]], use: { headless: process.env.HEADED !== "1", trace: "retain-on-failure", screenshot: "only-on-failure", video: "retain-on-failure" } };\n`);

const npx = process.platform === "win32" ? "npx.cmd" : "npx";
const result = spawnSync(npx, ["playwright", "test", specPath, "--config", configPath], { stdio: "inherit", env: process.env });
if (result.error) {
  console.error("Playwright is not installed. Run: npm install -D @playwright/test && npx playwright install chromium");
  process.exit(1);
}
process.exit(result.status ?? 1);
