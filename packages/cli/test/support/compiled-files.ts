import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import type { ModuleSourceMap } from "@ts-lean/translate"
import { afterAll } from "vitest"
import { processToolchain, resolveLake } from "../../src/lean/index.ts"
import type { LeanToolchain } from "../../src/lean/index.ts"
import { corpusPlace } from "../../src/pipeline/corpus-place.ts"
import { step } from "../../src/pipeline/steps.ts"
import type { VerifyTarget } from "../../src/pipeline/target.ts"
import { EMPTY_MANIFEST, runVerifyPipeline } from "../../src/pipeline/verify.ts"

/* What `lean-compiled-files.test.ts`, `lean-compiled-cli.test.ts` and `lean-compiled-refused.test.ts` share (one file until T-P6-735). Nothing here
 * loads the front end or the translator: a row that runs the whole command stands in `lean-compiled-cli.test.ts` (T-P6-834). */

export const REPO = resolve(import.meta.dirname, "../../../..")
export const COMPILED = ".lake/build/lib/lean"
const scratch: string[] = []
/** Removes what {@link temp} made, when the rows of the file have run. */
export const removeTemp = (): void =>
  afterAll(() => {
    for (const d of scratch) rmSync(d, { recursive: true, force: true })
  })
export const temp = (): string => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "tsl-compiled-")))
  scratch.push(dir)
  return dir
}

export const lean: LeanToolchain = processToolchain(resolveLake())
export const GEN = "TsLeanCorpus"
/** `f` is `value` in the module that the generated library imports. */
export const sources = (value: number, claimed: number): Readonly<Record<string, string>> => ({
  "Other.lean": "def Other.f : Nat := 7\n",
  "Ours.lean": `/-- The word pear. -/\ndef Ours.f : Nat := ${value}\n`,
  [`${GEN}.lean`]: `import Ours\ndef ${GEN}.g : Nat := Ours.f\n`,
  "Prf.lean": `import ${GEN}\ntheorem Prf.t : ${GEN}.g = ${claimed} := rfl\n`,
})
export function write(dir: string, files: Readonly<Record<string, string>>, more = ""): string {
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, "lean-toolchain"), readFileSync(join(REPO, "lean-toolchain"), "utf8"))
  writeFileSync(join(dir, "lakefile.toml"), `name = "p${Object.keys(files).length}"\nenableArtifactCache = false\n${more}\n${Object.keys(files).map((name) => `[[lean_lib]]\nname = "${name.replace(".lean", "")}"\n`).join("\n")}`)
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text)
  return dir
}
/** The source map of the generated library: the theorem is about `g`. */
export const MAP: ModuleSourceMap = {
  version: "tsl-map/1",
  module: "g.ts",
  entries: [{ tsirId: "v:g.ts#g", lean: `${GEN}.g`, kind: "constant", leanLine: 2, ts: null, spanSource: null }],
  refused: [],
}
/** The Lean steps on the package at `dir`, or on that and the package of the proofs at `lakeRoot`. */
export function targetOf(dir: string, lakeRoot = dir, maps: readonly ModuleSourceMap[] = [MAP]): VerifyTarget {
  const base = corpusPlace(dir, { lakeRoot, proofs: lakeRoot === dir ? "Prf" : "Away", copies: lakeRoot === dir ? null : temp() })
  return {
    ...base,
    // Where our own program is compiled: without it Lean reads the text at each start (T-P6-783).
    repository: REPO,
    translateNeedsExtract: false,
    extract: async () => step("extract", "pass", "fixed", [], { tsirDir: "/unused" }),
    translate: () => step("translate", "pass", "fixed", [], { manifest: EMPTY_MANIFEST, modules: [], maps, leanModules: new Map([[MAP.module, GEN]]), leanImports: new Map(), operations: new Map(), declarationsAt: null }),
  }
}
export const said = (evidence: Awaited<ReturnType<typeof runVerifyPipeline>>): readonly string[] => evidence.steps.flatMap((s) => s.failures.map((f) => f.message))
