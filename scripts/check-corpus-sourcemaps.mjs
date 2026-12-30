// Corpus source-map round trip (T-P2-08, EL-COMP-004, step 79).
//
// For each `lean/TsLeanCorpus/Apps/<Module>.lean` the committed
// `<Module>.sourcemap.json` must (a) verify against the real Lean text and the
// real TS source (`verifySourceMap`: declaration at its Lean line, span inside
// the file with agreeing line/column, span text names the identifier, forward
// and reverse lookups agree), and (b) account for EVERY declaration of the
// module's TSIR golden and of the golden manifest: each TSIR function,
// constant and type is an entry (or a translator refusal), each front-end
// refusal is in `refused`. That second half is an oracle independent of the
// map builder, so a builder that silently dropped a declaration fails here.
// Every function, constant and type entry carries exactly its TSIR span: a type
// too (tsir/0.10, T-P0-27), so a type entry without a span is a problem.
//
// Byte-identity of the maps with a fresh translation is `gen-corpus-lean.mjs
// --check` (step 74). Writes nothing.
//
// Run: node --experimental-strip-types scripts/check-corpus-sourcemaps.mjs

import "./lib/handed-over.mjs"
import { readFileSync, readdirSync, existsSync } from "node:fs"
import { resolve } from "node:path"
import { summarize, translate, verifySourceMap, withoutDefects } from "../packages/translate/src/index.ts"
import { decodeTsirModule, idModule } from "../packages/tsir/src/index.ts"

const GOLDEN_DIR = "fixtures/golden/tsir"
const LEAN_DIR = "lean"
const CORPUS_ROOT = "TsLeanCorpus"
const CORPUS_DIR = `${LEAN_DIR}/${CORPUS_ROOT}`

/** A span's JSON with sorted keys: the committed map and the TSIR golden spell one span with their own key order. */
const canonical = (span) => (span === undefined || span === null ? String(span) : JSON.stringify(Object.keys(span).sort().map((k) => [k, span[k]])))

/** The span problems of one module's committed map against its TSIR golden: every function, constant and type entry
 * carries exactly its TSIR span, a type's included (`tsir/0.10`, T-P0-27), so a type entry without a span, or with
 * another one, is a problem. A declaration without an entry is the oracle's concern, not this one's. */
export function tsirSpanProblems(mod, map) {
  const problems = []
  for (const f of [...mod.functions, ...mod.constants, ...mod.types]) {
    const entry = map.entries.find((e) => e.tsirId === f.id)
    if (entry === undefined) continue
    if (entry.ts === null) problems.push(`${mod.path}: ${f.id} has no span`)
    else if (canonical(entry.ts) !== canonical(f.span)) problems.push(`${mod.path}: ${f.id} span differs from its TSIR span`)
  }
  return problems
}

