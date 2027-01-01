import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { beforeEach, describe, expect, it } from "vitest"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"
import { ownBuilt, processToolchain, resolveLake } from "../src/lean/index.ts"
import type { LeanToolchain } from "../src/lean/index.ts"
import { alteredIn } from "../src/lean/built.ts"
import { ownLibrary } from "../src/lean/own-library.ts"
import { OWN_BUILT } from "../src/lean/repository-built.ts"
import { REPO, verifyInProcess } from "./support/verify-run.ts"
import { folder, project, shell } from "./support/walled-library.ts"

await sharedLean("TsLean", "TsLeanJudge")

/* T-P6-474: the judge opens the compiled files of TsLean, so each is held against a committed hash and not against the trace beside it alone. What `verify` does then: `pipeline.test.ts`. */

const lean = processToolchain(resolveLake())

const below = (dir: string): readonly string[] =>
  readdirSync(join(REPO, "lean", dir), { withFileTypes: true }).flatMap((each) => (each.isDirectory() ? below(`${dir}/${each.name}`) : [`${dir}/${each.name}`]))

describe("the committed hashes: node scripts/gen-judge.mjs writes them", () => {
  it("name every module of the library, and are those of its sources and of what Lean makes of them", () => {
    const sources = ["TsLean.lean", ...below("TsLean")].filter((file) => file.endsWith(".lean") && !/^TsLean\/(?:Tests|Examples)\b/.test(file))
    const modules = sources.map((file) => file.slice(0, -".lean".length).replaceAll("/", "."))
    expect(OWN_BUILT).toEqual(ownBuilt(REPO, modules))
  })

  it("so nothing is built again here", async () => {
    expect(await ownLibrary({ build: () => expect.fail("a build") }, REPO)).toEqual({ is: "committed" })
  })
})

describe("a small library", { timeout: 300_000 }, () => {
  const MODULES = ["Small", "Small.Part"]
  const write = (dir: string, value: number): void => {
    for (const name of ["lean-toolchain", "lake-manifest.json"]) writeFileSync(join(dir, name), readFileSync(join(REPO, name), "utf8"))
    writeFileSync(join(dir, "lakefile.toml"), 'name = "small"\nenableArtifactCache = false\n\n[[lean_lib]]\nname = "Small"\nsrcDir = "lean"\n')
    mkdirSync(join(dir, "lean/Small"), { recursive: true })
    writeFileSync(join(dir, "lean/Small/Part.lean"), `def Small.part : Nat := ${value}\n`)
    writeFileSync(join(dir, "lean/Small.lean"), "import Small.Part\ndef Small.whole : Nat := Small.part + 1\n")
  }
  const made = (value: number): string => {
    const dir = folder()
    write(dir, value)
    expect(lean.build(dir, ["Small"]).exit).toBe(0)
    return dir
  }
  const one = made(1)
  const two = made(2)
  const built = ownBuilt(one, MODULES)
  const part = ".lake/build/lib/lean/Small/Part.olean"
  let repo = ""
  let builds = 0
  const counted: Pick<LeanToolchain, "build"> = { build: (dir, targets) => {
    builds += 1
    expect(dir).not.toBe(repo)
    return lean.build(dir, targets)
  } }
  beforeEach(() => {
    repo = folder()
    cpSync(one, repo, { recursive: true })
    builds = 0
  })

  it("with the files of the hashes is taken without a build, and so is one of which a file is not there", async () => {
    expect(await ownLibrary(counted, repo, { built })).toEqual({ is: "committed" })
    rmSync(join(repo, part))
    expect([await ownLibrary(counted, repo, { built }), builds]).toEqual([{ is: "committed" }, 0])
  })

  it("with the compiled files of another source, whose traces fit, is refused; the traces alone say nothing", async () => {
    cpSync(join(two, dirname(part)), join(repo, dirname(part)), { recursive: true })
    expect(alteredIn([repo], MODULES)).toEqual([])
    expect(await ownLibrary(counted, repo, { built })).toEqual({ problem: expect.stringContaining(`${join(repo, part)} is not what Lean makes of its source, whatever the trace beside it says`) })
    expect(builds).toBe(1)
  })

  it("where Lean makes other bytes than the hash says, is built a second time and compared with that", async () => {
    const elsewhere = { ...built, modules: { ...built.modules, "Small.Part": { ...built.modules["Small.Part"]!, olean: "0".repeat(64) } } }
    expect([await ownLibrary(counted, repo, { built: elsewhere }), builds]).toEqual([{ is: "built again" }, 1])
    writeFileSync(join(repo, part), "x")
    expect(await ownLibrary(counted, repo, { built: elsewhere })).toEqual({ problem: expect.stringContaining("is not what Lean makes of its source") })
  })

  it("with another source, or for another Lean, has no hash: that is said", async () => {
    write(repo, 2)
    expect(await ownLibrary(counted, repo, { built })).toEqual({ is: "changed" })
    write(repo, 1)
    expect(await ownLibrary(counted, repo, { built })).toEqual({ is: "committed" })
    expect(await ownLibrary(counted, repo, { built: { ...built, lean: "leanprover/lean4:4.0.0" } })).toEqual({ is: "changed" })
  })

  it("that cannot be built to compare it is refused", async () => {
    writeFileSync(join(repo, part), "x")
    expect(await ownLibrary({ build: () => ({ exit: 1, diagnostics: [], lines: ["no space"] }) }, repo, { built })).toEqual({ problem: expect.stringMatching(/could not be built from its sources to compare it: no space$/) })
  })
})

