/**
 * Extraction dashboard (DP-M03, artifact 01 §4.2 / §92 ≥90% extraction on the
 * supported subset) — KPI-res-01 feed.
 *
 * Paired metrics over the rule-tagged corpus (MOD-EL-002):
 *  - positive (fixtures/corpus/positive): every file is in R-1 — must extract.
 *  - negative (fixtures/corpus/negative): every file violates exactly one R-2
 *    rule — must reject with the EXACT `// expect-reject: E0xx` code.
 *
 * Paired reporting prevents gaming (artifact 01 §10): a high positive rate
 * means nothing unless the negatives still reject with typed diagnostics —
 * silent approximation is a P2 violation.
 *
 * Exit 0 = corpus clean (rates recorded); exit 2 = any misfire (gate).
 * Not authorable via valid TS (defensive paths): E019, E021, E041.
 */
import { readdirSync, readFileSync, mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"
import { extractModule } from "../../src/extract.ts"
import { ExtractError } from "../../src/elir.ts"

const OUT = ".reports/data/extraction-dashboard.json"
const misfires: string[] = []
let posOk = 0
let posTotal = 0
let negOk = 0
let negTotal = 0

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith(".ts"))
    .map((e) => path.join(dir, e.name))

for (const file of walk("fixtures/corpus/positive")) {
  posTotal++
  try {
    extractModule(file)
    posOk++
  } catch (e) {
    misfires.push(`${file}: positive corpus file REJECTED — ${(e as ExtractError).message}`)
  }
}

for (const file of walk("fixtures/corpus/negative")) {
  negTotal++
  const head = readFileSync(file, "utf8").split("\n")[0] ?? ""
  const expected = /expect-reject:\s*(E0\d\d)/.exec(head)?.[1]
  try {
    extractModule(file)
    misfires.push(`${file}: negative corpus file EXTRACTED — expected rejection ${expected ?? "(unspecified)"}`)
  } catch (e) {
    const err = e as ExtractError
    if (!(err instanceof ExtractError)) {
      misfires.push(`${file}: rejected with a non-ExtractError — ${String(err).slice(0, 120)}`)
    } else if (expected === undefined) {
      misfires.push(`${file}: missing "// expect-reject: E0xx" header (rejected with ${err.code})`)
    } else if (err.code !== expected) {
      misfires.push(`${file}: rejected with ${err.code}, expected ${expected} — ${err.message}`)
    } else {
      negOk++
    }
  }
}

const dashboard = {
  dashboardVersion: "extraction-dashboard/0",
  generatedAt: new Date().toISOString(),
  positive: { files: posTotal, extracted: posOk, rate: posTotal === 0 ? 0 : posOk / posTotal },
  negative: { files: negTotal, correctRejections: negOk, rate: negTotal === 0 ? 0 : negOk / negTotal },
  coverageNote: "E019/E021/E041 are defensive paths not reachable via valid authored TS; E034 is a defensive fallthrough since expression bodies are accepted (SUB-R-019); E050 is the project-level version gate (no fixture can express it).",
  misfires,
}

mkdirSync(path.dirname(OUT), { recursive: true })
writeFileSync(OUT, JSON.stringify(dashboard, null, 2) + "\n")
console.log(
  `extraction-dashboard: positive ${posOk}/${posTotal}, negative ${negOk}/${negTotal} — ${misfires.length} misfires`,
)
if (misfires.length > 0) {
  for (const m of misfires) console.error(`  MISFIRE ${m}`)
  process.exit(2)
}
