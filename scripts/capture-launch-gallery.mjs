// TRACEFORGE LAUNCH: capture Product Hunt gallery shots from the running app.
// Usage: node scripts/capture-launch-gallery.mjs [baseUrl]
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const base = process.argv[2] ?? "http://localhost:3210/";
const outDir = path.resolve("launch/gallery");
const shots = [
  ["01-home-hero", async (page) => { await page.waitForTimeout(1200); }],
  ["02-live-engine-output", async (page) => { await page.getByText("LIVE ENGINE OUTPUT").scrollIntoViewIfNeeded(); await page.waitForTimeout(700); }],
  ["03-standards", async (page) => { await page.getByText("PICK THE STANDARD YOU HAVE TO SATISFY").scrollIntoViewIfNeeded(); await page.waitForTimeout(700); }],
  ["04-workspace", async (page) => {
    await page.getByRole("button", { name: /Try free/ }).click();
    await page.waitForTimeout(900);
  }],
  ["05-readiness-report", async (page) => {
    await page.getByRole("button", { name: /Use sample SRS/ }).click();
    await page.getByRole("button", { name: /Assess readiness/ }).click();
    await page.waitForTimeout(4200);
  }],
  ["06-clause-findings", async (page) => { await page.waitForTimeout(400); }],
  ["07-test-matrix", async (page) => {
    await page.getByRole("button", { name: /Test cases/ }).first().click();
    await page.waitForTimeout(900);
  }],
  ["08-requirements", async (page) => {
    await page.getByRole("button", { name: /Requirements/ }).first().click();
    await page.waitForTimeout(900);
  }],
  ["09-audit-page", async (page) => {
    await page.getByRole("button", { name: "Audit Readiness" }).first().click();
    await page.waitForTimeout(1100);
  }],
  ["10-pricing", async (page) => {
    await page.getByRole("button", { name: "Pricing" }).first().click();
    await page.waitForTimeout(1100);
  }],
];

async function launch() {
  try {
    return await chromium.launch();
  } catch {
    return await chromium.launch({ channel: "msedge" });
  }
}

await mkdir(outDir, { recursive: true });
const browser = await launch();
const context = await browser.newContext({ viewport: { width: 1279, height: 760 }, deviceScaleFactor: 1 });
const page = await context.newPage();
await page.goto(base, { waitUntil: "networkidle" });

for (const [name, prepare] of shots) {
  await prepare(page);
  await page.screenshot({ path: path.join(outDir, `${name}.png`) });
  console.log(`captured ${name}`);
}

await browser.close();
console.log(`Gallery written to ${outDir}`);