describe("verify", { timeout: 900_000 }, () => {
  it("opens no module of ours without a hash: a library that imports one fails with its name, before any code of it runs", async () => {
    const { dir, args } = project("")
    const source = readFileSync(join(dir, "P.lean"), "utf8")
    for (const module of ["TsLean.Examples.EmittedLoops", "TsLeanCorpus"]) {
      writeFileSync(join(dir, "P.lean"), `import ${module}\n${source}`)
      const builds: string[] = []
      const run = await verifyInProcess(args, { ...lean, buildAsync: (at, targets, options) => {
        builds.push(...targets)
        return lean.buildAsync!(at, targets, options)
      } })
      expect([run.code, builds]).toEqual([1, ["TsLeanProject"]])
      expect(run.stdout).toContain(`the proof library imports ${module} of ts-lean itself, and ts-lean has no committed hash of that module`)
    }
  })

  it("asks before the code of a proof library runs: where the answer is no, none of it does", async () => {
    const at: string[] = []
    const answer = async (is: "committed" | null) => {
      const { args } = project(shell("exit 0"))
      at.length = 0
      const run = await verifyInProcess(args, { ...lean, ownLibrary: async () => {
        at.push("TsLean")
        return is === null ? { problem: "it is another one" } : { is }
      }, buildAsync: (dir, targets, options) => {
        if (targets.includes("P")) at.push("P")
        return lean.buildAsync!(dir, targets, options)
      } })
      return { code: run.code, at: [...at] }
    }
    expect(await answer("committed")).toEqual({ code: 0, at: ["TsLean", "P"] })
    expect(await answer(null)).toEqual({ code: 1, at: ["TsLean"] })
  })

  it("says at the verdict that the sources of TsLean were changed, and the report has it", async () => {
    const { dir, args } = project("")
    const of = async (is: "committed" | "changed" | "built again") => {
      const { code, stdout } = await verifyInProcess([...args.slice(0, args.indexOf("--proofs")), ...args.slice(args.indexOf("--report"))], { ...lean, ownLibrary: async () => ({ is }) })
      const lines = stdout.split("\n")
      const said = lines.findIndex((line) => line.startsWith("verify: THE SOURCES OF TsLean, OR ITS LEAN, ARE NOT THE RELEASED ONES"))
      return [code, said === -1 ? "not said" : lines[said - 1]!.startsWith("verify: verdict pass"), (JSON.parse(readFileSync(join(dir, "out/report.json"), "utf8")) as { project: { ownLibrary?: string } }).project.ownLibrary]
    }
    expect([await of("committed"), await of("built again"), await of("changed")]).toEqual([[0, "not said", undefined], [0, "not said", "built again"], [0, true, "changed"]])
  })
})
