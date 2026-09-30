// Corpus Lean generation (T-P2-09, TSL-S5/S6, ADR-EL-013).
//
// Default mode: load the committed TSIR goldens (T-P0-14), translate each
// covered app module through `translateProgram`, and write
// `lean/TsLeanCorpus/<Module>.lean` (namespace-wrapped, deterministic, no
// timestamps). The corpus covers every apps module with a golden.
//
// `--check`: regenerate in memory and byte-compare against the committed
// corpus. Writes nothing; exit 0 identical, 1 otherwise.
//
// `External.lean` (T-P2-09-F2): one `opaque` per signature-keyed external the
// corpus calls (the emitter and this generator share `externalSignature`).
//
// `Shapes.lean` (T-P2-09-F4): the canonical structure per structural record
// shape; per-module `Record_X` are abbrevs of it, so a record value crosses
// module boundaries (TS records are structural).
//
// `Apps/<Module>.sourcemap.json` (T-P2-08): one source map per module, Lean
// declaration <-> TS span, refused declarations reported (spec 004).
//
// `<Module>/Oracle.lean` + `Oracle.lean` (T-P4-02): the DRT oracle of each
// module (tsl-value/0 codecs + dispatch entries running the generated
// definitions) and the `tsl-oracle` executable root that links them
// (`packages/translate/src/oracle.ts`, EL-COMP-009 §7).
//
// Lake-build status (check-step 75): see .plan/reports/P2-corpus-frontier.md.
//
// Run: node --experimental-strip-types scripts/gen-corpus-lean.mjs [--check]

import { createHash } from "node:crypto"
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs"
import { join, resolve } from "node:path"
import { decodeTsirProgram } from "../packages/tsir/src/index.ts"
import { moduleDependencies, translateProgram } from "../packages/translate/src/emit.ts"
import { collectExternalSignatures, renderExternalsFile } from "../packages/translate/src/externals.ts"
import { collectShapes, renderShapesFile } from "../packages/translate/src/shapes.ts"
import { buildSourceMap, renderSourceMap } from "../packages/translate/src/sourcemap.ts"
import { oracleFiles } from "../packages/translate/src/oracle.ts"

const CORPUS_DIR = "lean/TsLeanCorpus"
const GOLDEN_DIR = "fixtures/golden/tsir"
const HASH = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"

const pascal = (segment) =>
  segment
    .split(/[-_.]/)
    .map((w) => (w === "" ? "" : w[0].toUpperCase() + w.slice(1)))
    .join("")

function goldenModuleFiles(reverse = false) {
  const names = readdirSync(resolve(GOLDEN_DIR)).filter((f) => f.endsWith(".tsir.json"))
  // `reverse` is the determinism gate's (T-P2-14) order perturbation: the
  // output must not depend on the order modules are visited.
  return reverse ? names.sort().reverse() : names
}

/** Translate the golden modules (one Lean file per app module — lake maps a
 * module name to exactly one file). */
