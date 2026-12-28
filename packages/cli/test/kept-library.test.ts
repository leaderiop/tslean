import { spawn } from "node:child_process"
import { chmodSync, cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { processToolchain, resolveLake, settleKeptLibrary, giveUpKeptLibrary } from "../src/lean/index.ts"
import { CLI, ENV, REPO, exists, removeScratch, runCli, tempDir, tsProject } from "./support/verify-run.ts"

/* The compiled files of the repository stay from one run to the next, and Lean code of others can write there while it is
 * built without a wall (T-P6-515, T-P6-472). Everything here happens in copies in a folder of the test, never in the repository. */

removeScratch()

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

  it("no compiled file is left at its end, whether one changed or not", () => {
    const root = library()
    expect(settleKeptLibrary(root)).toBeNull()
    const giveUp = giveUpKeptLibrary(root)
    expect([built(root), left(root).length]).toEqual([true, 1])
    giveUp()
    expect([built(root), left(root)]).toEqual([false, []])
    expect(settleKeptLibrary(root)).toBeNull()
  })

  it("another run does not begin while it goes on, and after a killed one it removes everything first", () => {
    const root = library()
    giveUpKeptLibrary(root)
    const [name] = left(root)
    const waits = settleKeptLibrary(root)
    expect(waits).toEqual({ problem: expect.stringContaining(`(process ${name!.split("-")[0]!}) is at work in ${root}`) })
    expect([built(root), left(root)]).toEqual([true, [name]])
    cpSync(join(root, MARKS, name!), join(root, MARKS, name!.replace(/^\d+/, String(ENDED))))
    rmSync(join(root, MARKS, name!))
    expect(settleKeptLibrary(root)).toEqual({ removed: expect.stringContaining(`the compiled files of ${root} were removed`) })
    expect([built(root), left(root)]).toEqual([false, []])
    // A mark that names no process, such as one that somebody else put there, is that of an ended run.
    writeFileSync(join(root, MARKS, "x"), "")
    expect(settleKeptLibrary(root)).toEqual({ removed: expect.any(String) })
    expect(left(root)).toEqual([])
  })
})

