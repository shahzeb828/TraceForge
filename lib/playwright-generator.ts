// TRACEFORGE ENGINE: PLAYWRIGHT OUTPUT
// Produces canonical JSON plus a draft or executable Playwright scaffold.
import type { AnalysisResult, TestCase } from "./srs-engine";

export type TestTargetProfile = {
  baseUrl: string;
  applicationName: string;
  authSetup?: string;
  routeHints?: Record<string, string>;
  locatorHints?: Record<string, string>;
  apiBaseUrl?: string;
};

export type GeneratedPlaywrightBundle = {
  executable: boolean;
  reason?: string;
  json: string;
  spec: string;
};

function testTargetFor(test: TestCase, profile: TestTargetProfile) {
  return profile.routeHints?.[test.requirementId] ?? profile.routeHints?.[test.module] ?? "/";
}

export function generatePlaywrightBundle(analysis: AnalysisResult, profile?: TestTargetProfile): GeneratedPlaywrightBundle {
  const executable = Boolean(profile?.baseUrl && profile.applicationName);
  const reason = executable ? undefined : "Configure an application name and base URL before executing generated tests.";
  const cases = analysis.tests.map((test) => ({
    ...test,
    target: profile ? { baseUrl: profile.baseUrl, route: testTargetFor(test, profile), locatorHint: profile.locatorHints?.[test.requirementId] } : undefined,
    executable: executable && test.reviewStatus !== "NEEDS_REVIEW",
  }));
  const json = JSON.stringify({ version: 1, generatedAt: new Date().toISOString(), profile, analysisMetadata: analysis.analysisMetadata, tests: cases }, null, 2);
  const spec = `import { test, expect } from "@playwright/test";
import cases from "./traceforge-tests.json" with { type: "json" };

const profile = cases.profile;

for (const scenario of cases.tests) {
  test(scenario.title, async ({ page }) => {
    test.skip(!scenario.executable, "This case needs human review or an application target profile.");
    await page.goto(profile.baseUrl + (scenario.target?.route ?? "/"));
    // TraceForge keeps the requirement oracle visible in the generated artifact.
    // Add application-specific locators or use locatorHints before approving this case.
    if (scenario.target?.locatorHint) {
      await expect(page.locator(scenario.target.locatorHint)).toBeVisible();
    } else {
      await expect(page).toHaveURL(/./);
    }
  });
}
`;
  return { executable, reason, json, spec };
}

export function exportablePlaywrightJson(analysis: AnalysisResult, profile?: TestTargetProfile) {
  return generatePlaywrightBundle(analysis, profile).json;
}

export function exportablePlaywrightSpec(analysis: AnalysisResult, profile?: TestTargetProfile) {
  return generatePlaywrightBundle(analysis, profile).spec;
}