export function checkCorpusSourceMaps() {
  const problems = []
  const manifest = JSON.parse(readFileSync(resolve(GOLDEN_DIR, "manifest.json"), "utf8"))
  const maps = []
  const seenMapFiles = new Set()
  const goldens = readdirSync(resolve(GOLDEN_DIR)).filter((f) => f.endsWith(".tsir.json")).sort().map((name) => {
    // Validated against the version the manifest states (EL-COMP-005 §8): an unknown version or key is refused. What is translated and
    // compared is the decoded module: a type that is written once is no declaration of it.
    try {
      return decodeTsirModule(manifest.schemaVersion, JSON.parse(readFileSync(resolve(GOLDEN_DIR, name), "utf8")))
    } catch (e) {
      throw new Error(`check-corpus-sourcemaps: ${GOLDEN_DIR}/${name}: ${e instanceof Error ? e.message : String(e)}`)
    }
  })
  // Every Lean name, file and line is the translation's (`modules`, `declarations`): this script spells none.
  const translation = withoutDefects(translate(goldens.filter((mod) => mod.path.startsWith("apps/")), { root: CORPUS_ROOT }))
  if (translation.projectRefusals.length > 0) throw new Error(`check-corpus-sourcemaps: the golden modules are refused: ${translation.projectRefusals.map((r) => r.message).join("; ")}`)
  for (const mod of goldens) {
    if (!mod.path.startsWith("apps/")) continue
    const identity = translation.modules.get(mod.path)
    const base = `${LEAN_DIR}/${identity.file.replace(/\.lean$/, "")}`
    const mapPath = `${base}.sourcemap.json`
    seenMapFiles.add(mapPath)
    if (!existsSync(resolve(mapPath))) {
      problems.push(`missing source map: ${mapPath}`)
      continue
    }
    const map = JSON.parse(readFileSync(resolve(mapPath), "utf8"))
    maps.push(map)
    const leanText = readFileSync(resolve(`${base}.lean`), "utf8")
    const readSource = (file) => {
      try {
        return readFileSync(resolve("fixtures", file), "utf8")
      } catch {
        return undefined
      }
    }
    for (const p of verifySourceMap(map, { prefix: identity.lean, leanFile: leanText, readSource })) problems.push(`${mod.path}: ${p}`)

    // Oracle: every TSIR declaration is accounted for.
    const mapped = new Set(map.entries.map((e) => e.tsirId))
    const refusedIds = new Set(map.refused.map((r) => r.tsirId))
    const leanOf = (id) => {
      const outcome = translation.declarations.get(id)
      return outcome?.status === "emitted" ? outcome.lean : null
    }
    const need = [...mod.functions, ...mod.constants, ...mod.types].map((d) => [d.id, leanOf(d.id)])
    for (const [id, lean] of need) {
      if (!mapped.has(id) && !refusedIds.has(id)) problems.push(`${mod.path}: ${id} is neither mapped nor reported refused`)
      const entry = map.entries.find((e) => e.tsirId === id)
      if (entry !== undefined && lean !== null && entry.lean !== lean) problems.push(`${mod.path}: ${id} maps to ${entry.lean}, expected ${lean}`)
    }
    for (const e of map.entries) {
      if (!need.some(([id]) => id === e.tsirId)) problems.push(`${mod.path}: map entry ${e.tsirId} is not a TSIR declaration`)
    }
    problems.push(...tsirSpanProblems(mod, map))
    for (const r of manifest.refused.filter((row) => idModule(row.decl) === mod.path)) {
      if (!map.refused.some((m) => m.reporter === "front" && m.tsirId === r.decl)) problems.push(`${mod.path}: front refusal ${r.decl} is missing from the map`)
    }
  }
  const committed = readdirSync(resolve(CORPUS_DIR, "Apps")).filter((f) => f.endsWith(".sourcemap.json")).map((f) => `${CORPUS_DIR}/Apps/${f}`)
  // With the goldens and the maps both gone, neither could tell of the other (T-P6-557).
  if (maps.length === 0) problems.push("no source map was compared")
  for (const f of committed) if (!seenMapFiles.has(f)) problems.push(`orphan source map: ${f}`)
  return { problems, maps }
}

if (process.argv[1] !== undefined && import.meta.url.endsWith(process.argv[1].split("/").pop() ?? "")) {
  const { problems, maps } = checkCorpusSourceMaps()
  if (problems.length > 0) {
    console.error(`check-corpus-sourcemaps: ${problems.length} problem(s):`)
    for (const p of problems.slice(0, 40)) console.error(`  ${p}`)
    process.exit(1)
  }
  const t = summarize(maps)
  console.log(
    `check-corpus-sourcemaps: ${maps.length} modules round-trip: ${t.functions} functions + ${t.constants} constants spanned from TSIR; ` +
      `${t.types} types (${t.typesWithSpan} spanned from TSIR, ${t.typesWithoutSpan} synthesized without one); ` +
      `${t.refusedFront} front-end refusals and ${t.refusedTranslator} translator refusals reported`,
  )
}
