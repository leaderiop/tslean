import { spawn } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

import { fileURLToPath } from "node:url"

export const title = "scripts/mutation-demo.mjs mutates a copy: fixtures/apps/permission-key.ts is byte-identical before, DURING and after a full run"

/** Run by hand: `node scripts/check-mutation-demo-copy.mjs` (exit 0 = clean). Deliberately NOT a `pnpm check` step: a new
 * step needs a DoD merge-gate row, which is a spec/ change and so a CCR reserved in a claim commit (PROTOCOL 7, 8);
 * T-TRK-08 reports wiring it as a follow-up. The in-gate half of the pin is tests/test-tree-purity.test.ts.
 *
 * T-TRK-08 (D-01). The demo used to rewrite the repository fixture in place (restored in `finally`), which any
 * concurrent reader (the differential test, check-source-maps, run-check) could see mutated, and a crash would
 * leave corrupted. This is the dynamic half of the pin (the static half is tests/test-tree-purity.test.ts):
 * it runs the WHOLE demo, with its report under a temporary directory (it writes no tracked file), and
 * reads the fixture every 2 ms while the demo runs. Any read whose sha256 differs from the pre-run one, a leftover
 * scratch directory (under the temp root or at the repository root: `src/cli.ts check` used to make `el-check-XXXX` there), a non-zero exit or a report that does not record `restored: true` fails the step. */
const FIXTURE = "fixtures/apps/permission-key.ts"
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex")

export async function run() {
  const before = sha256(readFileSync(FIXTURE))
  const leftoversBefore = new Set(readdirSync(tmpdir()).filter((name) => name.startsWith("tsl-mutation-demo-")))
  const rootScratch = () => new Set(readdirSync(".").filter((name) => /^(?:el-check-|\.tmp-|g2-diag-)/.test(name)))
  const rootBefore = rootScratch()
  const out = mkdtempSync(path.join(tmpdir(), "tsl-mutation-demo-out-"))
  let reads = 0
  const mutatedReads = []
  try {
    const child = spawn(process.execPath, ["scripts/mutation-demo.mjs"], { env: { ...process.env, MUTATION_DEMO_OUT: out }, stdio: ["ignore", "inherit", "inherit"] })
    const poll = setInterval(() => {
      try {
        const digest = sha256(readFileSync(FIXTURE))
        reads++
        if (digest !== before) mutatedReads.push(digest)
      } catch (error) {
        mutatedReads.push(`unreadable: ${error.code ?? error.message}`)
      }
    }, 2)
    const status = await new Promise((resolve, reject) => {
      child.once("error", reject)
      child.once("close", (code) => resolve(code ?? 1))
    }).finally(() => clearInterval(poll))
    const failures = []
    if (status !== 0) failures.push(`the demo exited ${status}`)
    if (mutatedReads.length > 0) failures.push(`${mutatedReads.length} of ${reads} reads of ${FIXTURE} during the run did not match the pre-run sha256 (${mutatedReads[0]})`)
    if (reads === 0) failures.push("the poller made no read (vacuous)")
    if (sha256(readFileSync(FIXTURE)) !== before) failures.push(`${FIXTURE} differs after the run`)
    let report = {}
    try { report = JSON.parse(readFileSync(path.join(out, "mutation-demo.json"), "utf8")) } catch { failures.push("no readable mutation-demo.json under MUTATION_DEMO_OUT") }
    if (report.restored !== true || report.fixtureSha256?.before !== before || report.fixtureSha256?.after !== before) failures.push("the report does not record the fixture sha256 as unchanged")
    const leftovers = readdirSync(tmpdir()).filter((name) => name.startsWith("tsl-mutation-demo-") && !name.startsWith("tsl-mutation-demo-out-") && !leftoversBefore.has(name))
    if (leftovers.length > 0) failures.push(`scratch directories left behind: ${leftovers.join(", ")}`)
    // src/cli.ts check used to make `el-check-XXXX` in the cwd (the repository root); it must leave nothing there now.
    const rootLeft = [...rootScratch()].filter((name) => !rootBefore.has(name))
    if (rootLeft.length > 0) failures.push(`scratch directories created at the repository root: ${rootLeft.join(", ")}`)
    if (failures.length > 0) {
      for (const failure of failures) console.error(`mutation-demo-copy: ${failure}`)
      return 1
    }
    console.log(`mutation-demo-copy: ${reads} reads of ${FIXTURE} during the run, 0 mutated; report under the temp root`)
    return 0
  } finally {
    rmSync(out, { recursive: true, force: true })
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exit(await run())
