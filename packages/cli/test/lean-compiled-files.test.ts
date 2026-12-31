import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import type { ModuleSourceMap } from "@ts-lean/translate"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import type { LeanToolchain } from "../src/lean/index.ts"
import { alteredModules } from "../src/lean/judge.ts"
import { lakeHash } from "../src/lean/built.ts"
import { step } from "../src/pipeline/steps.ts"
import { corpusTarget } from "../src/pipeline/target.ts"
import type { VerifyTarget } from "../src/pipeline/target.ts"
import { EMPTY_MANIFEST, runVerifyPipeline } from "../src/pipeline/verify.ts"
import { removeScratch, runCli, tsProject } from "./support/verify-run.ts"

/* T-P6-615: a compiled file is what its build made. Lake believes whatever lies there, and a theorem about `f` is about the `f` of that file. */

const REPO = resolve(import.meta.dirname, "../../..")
const COMPILED = ".lake/build/lib/lean"
const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})
removeScratch()
const temp = (): string => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "tsl-compiled-")))
  scratch.push(dir)
  return dir
}

const lean: LeanToolchain = processToolchain(resolveLake())
const GEN = "TsLeanCorpus"
/** `f` is `value` in the module that the generated library imports. */
const sources = (value: number, claimed: number): Readonly<Record<string, string>> => ({
  "Other.lean": "def Other.f : Nat := 7\n",
  "Ours.lean": `/-- The word pear. -/\ndef Ours.f : Nat := ${value}\n`,
  [`${GEN}.lean`]: `import Ours\ndef ${GEN}.g : Nat := Ours.f\n`,
  "Prf.lean": `import ${GEN}\ntheorem Prf.t : ${GEN}.g = ${claimed} := rfl\n`,
})
function write(dir: string, files: Readonly<Record<string, string>>, more = ""): string {
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, "lean-toolchain"), readFileSync(join(REPO, "lean-toolchain"), "utf8"))
  writeFileSync(join(dir, "lakefile.toml"), `name = "p${Object.keys(files).length}"\nenableArtifactCache = false\n${more}\n${Object.keys(files).map((name) => `[[lean_lib]]\nname = "${name.replace(".lean", "")}"\n`).join("\n")}`)
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text)
  return dir
}
/** The source map of the generated library: the theorem is about `g`. */
const MAP: ModuleSourceMap = {
  version: "tsl-map/1",
  module: "g.ts",
  entries: [{ tsirId: "v:g.ts#g", lean: `${GEN}.g`, kind: "constant", leanLine: 2, ts: null, spanSource: null }],
  refused: [],
}
/** The Lean steps on the package at `dir`, or on that and the package of the proofs at `lakeRoot`. */
function targetOf(dir: string, lakeRoot = dir, maps: readonly ModuleSourceMap[] = [MAP]): VerifyTarget {
  const base = corpusTarget(dir, { lakeRoot, proofs: lakeRoot === dir ? "Prf" : "Away", copies: lakeRoot === dir ? null : temp() })
  return {
    ...base,
    translateNeedsExtract: false,
    extract: async () => step("extract", "pass", "fixed", [], { tsirDir: "/unused" }),
    translate: () => step("translate", "pass", "fixed", [], { manifest: EMPTY_MANIFEST, modules: [], maps, leanModules: new Map([[MAP.module, GEN]]), leanImports: new Map(), operations: new Map(), declarationsAt: null }),
  }
}
const said = (evidence: Awaited<ReturnType<typeof runVerifyPipeline>>): readonly string[] => evidence.steps.flatMap((s) => s.failures.map((f) => f.message))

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

  it("nothing altered: every step passes, and the theorem is about the source", async () => {
    const dir = copy(7)
    const evidence = await runVerifyPipeline(targetOf(dir), { toolchain: lean })
    expect(said(evidence)).toEqual([])
    expect(evidence.steps.map((s) => s.status)).toEqual(["pass", "pass", "pass", "pass", "pass"])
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
  })

  it("another file while verify reads, and the proofs had no wall: their code can have done it, with a trace that fits, so it is a failure", async () => {
    const dir = copy(7)
    const { openWall: _none, ...bare } = lean
    const toolchain: LeanToolchain = { ...bare, inspect: (workspace, program, options) => (cpSync(join(other, OURS), join(dir, OURS)), lean.inspect(workspace, program, options)) }
    const evidence = await runVerifyPipeline(targetOf(dir, proofsBeside(dir)), { toolchain, userStore: () => null, trustProofBuild: true })
    expect(evidence.proofBuild?.wall, said(evidence).join("\n")).toBe(false)
    expect(said(evidence).filter((message) => message.includes(`${OURS} ${CHANGED}`))).toHaveLength(1)
    expect(said(evidence)).toContainEqual(expect.stringContaining(NOT_MADE))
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
  expect(run.stdout).toContain("P.t: UNPROVEN (nothing is established: the step audit failed) · rests on")
  expect(run.stdout).not.toContain("P.t: PROVEN")
  expect(run.stdout).toContain(`${NUM}.olean is not the file that the build of TsLean.Num made`)
  // What it says to do, and then the proof fails by itself.
  const folder = / Remove (.*), then start verify again/.exec(run.stdout)?.[1] ?? ""
  expect(folder.endsWith(".lake/build"), folder).toBe(true)
  rmSync(resolve(root, folder), { recursive: true })
  const again = verify()
  expect(again.code, again.stdout + again.stderr).toBe(1)
  expect(again.stdout).toContain("verify: build: fail")
  expect(again.stdout).not.toContain("is not the file that the build of")
})
