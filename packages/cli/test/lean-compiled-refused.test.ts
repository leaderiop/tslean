import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { beforeAll, describe, expect, it } from "vitest"
import { lakeHash } from "../src/lean/built.ts"
import type { LeanToolchain } from "../src/lean/index.ts"
import { alteredModules } from "../src/lean/judge.ts"
import { runVerifyPipeline } from "../src/pipeline/verify.ts"
import { COMPILED, GEN, lean, MAP, removeTemp, said, sources, targetOf, temp, write } from "./support/compiled-files.ts"
import { removeScratch } from "./support/verify-run.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLeanJudge")

/* See `lean-compiled-files.test.ts`: what is refused, and that nothing else is. */

removeTemp()
removeScratch()

describe("verify with the real Lean", { timeout: 900_000 }, () => {
  /** With the module and the generated library built, and the proofs not. */
  let built = ""
  /** The same, from the source in which `f` is 8. */
  let other = ""
  beforeAll(() => {
    built = write(temp(), sources(7, 8))
    other = write(temp(), sources(8, 8))
    for (const dir of [built, other]) expect(lean.build(dir, [GEN, "Other"]).exit).toBe(0)
  }, 900_000)
  const copy = (claimed: number): string => {
    const dir = temp()
    cpSync(built, dir, { recursive: true })
    writeFileSync(join(dir, "Prf.lean"), sources(7, claimed)["Prf.lean"]!)
    return dir
  }
  const OURS = `${COMPILED}/Ours.olean`
  const NOT_MADE = `${OURS} is not the file that the build of Ours made`

  it("nothing altered: every step passes, and the theorem is about the source", async () => {
    const dir = copy(7)
    const evidence = await runVerifyPipeline(targetOf(dir), { toolchain: lean })
    expect(said(evidence)).toEqual([])
    expect(evidence.steps.map((s) => s.status)).toEqual(["pass", "pass", "pass", "pass", "pass"])
    expect(evidence.auditProgram).toBe("compiled")
    expect(alteredModules(dir, ["Ours", GEN, "Prf", "NoSuchModule"])).toEqual([])
  })

  it("a theorem about a name that the source map does not have: the step fails for it, so the run does not pass (T-P6-635)", async () => {
    const evidence = await runVerifyPipeline(targetOf(copy(7), undefined, [{ ...MAP, entries: [] }]), { toolchain: lean })
    expect(said(evidence)).toEqual([`UNPROVEN: nothing is established: it rests on ${GEN}.g, and no declaration of the program has that name in Lean`])
    expect(evidence.steps.map((s) => s.status)).toEqual(["pass", "pass", "pass", "pass", "fail"])
  })

  it.each<readonly [string, readonly string[]]>([["only a part beside the file", [".server"]], ["nothing", []]])("a trace that names %s: the file itself was compared with nothing, so it is refused", (_, parts) => {
    const dir = copy(7)
    writeFileSync(join(dir, `${OURS}.server`), "x")
    writeFileSync(join(dir, COMPILED, "Ours.trace"), JSON.stringify({ outputs: { o: parts.map((part) => `${lakeHash(readFileSync(join(dir, `${OURS}${part}`)))}.olean${part}`) } }))
    expect(alteredModules(dir, ["Ours"]).map((each) => each.file.endsWith(OURS))).toEqual([true])
  })

  it("the file that another source gave: Lake says all is well and Lean proves what is false by the source; verify refuses, and what it says to do helps", async () => {
    const dir = copy(8)
    cpSync(join(other, OURS), join(dir, OURS))
    const evidence = await runVerifyPipeline(targetOf(dir), { toolchain: lean })
    expect(evidence.steps.map((s) => s.status).slice(2, 4)).toEqual(["pass", "fail"])
    const told = said(evidence)
    expect(told).toEqual([expect.stringContaining(NOT_MADE)])
    const folders = [.../Remove (.*), then start verify again/.exec(told[0]!)![1]!.split(" and ")]
    expect(folders).toEqual([".lake/build"])
    // As it is, a new start says the same again.
    expect(said(await runVerifyPipeline(targetOf(dir), { toolchain: lean }))).toEqual([expect.stringContaining(NOT_MADE)])
    for (const folder of folders) rmSync(join(dir, folder), { recursive: true })
    const after = await runVerifyPipeline(targetOf(dir), { toolchain: lean })
    expect(after.steps[2]!.status).toBe("fail")
    expect(said(after).join("\n")).toContain("Not a definitional equality")
  })

  it.each<readonly [string, (dir: string) => void]>([
    ["one byte changed, in a comment", (dir) => {
      const bytes = readFileSync(join(dir, OURS))
      const at = new TextDecoder("latin1").decode(bytes).indexOf("word pear")
      expect(at).toBeGreaterThan(0)
      bytes[at] = 0x57
      writeFileSync(join(dir, OURS), bytes)
    }],
    ["a trace that says nothing", (dir) => writeFileSync(join(dir, COMPILED, "Ours.trace"), "{}")],
  ])("%s: the audit fails", async (_, alter) => {
    const dir = copy(7)
    // Lake builds nothing again only when the trace is whole, so it is altered after the build.
    const toolchain: LeanToolchain = { ...lean, inspect: (workspace, program, options) => (alter(dir), lean.inspect(workspace, program, options)) }
    const marked = said(await runVerifyPipeline(targetOf(dir), { toolchain }))
    expect(marked).toContainEqual(expect.stringContaining(NOT_MADE))
  })

  it.each<readonly [string, (dir: string) => void]>([
    ["cut short", (dir) => writeFileSync(join(dir, OURS), readFileSync(join(dir, OURS)).subarray(0, 1000))],
    ["empty", (dir) => writeFileSync(join(dir, OURS), "")],
    // (Not of one that imports it: then the module imports itself, and Lean 4.34 takes 11 GiB before it gives up.)
    ["the file of another module", (dir) => cpSync(join(dir, COMPILED, "Other.olean"), join(dir, OURS))],
  ])("%s: no step says that all is well", async (_, alter) => {
    const dir = copy(7)
    alter(dir)
    const evidence = await runVerifyPipeline(targetOf(dir), { toolchain: lean })
    expect(evidence.steps.some((s) => s.status === "fail")).toBe(true)
    expect(evidence.steps[4]!.status).not.toBe("pass")
    expect(alteredModules(dir, ["Ours"]).map((each) => each.module)).toEqual(["Ours"])
  })
})