export function buildCorpus({ reverse = false } = {}) {
  const manifest = JSON.parse(readFileSync(resolve(GOLDEN_DIR, "manifest.json"), "utf8"))
  const files = {}
  const modules = []
  const covered = []
  for (const name of goldenModuleFiles(reverse)) {
    const rawModule = JSON.parse(readFileSync(resolve(GOLDEN_DIR, name), "utf8"))
    // The goldens' version is the manifest's (T-P0-59): the envelope carries
    // it, so a golden set outside the accepted range is refused here.
    let program
    try {
      program = decodeTsirProgram({
        schemaVersion: manifest.schemaVersion,
        project: { tsconfig: "tsconfig.json", compilerOptions: {}, typescriptVersion: "7.0.2" },
        dependencies: {},
        modules: [rawModule],
        diagnostics: [],
        contentHash: HASH,
      })
    } catch (e) {
      throw new Error(`gen-corpus-lean: ${GOLDEN_DIR}/${name}: ${e instanceof Error ? e.message : String(e)}`)
    }
    const modulePath = program.modules[0]?.path ?? ""
    if (!modulePath.startsWith("apps/")) continue
    const segments = modulePath
      .replace(/\.ts$/, "")
      .split("/")
      .map(pascal)
    covered.push(program.modules[0])
    const depImports = moduleDependencies(program.modules[0]).map((d) => `import TsLeanCorpus.${d.replace(/\.ts$/, "").split("/").map(pascal).join(".")}`)
    const facadeImports = ["import TsLean", "import TsLean.Value", "import TsLeanCorpus.External", "import TsLeanCorpus.Shapes", ...depImports, "", "open TsLean", ""].join("\n")
    const merged = `${facadeImports}\n${translateProgram(program)
      .map((file) => file.content)
      .join("\n")}`
    files[`${segments.join("/")}.lean`] = merged
    // Type declarations carry no span in TSIR; the manifest's statement spans
    // (front-end census outcomes) locate the named ones. Refused declarations
    // come from the same manifest.
    const ofModule = (row) => row.decl.slice(row.decl.indexOf(":") + 1, row.decl.indexOf("#")) === modulePath
    files[`${segments.join("/")}.sourcemap.json`] = renderSourceMap(
      buildSourceMap({
        module: program.modules[0],
        leanText: merged,
        frontRefused: manifest.refused.filter(ofModule),
        typeSpans: manifest.typeSpans.filter(ofModule),
      }),
    )
    modules.push(modulePath)
  }
  modules.sort()
  files["External.lean"] = renderExternalsFile(collectExternalSignatures(covered))
  // One canonical structure per structural record shape (T-P2-09-F4): every
  // module's `Record_X` is an abbrev of a shape declared here.
  files["Shapes.lean"] = renderShapesFile(collectShapes(covered))
  // The DRT oracles (T-P4-02): not imported by the library root, so
  // `lake build TsLeanCorpus` is unaffected; `lake build tsl-oracle` builds them.
  Object.assign(files, oracleFiles(covered).files)
  const imports = ["import TsLeanCorpus.External", "import TsLeanCorpus.Shapes", ...modules
    .map((m) => {
      const p = m
        .replace(/\.ts$/, "")
        .split("/")
        .map(pascal)
        .join(".")
      return `import TsLeanCorpus.${p}`
    })]
  return { files: { "TsLeanCorpus.lean": `${imports.join("\n")}\n`, ...files }, modules }
}

async function main() {
  const check = process.argv.includes("--check")
  const { files } = buildCorpus()
  if (!check) {
    for (const [rel, content] of Object.entries(files)) {
      const p = rel === "TsLeanCorpus.lean" ? resolve("lean", rel) : join(CORPUS_DIR, rel)
      mkdirSync(p.slice(0, p.lastIndexOf("/")), { recursive: true })
      writeFileSync(p, content, "utf8")
    }
    console.log(`gen-corpus-lean: wrote ${Object.keys(files).length} files under ${CORPUS_DIR}`)
    return 0
  }
  const problems = []
  for (const [rel, content] of Object.entries(files)) {
    let committed
    const committedPath = rel === "TsLeanCorpus.lean" ? resolve("lean", rel) : resolve(CORPUS_DIR, rel)
    try {
      committed = readFileSync(committedPath, "utf8")
    } catch {
      problems.push(`missing corpus file: ${rel === "TsLeanCorpus.lean" ? "lean/TsLeanCorpus.lean" : `${CORPUS_DIR}/${rel}`}`)
      continue
    }
    if (committed !== content) {
      problems.push(`stale corpus file: ${CORPUS_DIR}/${rel} (regenerate)`)
    }
  }
  // Every committed file under the corpus directory, at any depth (the
  // oracles live one level below the module files, `Apps/<M>/Oracle.lean`).
  const walk = (rel) => readdirSync(resolve(CORPUS_DIR, rel), { withFileTypes: true }).flatMap((entry) => {
    const child = rel === "" ? entry.name : `${rel}/${entry.name}`
    return entry.isDirectory() ? walk(child) : [child]
  })
  const committedNames = walk("")
  if (existsRoot()) committedNames.push("TsLeanCorpus.lean")
  for (const rel of committedNames) {
    if (!Object.hasOwn(files, rel)) problems.push(`orphan corpus file: ${CORPUS_DIR}/${rel}`)
  }
  if (problems.length > 0) {
    console.error(`gen-corpus-lean --check: ${problems.length} problem(s):`)
    for (const p of problems) console.error(`  ${p}`)
    return 1
  }
  console.log(`gen-corpus-lean --check: ${Object.keys(files).length} corpus files byte-identical`)
  return 0
}

function existsRoot() {
  try {
    readFileSync(resolve("lean/TsLeanCorpus.lean"), "utf8")
    return true
  } catch {
    return false
  }
}

if (process.argv[1] !== undefined && import.meta.url.endsWith(process.argv[1].split("/").pop() ?? "")) {
  process.exit(await main())
}
