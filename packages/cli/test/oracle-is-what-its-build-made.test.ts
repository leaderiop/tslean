import { createHash } from "node:crypto"
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { runCommand } from "../../../tests/support/run-command.mjs"
import { alteredProgram, processToolchain, resolveLake } from "../src/lean/index.ts"
import type { LeanToolchain } from "../src/lean/index.ts"
import { corpusOracle } from "../src/pipeline/drt-corpus.ts"
import { ENV, REPO, removeScratch, runCli, tsProject } from "./support/verify-run.ts"

/* T-P6-636: the program that answers for Lean is the one that its build made, and so is what `check-lean-axioms` audits. Lake believes
 * whatever lies there, and with the answers of another program `drt` passes or fails falsely. */

const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})
removeScratch()
const temp = (): string => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "tsl-oracle-made-")))
  scratch.push(dir)
  return dir
}

const lean: LeanToolchain = processToolchain(resolveLake())
const BUILD = ".lake/build"
const PROGRAM = `${BUILD}/bin/tsl-oracle`
const OLEAN = `${BUILD}/lib/lean/Ours.olean`
const OBJECT = `${BUILD}/ir/Ours.c.o.export`
/** A repository whose `tsl-oracle` says `value`. */
function repository(value: number): string {
  const dir = temp()
  writeFileSync(join(dir, "lean-toolchain"), readFileSync(join(REPO, "lean-toolchain"), "utf8"))
  writeFileSync(join(dir, "lakefile.toml"), 'name = "small"\nenableArtifactCache = false\n\n[[lean_lib]]\nname = "Ours"\n\n[[lean_exe]]\nname = "tsl-oracle"\nroot = "Main"\n')
  writeFileSync(join(dir, "Ours.lean"), `def Ours.f (n : Nat) : Nat := n + ${value}\n`)
  writeFileSync(join(dir, "Main.lean"), "import Ours\ndef main : IO Unit := IO.println (toString (Ours.f 0))\n")
  const built = lean.build(dir, ["Ours", "tsl-oracle"])
  expect(built.exit, built.lines.join("\n")).toBe(0)
  return dir
}
const notMade = (file: string, module: string): string => `${file} is not the file that the build of ${module} made`
const sha256 = (path: string): string => createHash("sha256").update(readFileSync(path)).digest("hex")
const exists = (path: string): boolean => statSync(path, { throwIfNoEntry: false }) !== undefined

