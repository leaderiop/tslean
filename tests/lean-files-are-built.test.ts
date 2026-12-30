import { globSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { LIBRARIES, PROOF_ROOT } from "../scripts/check-steps/89-generality-proofs.mjs"

/** T-P6-557: `lake build <library>` builds what the root of the library imports. A file that nothing imports is never built, its theorems and `#guard`s
 * are never checked, and the step stays green. */
const REPO = path.resolve(import.meta.dirname, "..")
const read = (file: string): string => readFileSync(path.join(REPO, file), "utf8")

/** The roots that a check-step builds (50, 51, 52, 75, 76, 80-lake-oracle), and those that step 89 gives to `ts-lean verify`. The legacy proofs in proof/Proof
 * belong to no library: scripts/run-check.mjs elaborates each with its fixture, and is red for a fixture without a proof.
 * lean/EffectLean, which those proofs import, and the files of a report in .plan/ are not looked at either. */
const ROOTS = ["lean/TsLean.lean", "lean/TsLean/Tests.lean", "lean/TsLean/Examples.lean", "lean/TsLeanCorpus.lean", "lean/TsLeanCorpus/Oracle.lean", "proof/TsLeanProofs.lean",
  ...Object.entries(LIBRARIES).map(([name, { lib }]) => `${PROOF_ROOT}/${name}/${lib}.lean`)]
const FILES = globSync(["lean/TsLean.lean", "lean/TsLean/**/*.lean", "lean/TsLeanCorpus.lean", "lean/TsLeanCorpus/**/*.lean", "proof/TsLeanProofs.lean", "proof/TsLeanProofs/**/*.lean"], { cwd: REPO }).sort()

/** The files of `files` that no root reaches through its imports. */
export function unbuilt(roots: readonly string[], files: readonly string[], text: (file: string) => string): string[] {
  const known = new Set(files)
  const seen = new Set<string>()
  const next = [...roots]
  for (let file = next.pop(); file !== undefined; file = next.pop()) {
    if (seen.has(file)) continue
    seen.add(file)
    for (const [, module] of text(file).matchAll(/^(?:public )?(?:meta )?import (?:all )?([\w.]+)/gm)) {
      const name = `${module!.replaceAll(".", "/")}.lean`
      next.push(...["lean/", "proof/", `${path.dirname(file)}/`].map((folder) => `${folder}${name}`).filter((one) => known.has(one)))
    }
  }
  return files.filter((file) => !seen.has(file))
}

describe("every Lean file of the libraries", () => {
  it("is reached from a root that a check-step builds", () => {
    expect(FILES.length).toBeGreaterThan(200)
    expect(unbuilt(ROOTS, FILES, read)).toEqual([])
  })

  it("and one that nothing imports is named, also when only such a file imports it", () => {
    const texts: Record<string, string> = { "lean/A.lean": "import A.One\n", "lean/A/One.lean": "", "lean/A/Lost.lean": "import A.Behind\n", "lean/A/Behind.lean": "" }
    expect(unbuilt(["lean/A.lean"], Object.keys(texts), (file) => texts[file]!)).toEqual(["lean/A/Lost.lean", "lean/A/Behind.lean"])
  })
})
