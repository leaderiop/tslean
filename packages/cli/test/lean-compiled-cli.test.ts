import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { expect, it } from "vitest"
import { lakeHash } from "../src/lean/built.ts"
import { COMPILED, lean, removeTemp, REPO, temp } from "./support/compiled-files.ts"
import { removeScratch, runCli, tsProject } from "./support/verify-run.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanJudge")

/* See `lean-compiled-files.test.ts`: the row that runs the whole command, and with it the translator. */

removeTemp()
removeScratch()

/* The whole command, on a copy of the repository. Before T-P6-615 it ended with 0 here, and `P.t: PROVEN`. */
it("ts-lean verify with a file of TsLean that another source gave: it does not prove that `Number.isFinite(2)` is false", { timeout: 900_000 }, () => {
  const NUM = "TsLean/Num"
  const root = temp()
  for (const name of ["lakefile.toml", "lean-toolchain", "lake-manifest.json", "lean", "proof", ".lake/build"]) cpSync(join(REPO, name), join(root, name), { recursive: true })
  const source = readFileSync(join(root, "lean", `${NUM}.lean`), "utf8")
  const at = source.indexOf("def isFinite")
  expect(at).toBeGreaterThan(0)
  const compiled = join(root, COMPILED, `${NUM}.olean`)
  const right = readFileSync(compiled)
  writeFileSync(join(root, "lean", `${NUM}.lean`), `${source.slice(0, at)}def isFinite (_ : JsNum) : Bool := false${source.slice(source.indexOf("\n\n", at))}`)
  expect(lean.build(root, ["TsLean.Num"]).exit).toBe(0)
  const wrong = readFileSync(compiled)
  // The source is the right one again, and so are the file and its trace. Then the wrong file alone.
  writeFileSync(join(root, "lean", `${NUM}.lean`), source)
  expect(lean.build(root, ["TsLean"]).exit).toBe(0)
  expect(lakeHash(readFileSync(compiled))).toBe(lakeHash(right))
  writeFileSync(compiled, wrong)
  expect(lean.build(root, ["TsLean"]).exit).toBe(0)
  expect(lakeHash(readFileSync(compiled))).toBe(lakeHash(wrong))

  const dir = tsProject({
    "index.ts": "export function known(n: number): boolean {\n  return Number.isFinite(n)\n}\n",
    "P.lean": "import TsLeanProject.Index\n\nopen TsLean TsLeanProject.Index in\ntheorem P.t : known (ε := Empty) (JsNum.int 2) = pure false := by rfl\n",
  })
  const verify = (): ReturnType<typeof runCli> => runCli(["verify", "--root", root, "--project", join(dir, "tsconfig.json"), "--proofs", "P", "--proof-dir", dir, "--report", join(dir, "out/report.json")])
  const run = verify()
  expect(run.code, run.stdout + run.stderr).toBe(1)
  expect(run.stdout).toContain("verify: verdict fail")
  // Nothing was asked of Lean: the library is known to be another one before that (T-P6-474).
  expect(run.stdout).toContain("verify: build: fail")
  expect(run.stdout).not.toContain("P.t: PROVEN")
  expect(run.stdout).toContain(`${NUM}.olean is not what Lean makes of its source, whatever the trace beside it says`)
  // What it says to do, and then the proof fails by itself.
  const folder = / Remove (.*), then start verify again/.exec(run.stdout)?.[1] ?? ""
  expect(folder.endsWith(".lake/build"), folder).toBe(true)
  rmSync(resolve(root, folder), { recursive: true })
  const again = verify()
  expect(again.code, again.stdout + again.stderr).toBe(1)
  expect(again.stdout).toContain("verify: build: fail")
  expect(again.stdout).not.toContain("is not what Lean makes of its source")
})