describe("a small repository", { timeout: 600_000 }, () => {
  let right = ""
  let other = ""
  beforeAll(() => {
    right = repository(7)
    other = repository(8)
  }, 600_000)
  const copy = (): string => {
    const dir = temp()
    cpSync(right, dir, { recursive: true })
    return dir
  }
  /** `file` is the one that the source with another value gave. Lake is asked again and says that all is well. */
  const altered = (file: string): string => {
    const dir = copy()
    cpSync(join(other, file), join(dir, file))
    expect(lean.build(dir, ["Ours", "tsl-oracle"]).exit).toBe(0)
    expect(sha256(join(dir, file))).toBe(sha256(join(other, file)))
    return dir
  }

  it("nothing altered: nothing is said, also in another folder than that of the build, and where there is no program", () => {
    expect(alteredProgram(right, "tsl-oracle")).toEqual([])
    const dir = copy()
    expect(alteredProgram(dir, "tsl-oracle")).toEqual([])
    expect(corpusOracle(dir)).toMatchObject({ command: join(dir, PROGRAM) })
    rmSync(join(dir, PROGRAM))
    expect(alteredProgram(dir, "tsl-oracle")).toEqual([])
  })

  it.each([
    ["the program", PROGRAM, "tsl-oracle"],
    ["an object file that it was linked from", OBJECT, "Ours"],
    ["the C of a module", `${BUILD}/ir/Ours.c`, "Ours"],
    ["the compiled file of a module", OLEAN, "Ours"],
  ])("%s is that of another source: it is named, with its folder", (_, file, module) => {
    const dir = altered(file)
    expect(alteredProgram(dir, "tsl-oracle")).toEqual([{ module, file: join(dir, file), folder: join(dir, BUILD) }])
  })

  it.each([
    ["is missing", null],
    ["names no hash", "{}"],
    ["cannot be read", "{"],
  ])("a program whose trace %s was compared with nothing, so it is named", (_, text) => {
    const dir = copy()
    if (text === null) rmSync(join(dir, `${PROGRAM}.trace`))
    else writeFileSync(join(dir, `${PROGRAM}.trace`), text)
    expect(alteredProgram(dir, "tsl-oracle").map((each) => each.module)).toEqual(["tsl-oracle"])
  })

  it.each<readonly [string, (inputs: unknown) => unknown]>([
    ["in another form than we read", () => [["objects", "0123456789abcdef"]]],
    ["under names that no package has", (inputs) => JSON.parse(JSON.stringify(inputs).replaceAll(/([\\/]ir[\\/])/g, "$1Gone")) as unknown],
  ])("a program with the right hash, whose trace has what it was linked from %s: nothing behind it was compared, so it is named", (_, form) => {
    const dir = copy()
    const at = join(dir, `${PROGRAM}.trace`)
    const trace = JSON.parse(readFileSync(at, "utf8")) as { readonly inputs: unknown }
    writeFileSync(at, JSON.stringify({ ...trace, inputs: form(trace.inputs) }))
    expect(alteredProgram(dir, "tsl-oracle").map((each) => each.module)).toEqual(["tsl-oracle"])
  })

  it("a program linked from a wrong object, which still lies there: the program fits its own trace, and the object is named", () => {
    const dir = copy()
    cpSync(join(other, OBJECT), join(dir, OBJECT))
    for (const ending of ["", ".trace", ".hash"]) rmSync(join(dir, `${PROGRAM}${ending}`), { force: true })
    expect(lean.build(dir, ["tsl-oracle"]).exit).toBe(0)
    // `f` is `n + 7` in the source, and the program says 8.
    expect(runCommand(join(dir, PROGRAM), [], { limitMs: 60_000 }).stdout.trim()).toBe("8")
    expect(alteredProgram(dir, "tsl-oracle").map((each) => each.file)).toEqual([join(dir, OBJECT)])
  })

  it.each([
    ["drt, which builds", []],
    ["drt --no-build", ["--no-build"]],
  ])("%s: exit 2, the folder is named, and nothing is compared", (_, more) => {
    const dir = altered(PROGRAM)
    const out = join(dir, "out")
    const { code, stdout, stderr } = runCli(["drt", "--root", dir, "--tsir", join(REPO, "fixtures/golden/tsir"), "--only", "v:apps/matcher-union.ts", "--out", out, ...more])
    expect(code, stdout + stderr).toBe(2)
    expect(stderr).toContain(`drt: ${notMade(join(dir, PROGRAM), "tsl-oracle")}`)
    expect(stderr).toContain(`Remove ${join(dir, BUILD)} and run again`)
    expect(exists(out)).toBe(false)
  })

  it("check-lean-axioms passes on what was built, and not on the compiled file of another source", () => {
    const audit = (dir: string): ReturnType<typeof runCommand> => runCommand(ENV.NODE_BINARY ?? "node", ["--experimental-strip-types", join(REPO, "scripts/check-lean-axioms.mjs"), "Ours"], { cwd: dir, env: ENV, limitMs: 500_000 })
    const clean = audit(right)
    expect(clean.code, clean.stdout + clean.stderr).toBe(0)
    expect(clean.stdout).toContain("; clean")
    const dir = altered(OLEAN)
    const found = audit(dir)
    expect(found.code, found.stdout + found.stderr).toBe(1)
    expect(found.stderr).toContain(`check-lean-axioms: ${notMade(join(dir, OLEAN), "Ours")}`)
    expect(found.stderr).toContain(`Remove ${join(dir, BUILD)} and run again`)
    expect(found.stdout).not.toContain("clean")
  })

  it("analyze of the corpus: no result, exit 5, the folder is named, and no report is written", () => {
    const dir = altered(PROGRAM)
    const out = join(dir, "analyze.json")
    const { code, stdout, stderr } = runCli(["analyze", "--root", dir, "--out", out])
    expect(code, stdout + stderr).toBe(5)
    expect(stderr).toContain(`error: no result: oracle unavailable: ${notMade(join(dir, PROGRAM), "tsl-oracle")}`)
    expect(stderr).toContain(`Remove ${join(dir, BUILD)} and run again`)
    expect(stdout).toBe("")
    expect(exists(out)).toBe(false)
  })
})

/* The oracle of a project is linked in a new folder, from the object files of the repository. */
it("analyze --project on a repository with a changed object file: exit 5, and the folder of the repository is named", { timeout: 900_000 }, () => {
  const root = temp()
  for (const name of ["lakefile.toml", "lean-toolchain", "lake-manifest.json", "lean", "proof", BUILD]) {
    mkdirSync(join(root, name, ".."), { recursive: true })
    cpSync(join(REPO, name), join(root, name), { recursive: true })
  }
  const object = join(root, BUILD, "ir/TsLean/Num.c.o.export")
  const bytes = readFileSync(object)
  // A letter of a text in it: it can still be linked.
  const at = new TextDecoder("latin1").decode(bytes).indexOf("JsNum")
  expect(at).toBeGreaterThan(0)
  bytes[at + 2] = 0x6e
  writeFileSync(object, bytes)
  const project = tsProject({ "index.ts": "//@ ensures __result > 0\nexport function same(n: number): number {\n  return n\n}\n" })
  const run = runCli(["analyze", "--root", root, "--project", join(project, "tsconfig.json"), "--out", join(root, "a.json")])
  expect(run.code, run.stdout + run.stderr).toBe(5)
  expect(run.stderr).toContain(notMade(object, "TsLean.Num"))
  expect(run.stderr).toContain(`Remove ${join(root, BUILD)} and run again`)
  expect(exists(join(root, "a.json"))).toBe(false)
})