type Child = { readonly pid?: number; kill(signal: string): boolean; on(event: "exit", listener: () => void): void }
const start = spawn as unknown as (command: string, args: readonly string[], options: { readonly env: typeof ENV; readonly stdio: "ignore" }) => Child
const copy = cpSync as unknown as (from: string, to: string, options: { readonly recursive: true; readonly preserveTimestamps: true }) => void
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
  /** What `verify` needs of the repository, with its compiled files. */
  const copyOfLibrary = (): string => {
    const root = tempDir("tsl-kept-root-")
    for (const name of ["lakefile.toml", "lean-toolchain", "lake-manifest.json", "lean", "proof", ".lake/build"]) {
      if (exists(join(REPO, name))) copy(join(REPO, name), join(root, name), { recursive: true, preserveTimestamps: true })
    }
    return root
  }

  /** A `bwrap` that makes no wall, found before the one of the system. */
  const noWall = (): typeof ENV => {
    const dir = tempDir("tsl-kept-bwrap-")
    writeFileSync(join(dir, "bwrap"), "#!/bin/sh\necho not allowed here >&2\nexit 1\n")
    chmodSync(join(dir, "bwrap"), 0o755)
    return { ...ENV, PATH: `${dir}:${ENV.PATH}` }
  }

  it("is believed by no later run: the wall keeps it as it was, and a run that trusted the code, ended or killed, leaves none: `Number.isFinite(2)` stays true", async () => {
    const other = copyOfLibrary()
    const source = readFileSync(join(other, "lean/TsLean/Num.lean"), "utf8")
    const at = source.indexOf("def isFinite")
    writeFileSync(join(other, "lean/TsLean/Num.lean"), `${source.slice(0, at)}def isFinite (_ : JsNum) : Bool := false${source.slice(source.indexOf("\n\n", at))}`)
    expect(processToolchain(resolveLake()).build(other, ["TsLean.Num"]).exit).toBe(0)

    for (const way of ["walled", "trusted", "killed"] as const) {
      const root = copyOfLibrary()
      expect(sameBytes(join(root, NUM), join(other, NUM))).toBe(false)
      const command = (dir: string): readonly string[] => ["verify", "--root", root, "--project", join(dir, "tsconfig.json"), "--proofs", "P", "--proof-dir", dir, "--report", join(dir, "out/report.json")]
      const shown = tsProject({
        "index.ts": "export function known(n: number): boolean {\n  return Number.isFinite(n)\n}\n",
        "P.lean": "import TsLeanProject.Index\n\nopen TsLean TsLeanProject.Index in\ntheorem P.t : known (ε := Empty) (JsNum.int 2) = pure false := by rfl\n",
      })
      const done = join(tempDir("tsl-kept-done-"), "done")
      const changing = tsProject({
        "index.ts": "export function same(n: number): number {\n  return n\n}\n",
        "P.lean": `import Lean\nimport TsLeanProject.Index\n${GO}go do\n  try\n    let forged ← IO.FS.readBinFile ${JSON.stringify(join(other, NUM))}\n    IO.FS.removeFile ${JSON.stringify(join(root, NUM))}\n    IO.FS.writeBinFile ${JSON.stringify(join(root, NUM))} forged\n    IO.FS.writeFile ${JSON.stringify(done)} ""${way === "killed" ? "\n    IO.sleep 600000" : ""}\n  catch _ => pure ()\ntheorem P.t : True := trivial\n`,
      })
      if (way === "walled") {
        const run = runCli(command(changing))
        expect(run.code, run.stdout + run.stderr).toBe(0)
        expect(run.stdout).toContain("(the code of the proofs ran behind a wall): ok")
        expect(run.stdout).toContain("P.t: PROVEN")
        expect([exists(done), sameBytes(join(root, NUM), join(REPO, NUM))]).toEqual([false, true])
      } else if (way === "trusted") {
        const refused = runCli(command(changing), REPO, noWall())
        expect(refused.code).toBe(1)
        expect(refused.stdout).toContain("nothing here can shut that code off: the system refused it (exit code 1): not allowed here. Nothing was built.")
        expect([exists(done), exists(join(changing, "out/workspace/tsl-proofs")), sameBytes(join(root, NUM), join(REPO, NUM))]).toEqual([false, false, true])
        const run = runCli([...command(changing), "--trust-proof-build"], REPO, noWall())
        // The run sees the change, and claims nothing with a pass.
        expect(run.code, run.stdout + run.stderr).toBe(1)
        expect(run.stdout).toContain(`${NUM} was changed after the generated library was built`)
        expect(run.stdout).toContain("P.t: CONDITIONAL")
        expect(run.stdout).toContain("1 theorems in P, 0 PROVEN, 1 CONDITIONAL, 0 UNPROVEN")
        expect(run.stdout).toContain("verify: verdict fail UNDER THE ASSUMPTION a:proof-build: the build code of these packages is honest: P.")
        expect([exists(done), exists(join(root, ".lake/build"))]).toEqual([true, false])
      } else {
        const child = start(process.execPath, ["--experimental-strip-types", CLI, ...command(changing), "--trust-proof-build"], { env: noWall(), stdio: "ignore" })
        if (child.pid !== undefined) started.push(child.pid)
        const ended = new Promise<void>((after) => child.on("exit", after))
        for (let i = 0; i < 3000 && !exists(done); i += 1) await new Promise((after) => setTimeout(after, 100))
        expect(exists(done)).toBe(true)
        const meanwhile = runCli(command(shown))
        expect([meanwhile.code, meanwhile.stderr.includes("another run with --trust-proof-build")]).toEqual([2, true])
        child.kill("SIGKILL")
        await ended
        expect(sameBytes(join(root, NUM), join(other, NUM))).toBe(true)
      }
      const run = runCli(command(shown))
      expect(run.code, run.stdout + run.stderr).toBe(1)
      expect(run.stdout).toContain("verify: build: fail — lake build TsLeanProject P (the code of the proofs ran behind a wall): 1 error(s); 3 of 3 generated modules built")
      expect(run.stderr.includes("an earlier run with --trust-proof-build did not come to its end")).toBe(way === "killed")
      expect(sameBytes(join(root, NUM), join(REPO, NUM))).toBe(true)
      expect(exists(join(root, MARKS)) ? readdirSync(join(root, MARKS)) : []).toEqual([])
    }
  })
})
