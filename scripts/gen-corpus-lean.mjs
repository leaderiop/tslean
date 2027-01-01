// Corpus Lean generation (T-P2-09, TSL-S5/S6, ADR-EL-013).
//
// Default mode: load the committed TSIR goldens (T-P0-14), translate each
// covered app module through `translate()`, and write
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

import "./lib/memory-limit.mjs"
import "./lib/handed-over.mjs"
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs"
import { join, resolve } from "node:path"
import { readTsirGoldens } from "../packages/cli/src/corpus.ts"
import { leanCorpusTranslation } from "../packages/cli/src/pipeline/translation.ts"
import { withoutDefects } from "../packages/translate/src/index.ts"
import { CORPUS } from "../packages/cli/src/pipeline/layout.ts"

const CORPUS_ROOT = CORPUS.leanRoot
const CORPUS_DIR = `${CORPUS.leanDir}/${CORPUS_ROOT}`
const GOLDEN_DIR = CORPUS.goldens
const ROOT_FILE = `${CORPUS_ROOT}.lean`

/** Translate the golden modules (one Lean file per app module — lake maps a
 * module name to exactly one file). The goldens are read through the strict
 * decoder at the manifest's version; the translation itself is
 * `leanCorpusTranslation` (`packages/cli/src/corpus.ts`), shared with
 * `ts-lean translate` / `ts-lean verify` (T-P2-10). Keys are relative to
 * `lean/TsLeanCorpus`, except the root `TsLeanCorpus.lean`. */
export function buildCorpus({ reverse = false } = {}) {
  let golden
  try {
    golden = readTsirGoldens(resolve(GOLDEN_DIR))
  } catch (e) {
    throw new Error(`gen-corpus-lean: ${e instanceof Error ? e.message : String(e)}`)
  }
  const { files: generated, translation } = leanCorpusTranslation(golden.manifest, golden.modules, { reverse, root: CORPUS_ROOT })
  // The corpus is committed: an error of the translator itself is no part of it (T-P6-464).
  withoutDefects(translation)
  const files = {}
  for (const [rel, content] of Object.entries(generated)) {
    files[rel === ROOT_FILE ? rel : rel.slice(`${CORPUS_ROOT}/`.length)] = content
  }
  const modules = golden.modules.map((m) => m.path).filter((p) => p.startsWith(CORPUS.scopePrefix)).sort()
  return { files, modules }
}

async function main() {
  const check = process.argv.includes("--check")
  const { files } = buildCorpus()
  if (!check) {
    for (const [rel, content] of Object.entries(files)) {
      const p = rel === ROOT_FILE ? resolve(CORPUS.leanDir, rel) : join(CORPUS_DIR, rel)
      mkdirSync(p.slice(0, p.lastIndexOf("/")), { recursive: true })
      writeFileSync(p, content, "utf8")
    }
    console.log(`gen-corpus-lean: wrote ${Object.keys(files).length} files under ${CORPUS_DIR}`)
    return 0
  }
  const problems = []
  for (const [rel, content] of Object.entries(files)) {
    let committed
    const committedPath = rel === ROOT_FILE ? resolve(CORPUS.leanDir, rel) : resolve(CORPUS_DIR, rel)
    try {
      committed = readFileSync(committedPath, "utf8")
    } catch {
      problems.push(`missing corpus file: ${rel === ROOT_FILE ? `${CORPUS.leanDir}/${ROOT_FILE}` : `${CORPUS_DIR}/${rel}`}`)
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
  if (existsRoot()) committedNames.push(ROOT_FILE)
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
    readFileSync(resolve(`${CORPUS.leanDir}/${ROOT_FILE}`), "utf8")
    return true
  } catch {
    return false
  }
}

if (process.argv[1] !== undefined && import.meta.url.endsWith(process.argv[1].split("/").pop() ?? "")) {
  process.exit(await main())
}
