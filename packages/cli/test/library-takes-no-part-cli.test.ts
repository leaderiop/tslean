import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { FALSE_THEOREM, forging, KERNEL_OK } from "./support/forging-library.ts"
import { runCli } from "./support/verify-run.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanJudge")

/* The row of library-takes-no-part.test.ts (T-P6-465) that starts from TypeScript. It is the only one that loads the front end, so it has a
 * file of its own: a change of the front end asks for this row and not for the twenty others (T-P6-519). */

const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

describe("a library takes no part in what is reported of it, in a real verify", { timeout: 900000 }, () => {
  it("from the command line, in a project: the report has the theorem that is proved, and names what it does not cover", () => {
    const dir = mkdtempSync(join(tmpdir(), "tsl-no-part-"))
    scratch.push(dir)
    const files = {
      "tsconfig.json": JSON.stringify({ compilerOptions: { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true }, include: ["./*.ts"] }),
      "index.ts": "export function double(n: number): number {\n  return n * 2\n}\n",
      "P.lean": `import Lean.Elab.Command\nimport TsLeanProject.Index\n\nopen TsLean TsLeanProject.Index in\ntheorem P.t : double (ε := Empty) (JsNum.int 2) = pure (JsNum.int 4) := by rfl\n${forging("TSL_THEOREM", FALSE_THEOREM)}${forging("TSL_KERNEL", KERNEL_OK)}`,
    }
    for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text)
    const out = join(dir, "out", "report.json")
    const run = runCli(["verify", "--project", join(dir, "tsconfig.json"), "--proofs", "P", "--proof-dir", dir, "--report", out])
    expect(run.code, run.stdout + run.stderr).toBe(0)
    const report = JSON.parse(readFileSync(out, "utf8")) as { theorems: { name: string; status: string; about: string[] }[]; assumptions: { id: string }[] }
    expect(report.theorems.map((t) => [t.name, t.status, t.about])).toEqual([["P.t", "PROVEN", ["v:index.ts#double"]]])
    expect(report.assumptions.map((a) => a.id)).toContain("b:proof-library-build")
  })
})
