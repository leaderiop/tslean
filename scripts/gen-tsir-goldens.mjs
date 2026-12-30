// Corpus TSIR goldens (T-P0-14, TSL-C1/TSL-S6).
//
// Default mode: extract the fixtures corpus and write one canonical TSIR
// JSON per `fixtures/apps` module plus a manifest (per-module declaration
// outcomes incl. documented refusals; ERROR diagnostics only — advisory
// diagnostics depend on the local TypeScript patch, review I4, and are
// excluded from goldens).
//
// `--check`: recompute everything in memory and byte-compare against the
// committed goldens. Writes nothing; exit 0 identical, 1 otherwise.
//
// Run: node --experimental-strip-types scripts/gen-tsir-goldens.mjs [--check]

import "./lib/memory-limit.mjs"
import "./lib/handed-over.mjs"
import { readdirSync, writeFileSync, mkdirSync, readFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { ProjectRefused, formatDiagnostic, goldenFileName, tsirGoldenFiles } from "../packages/cli/src/corpus.ts"
import { extractTypeValid } from "../packages/cli/src/pipeline/extract.ts"
import { CORPUS, projectLayout } from "../packages/cli/src/pipeline/layout.ts"
import { idModule } from "../packages/tsir/src/index.ts"

export { goldenFileName }

const GOLDEN_DIR = CORPUS.goldens

/** Build the full golden payload (per-module canonical JSON + manifest). The
 * layout is `tsirGoldenFiles` (`packages/cli/src/corpus.ts`) and the
 * extraction is the type-valid one `ts-lean verify`'s extract step runs
 * (`pipeline/extract.ts`, T-PIPE-04): a corpus that does not type-check has
 * no goldens. Throws `ProjectRefused`. */
export async function buildGoldens(fixturesRoot = resolve(CORPUS.sourceRoot)) {
  const result = await extractTypeValid(projectLayout(CORPUS.tsconfig).tsconfig, fixturesRoot)
  return tsirGoldenFiles(result, { prefix: CORPUS.scopePrefix, source: CORPUS.source, scope: CORPUS.scope })
}

async function main() {
  const check = process.argv.includes("--check")
  let files
  try {
    ;({ files } = await buildGoldens())
  } catch (error) {
    if (!(error instanceof ProjectRefused)) throw error
    console.error(`gen-tsir-goldens: ${error.what}: ${error.diagnostics.length} error diagnostic(s)`)
    for (const d of error.diagnostics) console.error(`  ${formatDiagnostic(d, CORPUS.sourceRoot)}`)
    return 1
  }

  if (!check) {
    for (const [name, content] of Object.entries(files)) {
      const p = join(GOLDEN_DIR, name)
      mkdirSync(dirname(p), { recursive: true })
      writeFileSync(p, content, "utf8")
    }
    console.log(`gen-tsir-goldens: wrote ${Object.keys(files).length} goldens under ${GOLDEN_DIR}`)
    return 0
  }

  const problems = []
  for (const [name, content] of Object.entries(files)) {
    const p = resolve(GOLDEN_DIR, name)
    let committed
    try {
      committed = readFileSync(p, "utf8")
    } catch {
      problems.push(`missing golden: ${GOLDEN_DIR}/${name}`)
      continue
    }
    if (committed !== content) {
      problems.push(`stale golden: ${GOLDEN_DIR}/${name} (regenerate with node --experimental-strip-types scripts/gen-tsir-goldens.mjs)`)
    }
  }
  const committedNames = []
  try {
    for (const name of readDirNames(GOLDEN_DIR)) committedNames.push(name)
  } catch {
    problems.push(`missing golden directory: ${GOLDEN_DIR}`)
  }
  for (const name of committedNames) {
    if (!Object.hasOwn(files, name)) {
      problems.push(`orphan golden (no matching module): ${GOLDEN_DIR}/${name}`)
    }
  }
  if (problems.length > 0) {
    console.error(`gen-tsir-goldens --check: ${problems.length} problem(s):`)
    for (const p of problems) console.error(`  ${p}`)
    return 1
  }
  console.log(`gen-tsir-goldens --check: ${Object.keys(files).length} goldens byte-identical`)
  return 0
}

function readDirNames(dir) {
  return readdirSync(dir)
}

async function dispatch() {
  if (process.argv.includes("--report")) {
    await printParity()
    return 0
  }
  return main()
}

if (process.argv[1] !== undefined && import.meta.url.endsWith(process.argv[1].split("/").pop() ?? "")) {
  process.exit(await dispatch())
}

/** Print the parity markdown table (pasted into .plan/reports/P0-parity.md). */
export async function printParity() {
  const { manifest } = await buildGoldens()
  const perModule = new Map()
  for (const r of manifest.refused) {
    const mod = idModule(r.decl)
    const arr = perModule.get(mod) ?? []
    arr.push(...r.codes)
    perModule.set(mod, arr)
  }
  const byCode = new Map()
  for (const r of manifest.refused) {
    const mod = idModule(r.decl)
    byCode.set(mod, [...(byCode.get(mod) ?? []), ...r.codes])
  }
  const rows = []
  for (const mod of manifest.modules) {
    const codes = byCode.get(mod) ?? []
    const counts = {}
    for (const c of codes) counts[c] = (counts[c] ?? 0) + 1
    const codeText = codes.length === 0
      ? "—"
      : Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([c, n]) => `${c}×${n}`).join(" ")
    rows.push(`| \`${mod}\` | accepted | ${codes.length === 0 ? "all declarations extracted" : `${codes.length} declaration(s) refused`} | ${codeText} | ${codes.length === 0 ? "—" : "`deferred:T-P0-21`"} |`)
  }
  console.log(rows.join("\n"))
}

if (process.argv.includes("--report")) {
  await printParity()
  process.exit(0)
}
