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

import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { extractProgram } from "../packages/front/src/index.ts"
import { SCHEMA_VERSION, toCanonicalJson } from "../packages/tsir/src/index.ts"

const GOLDEN_DIR = "fixtures/golden/tsir"
const APPS_PREFIX = "apps/"

/** Golden file name for one module path (`apps/ledger-service.ts` →
 * `apps__ledger-service.tsir.json`, the canonical module file pattern). */
export function goldenFileName(modulePath) {
  return `${modulePath.replaceAll("/", "__").replace(/\.ts$/, "")}.tsir.json`
}

/** Build the full golden payload (per-module canonical JSON + manifest). */
export async function buildGoldens(fixturesRoot = resolve("fixtures")) {
  const { program, outcomes, realmReliances: reliances } = await extractProgram("tsconfig.json", { repoRoot: fixturesRoot })

  /** @type {Map<string, Array<{ decl: string, status: string, codes: string[] }>>} */
  const outcomesByModule = new Map()
  for (const o of outcomes) {
    const sep = o.decl.indexOf("#")
    const withPrefix = o.decl.slice(0, sep)
    const modulePath = withPrefix.slice(withPrefix.indexOf(":") + 1)
    const entry = { decl: o.decl, status: o.status, codes: o.codes.map((c) => String(c)) }
    const arr = outcomesByModule.get(modulePath)
    if (arr === undefined) outcomesByModule.set(modulePath, [entry])
    else arr.push(entry)
  }

  /** @type {Record<string, string>} */
  const files = {}
  /** @type {string[]} */
  const covered = []
  for (const mod of program.modules) {
    if (!mod.path.startsWith(APPS_PREFIX)) continue
    files[goldenFileName(mod.path)] = `${toCanonicalJson(mod)}\n`
    covered.push(mod.path)
  }

  const refused = outcomes
    .filter((o) => o.status === "refused" && o.decl.slice(o.decl.indexOf(":") + 1, o.decl.indexOf("#")).startsWith(APPS_PREFIX))
    .map((o) => ({ decl: o.decl, codes: o.codes.map((c) => String(c)), span: o.span }))
  // Type-only declarations carry the only span a named type has (TSIR type
  // declarations are span-less); the source maps (T-P2-08) resolve named
  // types through it. Synthesized types (inline literals, literal unions)
  // have no source statement and are absent.
  const typeSpans = outcomes
    .filter((o) => o.status === "typeOnly" && o.span !== undefined && o.decl.slice(o.decl.indexOf(":") + 1, o.decl.indexOf("#")).startsWith(APPS_PREFIX))
    .map((o) => ({ decl: o.decl, span: o.span }))
  const errorDiagnostics = program.diagnostics.filter((d) => d.category === "error")
  // T-P3-11: the declarations whose extraction relies on realm assumption 6
  // (spec 007 §6/§10), each with its located assumption id; every theorem
  // about one of them holds under that assumption.
  const realmReliances = reliances
    .filter((r) => r.decl.slice(r.decl.indexOf(":") + 1, r.decl.indexOf("#")).startsWith(APPS_PREFIX))
    .map((r) => ({ decl: r.decl, assumption: r.assumption, id: r.id, span: r.span }))

  const manifest = {
    goldenVersion: "tsir-goldens/1",
    // The module goldens are envelope-less TSIR modules: this is the version
    // they were written under, which every reader states back to the decoder
    // (`decodeTsirModule`, EL-COMP-005 §8) instead of assuming one.
    schemaVersion: SCHEMA_VERSION,
    source: "fixtures/tsconfig.json",
    scope: "fixtures/apps",
    modules: covered.sort(),
    refused,
    typeSpans,
    errorDiagnostics: errorDiagnostics.map((d) => ({ code: d.code, span: d.span })),
    realmReliances,
    // contentHash deliberately NOT recorded: it covers the in-memory program
    // (incl. advisory diagnostics, which depend on the local TypeScript patch
    // per review I4) and would make the committed manifest environment-
    // sensitive. The per-module goldens + manifest above are the contract.
  }
  files["manifest.json"] = `${JSON.stringify(manifest, null, 2)}\n`
  return { files, manifest }
}

async function main() {
  const check = process.argv.includes("--check")
  const { files } = await buildGoldens()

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
    const mod = r.decl.slice(r.decl.indexOf(":") + 1, r.decl.indexOf("#"))
    const arr = perModule.get(mod) ?? []
    arr.push(...r.codes)
    perModule.set(mod, arr)
  }
  const byCode = new Map()
  for (const r of manifest.refused) {
    const mod = r.decl.slice(r.decl.indexOf(":") + 1, r.decl.indexOf("#"))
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
