/**
 * §93 pilot — qadi-source census (CCR-EL-048 follow-through): runs the
 * per-declaration extraction census over the REAL qadi core modules and
 * aggregates the refusal codes into a dialect-extension ranking.
 *
 * The point is §93-grade honesty on DP-M03's KPI: extraction success
 * measured on non-curated production code, with every refusal attributed to
 * a diagnostic code — so the next dialect extension is bought by evidence,
 * not taste.
 *
 * Deterministic per qadi PIN (T-TRK-29): the census reads the commit named by
 * `scripts/qadi-pin.json`, exported from qadi's git object database into a
 * scratch directory under the OS temp root (`scripts/lib/qadi-snapshot.mjs`), never the
 * live `../qadi` working tree; a dirty or moved checkout prints a note, and a
 * pin absent from it is a skip (exit 0, no output). `source` is then
 * `qadi@<sha7>:packages/core/src`. `QADI_SRC` reads a directory as given
 * (explicit mode; `source` is that string).
 *
 * Refresh rule: this file and .reports/tsl/census/qadi.json are regenerated
 * only by a task that changes census output (against the unchanged pin), by a
 * pin-bump task (`node scripts/qadi-pin.mjs <rev>`, pin and both files in one
 * diff), or by T-TRK-29; never by hand, never against the live checkout.
 *
 * Usage: node scripts/qadi-census.mjs [--out <dir>]
 *   env: QADI_ROOT (default ../qadi), QADI_PIN (default scripts/qadi-pin.json), QADI_SRC (explicit mode)
 */
import "./lib/handed-over.mjs"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { extractCensus } from "../src/extract.ts"
import { interruptPoint, openQadi } from "./lib/qadi-snapshot.mjs"

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const args = process.argv.slice(2)
let OUT = ".reports/pilot"
for (let index = 0; index < args.length; index++) {
  if (args[index] !== "--out" || args[index + 1] === undefined) {
    console.error("usage: node scripts/qadi-census.mjs [--out <dir>]")
    process.exit(4)
  }
  OUT = args[index + 1]
  index++
}

const sourceDateEpoch = process.env.SOURCE_DATE_EPOCH
const sourceDateSeconds = sourceDateEpoch === undefined ? undefined : Number(sourceDateEpoch)
if (sourceDateSeconds !== undefined && !Number.isFinite(sourceDateSeconds)) {
  console.error("qadi-census: SOURCE_DATE_EPOCH must be a Unix timestamp")
  process.exit(4)
}
// No `generatedAt` in the output: the census is tracked and re-generated, and
// a wall-clock stamp made every run dirty the tree (T-M0-19). The SOURCE_DATE_EPOCH
// override stays accepted for the determinism harness, with no output effect.

const snapshot = openQadi({ repoRoot: REPO_ROOT })
if (snapshot.kind === "skipped") {
  console.log(snapshot.reason)
  process.exit(0)
}
for (const note of snapshot.notes) console.log(note)
try {
  await census(snapshot)
} finally {
  snapshot.dispose()
}

async function census(snapshot) {
  const SRC = snapshot.kind === "pinned" ? snapshot.srcDir : process.env.QADI_SRC
  // Never a scratch path: it would differ per run.
  const SOURCE = snapshot.kind === "pinned" ? `qadi@${snapshot.sha.slice(0, 7)}:packages/core/src` : SRC
  const files = fs
    .readdirSync(SRC)
    .filter((f) => f.endsWith(".ts") && !f.endsWith(".d.ts"))
    .sort()

  const modules = []
  const codeTally = new Map()
  let declaredTotal = 0
  let extractedTotal = 0
  let refusedTotal = 0
  let reexportsTotal = 0
  let wiringTotal = 0

  for (const f of files) {
    // T-TRK-29: a SIGINT/SIGTERM received during the synchronous extraction aborts here (no output written).
    await interruptPoint()
    const path = `${SRC}/${f}`
    let census
    try {
      census = extractCensus(path)
    } catch (e) {
      // parse-level failure (the whole file is beyond the dialect) — record it
      // as one refused module with the parser's message
      modules.push({
        source: f,
        declared: null,
        extracted: null,
        refused: null,
        reexports: null,
        parseError: String(e.message ?? e).slice(0, 200),
      })
      continue
    }
    const extracted = census.summary.extracted
    const refused = census.summary.refused
    const reexports = census.summary.reexports
    const wiring = census.summary.wiring
    declaredTotal += census.summary.declared
    extractedTotal += extracted
    refusedTotal += refused
    reexportsTotal += reexports
    wiringTotal += wiring
    for (const d of census.declarations) {
      if (d.verdict === "refused" && d.code !== undefined) {
        codeTally.set(d.code, (codeTally.get(d.code) ?? 0) + 1)
      }
    }
    modules.push({
      source: f,
      declared: census.summary.declared,
      extracted,
      refused,
      reexports,
      wiring,
      refusals: census.declarations
        .filter((d) => d.verdict === "refused")
        .map((d) => ({ name: d.name, code: d.code, snippet: d.snippet })),
    })
  }

  const codeRanking = [...codeTally.entries()].sort((a, b) => b[1] - a[1])
  const out = {
    censusVersion: "el-census/0",
    source: SOURCE,
    modules,
    summary: {
      modules: modules.length,
      declaredTotal,
      extractedTotal,
      refusedTotal,
      reexportsTotal,
      wiringTotal,
      extractionRate: declaredTotal === 0 ? 0 : Number((extractedTotal / declaredTotal).toFixed(4)),
      codeRanking: codeRanking.map(([code, count]) => ({ code, count })),
    },
  }
  await interruptPoint()
  fs.mkdirSync(OUT, { recursive: true })
  fs.writeFileSync(`${OUT}/qadi-census.json`, JSON.stringify(out, null, 2) + "\n")

  console.log(`qadi-census: ${extractedTotal}/${declaredTotal} declarations extract across ${modules.length} modules (${((extractedTotal / Math.max(declaredTotal, 1)) * 100).toFixed(1)}%)`)
  console.log(`  refused: ${refusedTotal}, re-export barrels (excluded from refusal accounting): ${reexportsTotal}, schema-wiring (produces no ELIR content, excluded from refusal accounting): ${wiringTotal}`)
  console.log("refusal-code ranking:")
  for (const [code, n] of codeRanking) console.log(`  ${code}: ${n}`)
  const parseFailed = modules.filter((m) => m.parseError !== undefined)
  if (parseFailed.length > 0) console.log(`parse-level failures: ${parseFailed.map((m) => m.source).join(", ")}`)
}
