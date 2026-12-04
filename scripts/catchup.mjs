#!/usr/bin/env node
// Jobcraft catch-up (runs on the Mac, see scripts/run-catchup.sh and the LaunchAgent com.jobcraft.catchup).
// Some careers pages build their job list in the browser, or block cloud servers, so the daily crawl on
// Vercel can't read them. This asks Jobcraft which pages those are, opens each in headless Chrome on this
// Mac (from an Indian connection), and sends the rendered page back; Jobcraft picks out the jobs.
//
//   node catchup.mjs            # all pending pages
//   node catchup.mjs --dry      # list the pages only
// Needs: Google Chrome, and the CRON_SECRET in ./secret (chmod 600). Base URL: JOBCRAFT_URL or production.
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { execFile } from "node:child_process";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const BASE = process.env.JOBCRAFT_URL || "https://jobcraft-sooty.vercel.app";
const SECRET = readFileSync(join(here, "secret"), "utf8").trim();
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const DRY = process.argv.includes("--dry");
const auth = { Authorization: `Bearer ${SECRET}` };

function render(url) {
  const profile = mkdtempSync(join(tmpdir(), "jobcraft-chrome-"));
  return new Promise((resolve) => {
    execFile(CHROME, ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", `--user-data-dir=${profile}`, "--virtual-time-budget=20000", "--dump-dom", url],
      { timeout: 90000, maxBuffer: 20 * 1024 * 1024 }, (err, stdout) => {
        rmSync(profile, { recursive: true, force: true });
        resolve(err && !stdout ? null : stdout);
      });
  });
}

const res = await fetch(`${BASE}/api/cron/pending`, { headers: auth });
if (!res.ok) { console.error(`pending: HTTP ${res.status}`); process.exit(2); }
const { pages } = await res.json();
console.log(`${new Date().toISOString()} · ${pages.length} page(s) to read`);
let ok = 0, failed = 0;
for (const p of pages) {
  if (DRY) { console.log(`  - ${p.name} · ${p.url} · ${p.why ?? ""}`); continue; }
  const html = await render(p.url);
  if (!html) { failed++; console.log(`  ✗ ${p.name}: Chrome couldn't open it`); continue; }
  const r = await fetch(`${BASE}/api/cron/ingest`, { method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify({ id: p.id, url: p.url, html }) }).catch(() => null);
  const j = r ? await r.json().catch(() => ({})) : {};
  if (r?.ok) { ok++; console.log(`  ✓ ${p.name}: ${j.unchanged ? "unchanged" : `${j.jobs} job(s)`}`); }
  else { failed++; console.log(`  ✗ ${p.name}: ${j.error ?? `HTTP ${r?.status ?? "network"}`}`); }
}
console.log(`Catch-up: read ${ok} of ${pages.length} · failed ${failed}`);
process.exit(failed && !ok && pages.length ? 1 : 0);
