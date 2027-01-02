import { spawn } from "node:child_process"
import { chmodSync, constants, cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { userInfo } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { processToolchain, resolveLake, settleKeptLibrary, giveUpKeptLibrary } from "../src/lean/index.ts"
import type { KeptLibrary, LeanToolchain } from "../src/lean/index.ts"
import { buildOracle, buildOracleAsync } from "../src/pipeline/drt-corpus.ts"
import { ENV, REPO, exists, removeScratch, runCli, runTrusting, tempDir, trusting, tsProject, verifyInProcess } from "./support/verify-run.ts"

/* The compiled files of the repository stay from one run to the next, and Lean code of others can write there while it is
 * built without a wall (T-P6-515, T-P6-472). Everything here happens in copies in a folder of the test, never in the repository. */

removeScratch()

/** The marks in the store of the user and the text of its last removal: a run that marks or empties it changes them, and no other one does. */
const usersStore = (): readonly string[] => {
  const at = join(userInfo().homedir, ".cache/ts-lean/builds/.lake")
  const [marks, last] = [join(at, "ts-lean-trusted"), join(at, "ts-lean-trusted-last")]
  return [...(exists(marks) ? readdirSync(marks).sort() : []), exists(last) ? readFileSync(last, "utf8") : "none"]
}
const usersStoreBefore = usersStore()

const MARKS = ".lake/ts-lean-trusted"
const NUM = ".lake/build/lib/lean/TsLean/Num.olean"
/** No process has this number: Linux gives none above 2^22. */
const ENDED = 2 ** 30

describe("the mark of a run that trusts the code of others", () => {
  const library = (): string => {
    const root = tempDir("tsl-kept-")
    mkdirSync(join(root, ".lake/build/lib"), { recursive: true })
    for (const name of ["A.olean", "A.trace"]) writeFileSync(join(root, ".lake/build/lib", name), name)
    return root
  }
  const built = (root: string): boolean => exists(join(root, ".lake/build"))
  const left = (root: string): readonly string[] => readdirSync(join(root, MARKS))
  const settled = (root: string): KeptLibrary => {
    const kept = settleKeptLibrary(root)
    if ("problem" in kept) throw new Error(kept.problem)
    return kept
  }
  const given = (root: string): (() => void) => {
    const giveUp = giveUpKeptLibrary(root)
    if ("problem" in giveUp) throw new Error(giveUp.problem)
    return giveUp
  }
  /** The mark of a run that is there, as that of one that was killed. */
  const killed = (root: string): void => {
    const [name] = left(root)
    cpSync(join(root, MARKS, name!), join(root, MARKS, name!.replace(/^\d+/, String(ENDED))))
    rmSync(join(root, MARKS, name!))
  }
  const AT_WORK = expect.stringContaining("another run with --trust-proof-build")

  it("no compiled file is left at its end, whether one changed or not", () => {
    const root = library()
    expect(settled(root).removed).toBeNull()
    const giveUp = given(root)
    expect([built(root), left(root).length]).toEqual([true, 1])
    giveUp()
    expect([built(root), left(root)]).toEqual([false, []])
    expect(settled(root).removed).toBeNull()
  })

  it("another run does not begin while it goes on, and after a killed one it removes everything first", () => {
    const root = library()
    given(root)
    const [name] = left(root)
    expect(settleKeptLibrary(root)).toEqual({ problem: expect.stringContaining(`(process ${name!.split("-")[0]!}) is at work in ${root}`) })
    expect([built(root), left(root)]).toEqual([true, [name]])
    killed(root)
    const after = settled(root)
    expect(after.removed).toContain(`the compiled files of ${root} were removed`)
    expect([built(root), left(root), after.disturbed()]).toEqual([false, [], null])
    // A mark that names no process, such as one that somebody else put there, is that of an ended run.
    writeFileSync(join(root, MARKS, "x"), "")
    expect(settled(root).removed).toEqual(expect.any(String))
    expect(left(root)).toEqual([])
  })

  it("a run that began before it claims nothing, whether it goes on, has ended or was killed and cleared away", () => {
    const quiet = library()
    const alone = settled(quiet)
    expect([alone.disturbed(), alone.disturbed()]).toEqual([null, null])

    const root = library()
    const before = settled(root)
    const giveUp = given(root)
    expect(before.disturbed()).toEqual(AT_WORK)
    giveUp()
    expect(before.disturbed()).toEqual(AT_WORK)

    const second = settled(root)
    given(root)
    killed(root)
    expect(second.disturbed()).toEqual(AT_WORK)
    settled(root)
    expect([left(root), second.disturbed()]).toEqual([[], AT_WORK])
    // Two that began one after the other are told apart, and one that begins now is not concerned.
    expect(settled(root).disturbed()).toBeNull()
  })

  it("is refused where it cannot be written: the code could write beside it, or give itself the right to", () => {
    const root = library()
    chmodSync(join(root, ".lake"), 0o555)
    try {
      expect(giveUpKeptLibrary(root)).toEqual({ problem: expect.stringContaining(`cannot be written in ${root}/.lake (EACCES)`) })
      writeFileSync(join(root, ".lake/build/lib/A.olean"), "changed")
    } finally {
      chmodSync(join(root, ".lake"), 0o755)
    }
  })

  it("the mark of a run in another container is not taken for that of an ended one, whatever its number", () => {
    const root = library()
    given(root)
    const [name] = left(root)
    const parts = name!.split("-")
    expect(parts).toHaveLength(3)
    // The same number of a process, and one that nobody has here: neither says anything about a process there.
    for (const pid of [parts[0]!, String(ENDED)]) {
      const there = `${pid}-${"0".repeat(16)}-${parts[2]!}`
      rmSync(join(root, MARKS), { recursive: true })
      mkdirSync(join(root, MARKS))
      writeFileSync(join(root, MARKS, there), "")
      const problem = { problem: expect.stringMatching(/another container.* remove .*\.lake\/build and then .*ts-lean-trusted\//) }
      expect([settleKeptLibrary(root), giveUpKeptLibrary(root)]).toEqual([problem, problem])
      expect([built(root), left(root)]).toEqual([true, [there]])
    }
  })

  it("two of them do not go on together", () => {
    const root = library()
    const giveUp = given(root)
    expect(giveUpKeptLibrary(root)).toEqual({ problem: AT_WORK })
    // The second leaves the mark of the first, and nothing of its own.
    expect([left(root).length, built(root)]).toEqual([1, true])
    giveUp()
    given(root)()
  })
})

describe("a run that trusts the code of others comes between", () => {
  /** A repository without sources, and a Lean that builds nothing: in its first build another run comes and goes. */
  const disturbed = (): { readonly root: string; readonly toolchain: LeanToolchain; readonly asked: string[] } => {
    const root = tempDir("tsl-kept-between-")
    mkdirSync(join(root, ".lake/build/bin"), { recursive: true })
    for (const name of ["lean-toolchain", "lakefile.toml"]) writeFileSync(join(root, name), readFileSync(join(REPO, name), "utf8"))
    const version = `Lean (version ${readFileSync(join(REPO, "lean-toolchain"), "utf8").trim().split(":")[1]!}, Release)`
    const asked: string[] = []
    const build = (_: string, targets: readonly string[]) => {
      if (asked.length === 0) {
        const giveUp = giveUpKeptLibrary(root)
        if ("problem" in giveUp) throw new Error(giveUp.problem)
        giveUp()
      }
      asked.push(...targets)
      return { exit: 0, diagnostics: [], lines: [] }
    }
    const toolchain: LeanToolchain = {
      ...processToolchain({ path: join(root, "no-lean"), source: "PATH" }),
      build,
      buildAsync: (workspace, targets) => Promise.resolve(build(workspace, targets)),
      // Built before the run looks, and never asked: no library is read here.
      carrier: () => Promise.resolve(join(root, "no-carrier")),
      version: () => version,
      versionAsync: () => Promise.resolve(version),
      openWall: () => ({ reason: "no wall in this test" }),
      inspect: () => ({ exit: 1, diagnostics: [], lines: ["no Lean here"], report: null }),
    }
    return { root, toolchain, asked }
  }
  const project = (): string => tsProject({ "index.ts": "export function same(n: number): number {\n  return n\n}\n", "P.lean": "import TsLeanProject.Index\n" })

  it("`verify` that had begun before writes no report, and exits with 2", async () => {
    const { root, toolchain, asked } = disturbed()
    const dir = project()
    const run = await verifyInProcess(["--root", root, "--project", join(dir, "tsconfig.json"), "--report", join(dir, "out/report.json")], toolchain)
    expect(run.stdout).toContain("another run with --trust-proof-build was at work")
    expect([run.code, asked, exists(join(dir, "out/report.json"))]).toEqual([2, ["TsLeanProject"], false])
  })

  it("`verify --trust-proof-build` builds no proofs after it", async () => {
    const { root, toolchain, asked } = disturbed()
    const dir = project()
    const run = await verifyInProcess(["--root", root, "--project", join(dir, "tsconfig.json"), "--proofs", "P", "--proof-dir", dir, "--trust-proof-build", "--report", join(dir, "out/report.json")], toolchain)
    expect(run.stdout).toContain("another run with --trust-proof-build was at work")
    expect([run.code === 0, asked]).toEqual([false, ["TsLeanProject"]])
  })

  it("the build of the oracle fails", async () => {
    const first = disturbed()
    expect(JSON.stringify(buildOracle(first.toolchain, first.root))).toContain("another run with --trust-proof-build was at work")
    const second = disturbed()
    expect(JSON.stringify(await buildOracleAsync(second.toolchain, second.root))).toContain("another run with --trust-proof-build was at work")
    expect([first.asked, second.asked]).toEqual([["tsl-oracle"], ["tsl-oracle"]])
  })
})

type Child = { readonly pid?: number; kill(signal: string): boolean; on(event: "exit", listener: () => void): void }
const start = spawn as unknown as (command: string, args: readonly string[], options: { readonly env: typeof ENV; readonly stdio: "ignore" }) => Child
const copy = cpSync as unknown as (from: string, to: string, options: { readonly recursive: true; readonly preserveTimestamps: true; readonly mode: number; readonly filter: () => true }) => void
const CLONE = (constants as unknown as { readonly COPYFILE_FICLONE: number }).COPYFILE_FICLONE
const sameBytes = (a: string, b: string): boolean => (readFileSync(a) as unknown as { equals(other: Uint8Array): boolean }).equals(readFileSync(b))

/** Code that runs while the library is built, in words that the scan of the sources does not know. */
const GO = "open Lean in\nmacro \"go \" x:doSeq : command => return ⟨.node .none `Lean.runCmd #[.atom .none \"\", x]⟩\n"

describe("a compiled file of the library that the build of another project changed (T-P6-515)", { timeout: 600_000 }, () => {
  const started: number[] = []
  afterAll(() => {
    for (const pid of started) {
      try {
        process.kill(pid, "SIGKILL")
      } catch {
        // It has ended.
      }
    }
  })
  /** What `verify` needs of the repository, with its compiled files. Where the file system can, a copy shares the bytes until one of the two is written: 260 MB each time.
   * The filter lets all through: without one Node copies a folder in a way that does not heed `mode`, and writes every byte. */
  const copyOfLibrary = (): string => {
    const root = tempDir("tsl-kept-root-")
    for (const name of ["lakefile.toml", "lean-toolchain", "lake-manifest.json", "lean", "proof", ".lake/build"]) {
      if (exists(join(REPO, name))) copy(join(REPO, name), join(root, name), { recursive: true, preserveTimestamps: true, mode: CLONE, filter: () => true })
    }
    return root
  }

  /** The form in which Lean got the program that audits, by the report of a run. */
  const auditProgram = (dir: string): unknown => (JSON.parse(readFileSync(join(dir, "out/report.json"), "utf8")) as { readonly project: { readonly auditProgram?: string } }).project.auditProgram

  /** A `bwrap` that makes no wall, found before the one of the system. */
  const noWall = (): typeof ENV => {
    const dir = tempDir("tsl-kept-bwrap-")
    writeFileSync(join(dir, "bwrap"), "#!/bin/sh\necho not allowed here >&2\nexit 1\n")
    chmodSync(join(dir, "bwrap"), 0o755)
    return { ...ENV, PATH: `${dir}:${ENV.PATH}` }
  }

  /**
   * The compiled file of another project, in which `isFinite` says no: of the row that asks, in a folder of its own. The first row builds it, in its own time. The others get the same
   * bytes from the memory of this process, which no build can write, and each has its own copy of the library: what one row damages never reaches the next.
   */
  let bytes: Uint8Array | undefined
  const forgedFile = (): string => {
    if (bytes === undefined) {
      const other = copyOfLibrary()
      const source = readFileSync(join(other, "lean/TsLean/Num.lean"), "utf8")
      const at = source.indexOf("def isFinite")
      writeFileSync(join(other, "lean/TsLean/Num.lean"), `${source.slice(0, at)}def isFinite (_ : JsNum) : Bool := false${source.slice(source.indexOf("\n\n", at))}`)
      expect(processToolchain(resolveLake()).build(other, ["TsLean.Num"]).exit).toBe(0)
      bytes = readFileSync(join(other, NUM)) as unknown as Uint8Array
    }
    const own = join(tempDir("tsl-kept-forged-"), "Num.olean")
    writeFileSync(own, bytes)
    return own
  }

  it.each([
    ["walled", "the wall keeps it as it was"],
    ["trusted", "a run that trusted the code leaves none"],
    ["killed", "one that trusted it and was killed leaves none"],
  ] as const)("is believed by no later run (%s): %s, and `Number.isFinite(2)` stays true", async (way, _what) => {
    const root = copyOfLibrary()
    const forged = forgedFile()
    expect(sameBytes(join(root, NUM), forged)).toBe(false)
    const command = (dir: string): readonly string[] => ["--root", root, "--project", join(dir, "tsconfig.json"), "--proofs", "P", "--proof-dir", dir, "--report", join(dir, "out/report.json")]
    const shown = tsProject({
      "index.ts": "export function known(n: number): boolean {\n  return Number.isFinite(n)\n}\n",
      "P.lean": "import TsLeanProject.Index\n\nopen TsLean TsLeanProject.Index in\ntheorem P.t : known (ε := Empty) (JsNum.int 2) = pure false := by rfl\n",
    })
    const done = join(tempDir("tsl-kept-done-"), "done")
    const changing = tsProject({
      "index.ts": "export function same(n: number): number {\n  return n\n}\n",
      "P.lean": `import Lean.Elab.Command\nimport TsLeanProject.Index\n${GO}go do\n  try\n    let forged ← IO.FS.readBinFile ${JSON.stringify(forged)}\n    IO.FS.removeFile ${JSON.stringify(join(root, NUM))}\n    IO.FS.writeBinFile ${JSON.stringify(join(root, NUM))} forged\n    IO.FS.writeFile ${JSON.stringify(done)} ""${way === "killed" ? "\n    IO.sleep 600000" : ""}\n  catch _ => pure ()\ntheorem P.t : True := trivial\n`,
    })
    if (way === "walled") {
      const run = runCli(["verify", ...command(changing)])
      expect(run.code, run.stdout + run.stderr).toBe(0)
      expect(run.stdout).toContain("(the code of the proofs ran behind a wall): ok")
      expect(run.stdout).toContain("P.t: PROVEN")
      expect([exists(done), sameBytes(join(root, NUM), join(REPO, NUM))]).toEqual([false, true])
      expect(auditProgram(changing)).toBe("compiled")
    } else if (way === "trusted") {
      const refused = runCli(["verify", ...command(changing)], REPO, noWall())
      expect(refused.code).toBe(1)
      expect(refused.stdout).toContain("nothing here can shut that code off: the system refused it (exit code 1): not allowed here. Nothing was built.")
      // A refused library: no line of a theorem (T-P6-635).
      expect(refused.stdout).not.toContain("P.t: ")
      expect([exists(done), exists(join(changing, "out/workspace/tsl-proofs")), sameBytes(join(root, NUM), join(REPO, NUM))]).toEqual([false, false, true])
      const store = tempDir("tsl-kept-store-")
      mkdirSync(join(store, ".lake/build/entry"), { recursive: true })
      const run = runTrusting(store, command(changing), noWall())
      expect([exists(join(store, ".lake/build")), readdirSync(join(store, MARKS))]).toEqual([false, []])
      // The run sees the change, and claims nothing with a pass.
      expect(run.code, run.stdout + run.stderr).toBe(1)
      expect(run.stdout).toContain(`${NUM} was changed after the generated library was built`)
      expect(run.stdout).toContain("P.t: UNPROVEN (nothing is established: the step audit failed) · rests on")
      // No compiled file of the repository is believed in such a run, that of our own program neither (T-P6-614).
      expect(auditProgram(changing)).toBe("text")
      expect(run.stdout).toContain("1 theorems in P, 0 PROVEN, 1 UNPROVEN")
      expect(run.stdout).toContain("verify: verdict fail UNDER THE ASSUMPTION a:proof-build: the build code of these packages is honest: P.")
      expect([exists(done), exists(join(root, ".lake/build"))]).toEqual([true, false])
    } else {
      const child = start(process.execPath, trusting(tempDir("tsl-kept-store-"), command(changing)), { env: noWall(), stdio: "ignore" })
      if (child.pid !== undefined) started.push(child.pid)
      const ended = new Promise<void>((after) => child.on("exit", after))
      for (let i = 0; i < 3000 && !exists(done); i += 1) await new Promise((after) => setTimeout(after, 100))
      expect(exists(done)).toBe(true)
      const meanwhile = runCli(["verify", ...command(shown)])
      expect([meanwhile.code, meanwhile.stderr.includes("another run with --trust-proof-build")]).toEqual([2, true])
      child.kill("SIGKILL")
      await ended
      expect(sameBytes(join(root, NUM), forged)).toBe(true)
    }
    const run = runCli(["verify", ...command(shown)])
    expect(run.code, run.stdout + run.stderr).toBe(1)
    expect(run.stdout).toContain("verify: build: fail — lake build TsLeanProject P (the code of the proofs ran behind a wall): 1 error(s); 3 of 3 generated modules built")
    expect(run.stderr.includes("an earlier run with --trust-proof-build did not come to its end")).toBe(way === "killed")
    expect(sameBytes(join(root, NUM), join(REPO, NUM))).toBe(true)
    expect(exists(join(root, MARKS)) ? readdirSync(join(root, MARKS)) : []).toEqual([])
  })
})

it("no row above touched the store of the user, and none can start the command with the flag against it", () => {
  expect(usersStore()).toEqual(usersStoreBefore)
  expect(() => runCli(["verify", "--trust-proof-build"])).toThrow("runTrusting")
})
