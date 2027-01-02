import { cpSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { beforeAll, describe, expect, it } from "vitest"
import { lakeHash } from "../src/lean/built.ts"
import type { LeanToolchain } from "../src/lean/index.ts"
import { runVerifyPipeline } from "../src/pipeline/verify.ts"
import { COMPILED, GEN, lean, removeTemp, REPO, said, sources, targetOf, temp, write } from "./support/compiled-files.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanJudge")

/* T-P6-615: a compiled file is what its build made. Lake believes whatever lies there, and a theorem about `f` is about the `f` of that file. */
removeTemp()

it("the hash is the one that Lake writes, whatever the length", () => {
  const files = ["TsLean/Array", "TsLean/Num", "TsLean/Result", "TsLean"].map((name) => join(REPO, COMPILED, name))
  expect(files.map((file) => lakeHash(readFileSync(`${file}.olean`)))).toEqual(files.map((file) => readFileSync(`${file}.olean.hash`, "utf8").trim()))
  // The parts that are no whole eight bytes: a source, whose hash Lake writes in the trace too.
  const traces = files.map((file) => JSON.stringify(JSON.parse(readFileSync(`${file}.trace`, "utf8"))))
  const texts = ["TsLean/Array", "TsLean/Num", "TsLean/Result", "TsLean"].map((name) => readFileSync(join(REPO, "lean", `${name}.lean`)))
  expect(new Set(texts.map((text) => text.length % 8)).size).toBeGreaterThan(1)
  expect(texts.map((text, i) => traces[i]!.includes(lakeHash(text)))).toEqual([true, true, true, true])
})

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

  const CHANGED = "was changed after the generated library was built"
  /** The proofs in a package of their own, which requires the one of the generated library. */
  const proofsBeside = (dir: string): string => write(temp(), { "Away.lean": `import ${GEN}\ntheorem Away.t : ${GEN}.g = 7 := rfl\n` }, `\n[[require]]\nname = "p4"\npath = ${JSON.stringify(dir)}\n`)
  it("another file while verify reads, and the proofs were behind a wall: another program did it, so there is no verdict; the next run finds the file that stayed", async () => {
    const dir = copy(7)
    const proofs = proofsBeside(dir)
    const target = targetOf(dir, proofs)
    const toolchain: LeanToolchain = { ...lean, inspect: (workspace, program, options) => (cpSync(join(other, OURS), join(dir, OURS)), lean.inspect(workspace, program, options)) }
    await expect(runVerifyPipeline(target, { toolchain, userStore: () => null })).rejects.toThrow(`${join(dir, ".lake/build")} changes while it is read (${join(dir, OURS)})`)
    // A theorem that is true of that file alone.
    writeFileSync(join(proofs, "Away.lean"), `import ${GEN}\ntheorem Away.t : ${GEN}.g = 8 := rfl\n`)
    const again = await runVerifyPipeline(target, { toolchain: lean, userStore: () => null })
    expect(said(again)).toEqual([expect.stringContaining(NOT_MADE)])
    expect(again.auditProgram).toBe("compiled")
  })

  it("another file while verify reads, and the proofs had no wall: their code can have done it, with a trace that fits, so it is a failure", async () => {
    const dir = copy(7)
    const { openWall: _none, ...bare } = lean
    const toolchain: LeanToolchain = { ...bare, inspect: (workspace, program, options) => (cpSync(join(other, OURS), join(dir, OURS)), lean.inspect(workspace, program, options)) }
    const evidence = await runVerifyPipeline(targetOf(dir, proofsBeside(dir)), { toolchain, userStore: () => null, trustProofBuild: true })
    expect(evidence.proofBuild?.wall, said(evidence).join("\n")).toBe(false)
    expect(said(evidence).filter((message) => message.includes(`${OURS} ${CHANGED}`))).toHaveLength(1)
    expect(said(evidence)).toContainEqual(expect.stringContaining(NOT_MADE))
    // Such a run believes no compiled file, ours neither.
    expect(evidence.auditProgram).toBe("text")
  })
})
