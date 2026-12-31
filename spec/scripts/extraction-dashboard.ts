/**
 * Extraction dashboard (DP-M03, artifact 01 §4.2 / §92 ≥90% extraction on the
 * supported subset) — KPI-res-01 feed.
 *
 * Paired metrics over the rule-tagged corpus (MOD-EL-002):
 *  - positive (fixtures/corpus/positive): every file is in R-1 — must extract
 *    AND the generated Lean must compile through the real `lean` binary, not
 *    just parse as ELIR (CCR-EL-051 — extraction success alone missed a real
 *    binding-site keyword-escaping bug in find/map/filter/every arrow
 *    params; this closes that class of gap for the whole corpus, not one
 *    fixture).
 *  - negative (fixtures/corpus/negative): every file violates exactly one R-2
 *    rule — must reject with the EXACT `// expect-reject: E0xx` code.
 *
 * Paired reporting prevents gaming (artifact 01 §10): a high positive rate
 * means nothing unless the negatives still reject with typed diagnostics —
 * silent approximation is a P2 violation.
 *
 * Exit 0 = corpus clean and the recorded rates are these; exit 2 = any misfire (gate); exit 1 = the
 * recorded file is another one. Only `--write` writes it: as a check it runs beside suites, whose
 * results are not kept when a tracked file is written meanwhile (T-P6-758).
 * Not authorable via valid TS (defensive paths): E019, E021, E041.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { processToolchain, resolveLake } from "../../packages/cli/src/lean/index.ts"
import { leanRunText } from "../../scripts/lib/lean-run.mjs"
import { extractModule } from "../../src/extract.ts"
import { emitModule } from "../../src/emitLean.ts"
import { ExtractError } from "../../src/elir.ts"
import "../../scripts/lib/handed-over.mjs"

const OUT = ".reports/data/extraction-dashboard.json"
const write = process.argv.slice(2).includes("--write")
/** Lean through the `LeanToolchain` port (D-12 L1, T-PIPE-11). */
const lean = processToolchain(resolveLake())
const LEAN_TMP = ".reports/tmp/corpus-lean"
const misfires: string[] = []
let posOk = 0
let posCompiled = 0
let posTotal = 0
let negOk = 0
let negTotal = 0

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith(".ts"))
    .map((e) => path.join(dir, e.name))

mkdirSync(LEAN_TMP, { recursive: true })
for (const file of walk("fixtures/corpus/positive")) {
  posTotal++
  let mod
  try {
    mod = extractModule(file)
    posOk++
  } catch (e) {
    misfires.push(`${file}: positive corpus file REJECTED — ${(e as ExtractError).message}`)
    continue
  }
  const leanSrc = emitModule(mod)
  const leanFile = path.join(LEAN_TMP, path.basename(file).replace(/\.ts$/, ".lean"))
  writeFileSync(leanFile, leanSrc)
  const run = lean.elaborate(process.cwd(), { name: "corpus-lean", file: path.basename(leanFile), text: leanSrc })
  if (run.exit === 0) {
    posCompiled++
  } else {
    misfires.push(`${file}: extracted but the generated Lean FAILED TO COMPILE — ${leanRunText(run).slice(0, 300)}`)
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
  // No `generatedAt`: the file is tracked and compared by every
  // `pnpm check`; the git commit date is the generation date (EL-COMP-009
  // determinism discipline, PROTOCOL §11.5 — no wall-clock in committed JSON).
  positive: {
    files: posTotal,
    extracted: posOk,
    rate: posTotal === 0 ? 0 : posOk / posTotal,
    compiled: posCompiled,
    compiledRate: posTotal === 0 ? 0 : posCompiled / posTotal,
  },
  negative: { files: negTotal, correctRejections: negOk, rate: negTotal === 0 ? 0 : negOk / negTotal },
  coverageNote: "E019/E021/E041 are defensive paths not reachable via valid authored TS; E034 is a defensive fallthrough since expression bodies are accepted (SUB-R-019); E050 is the project-level version gate (no fixture can express it).",
  misfires,
}

const text = JSON.stringify(dashboard, null, 2) + "\n"
if (write) {
  mkdirSync(path.dirname(OUT), { recursive: true })
  writeFileSync(OUT, text)
}
console.log(
  `extraction-dashboard: positive ${posOk}/${posTotal} extracted, ${posCompiled}/${posTotal} compiled through real lean; negative ${negOk}/${negTotal} — ${misfires.length} misfires`,
)
if (misfires.length > 0) {
  for (const m of misfires) console.error(`  MISFIRE ${m}`)
  process.exit(2)
}
if (!write && (!existsSync(OUT) || readFileSync(OUT, "utf8") !== text)) {
  console.error(`extraction-dashboard: ${OUT} is not what the corpus gives now; run: node --experimental-strip-types spec/scripts/extraction-dashboard.ts --write`)
  process.exit(1)
}
