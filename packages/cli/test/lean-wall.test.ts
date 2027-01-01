import { spawn } from "node:child_process"
import { closeSync, cpSync, openSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"
import { parseVerifyArgs } from "../src/commands/verify.ts"
import { processToolchain, readLakefile, resolveLake } from "../src/lean/index.ts"
import { workspaceMarks } from "../src/lean/judge.ts"
import { proofBuild } from "../src/lean/package-copy.ts"
import { importsOf } from "../src/lean/proof-build.ts"
import { runCommand } from "../../../tests/support/run-command.mjs"
import { CLI, ENV, REPO, removeScratch, verifyInProcess } from "./support/verify-run.ts"
import { GO, folder, project, put, shell } from "./support/walled-library.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanJudge")

/* T-P6-472: the code of a proof library runs behind a wall. Every attempt to do harm here is a mark in a folder that the test made. */

const start = spawn as unknown as (path: string, args: readonly string[], options: { readonly env: Readonly<Record<string, string | undefined>>; readonly stdio: "ignore" | readonly (number | "ignore")[] }) => {
  kill(signal: "SIGINT" | "SIGTERM" | "SIGKILL"): void
  on(event: "exit", listener: (code: number | null, signal: string | null) => void): void
}
removeScratch()
afterEach(() => {
  vi.unstubAllEnvs()
})

describe("what is built, and in which order", () => {
  it("the imports of a source are read from its header", () => {
    expect(importsOf("import A\nimport B.C -- D\n/- import E /- F -/ -/ import G\nopen A\nimport H\n")).toEqual(["A", "B.C", "G"])
    expect(importsOf("/-! doc -/\nmodule\nprelude\npublic import A\nmeta import B\npublic meta import all C\nimport all D\n\ndef x := 1")).toEqual(["A", "B", "C", "D"])
    expect(importsOf("")).toEqual([])
    expect(importsOf("import A\n-- the end")).toEqual(["A"])
    expect(importsOf(`import A\n/-${"x".repeat(9000)}-/\nimport B`)).toEqual(["A", "B"])
  })

  it("each package of others alone, after those that it requires, and the modules of ours that only they need before all", () => {
    const base = folder()
    const lakefile = (name: string, requires: readonly string[], libraries: readonly string[]): string =>
      [`name = "${name}"`, ...requires.map((each) => `\n[[require]]\nname = "${each}"\npath = "../${each}"`), ...libraries.map((each) => `\n[[lean_lib]]\nname = "${each}"`), ""].join("\n")
    put(base, {
      "repo/lakefile.toml": lakefile("repo", [], ["R"]), "repo/R/Used.lean": "", "repo/R/More.lean": "", "repo/R/Never.lean": "",
      "made/lakefile.toml": lakefile("made", ["repo"], ["G"]), "made/G.lean": "import R.Used\n",
      "low/lakefile.toml": lakefile("low", ["repo"], ["Low"]), "low/Low.lean": "import R.More\n", "low/Low/Not.lean": "", "low/note.txt": "",
      "idle/lakefile.toml": lakefile("idle", [], ["Idle"]), "idle/Idle.lean": "",
      "top/lakefile.toml": lakefile("top", ["made", "idle", "low", "repo"], ["P"]), "top/P.lean": "import G\nimport P.In\n", "top/P/In.lean": "import Low\nimport Lean.Elab.Command\n", "top/other.lean": "",
    })
    const top = join(base, "top")
    const plan = proofBuild(top, { proofs: "P", repository: join(base, "repo"), generated: join(base, "made"), root: "G" })
    expect(plan.ours).toEqual(["R.More"])
    expect(plan.builds).toEqual([
      { package: "low", dir: join(base, "low"), targets: ["+Low"], sees: [], ours: ["R.More"] },
      { package: "top", dir: top, targets: ["P"], sees: ["made", "idle", "low"].map((each) => join(base, each)), ours: ["R.More", "R.Used"] },
    ])
    // The generated library itself: no package of others, and all that it needs is still to build.
    const made = proofBuild(join(base, "made"), { proofs: "G", repository: join(base, "repo"), generated: join(base, "repo"), root: null })
    expect([made.ours, made.builds]).toEqual([["R.Used"], [{ package: "made", dir: join(base, "made"), targets: ["G"], sees: [], ours: ["R.Used"] }]])
    expect(plan.reads).toEqual(expect.arrayContaining(["top/P.lean", "top/P", "top/.lake", "low/Low", "low/Low.lean", "repo/R", "idle/Idle.lean"].map((each) => join(base, each))))
    expect(plan.reads.filter((each) => /note|other/.test(each) || [top, join(base, "low")].includes(each))).toEqual([])
    expect([...plan.folders].sort()).toEqual(["idle", "low", "made", "repo", "top"].map((each) => join(base, each, ".lake/build/lib/lean")))
  })

  it("what a link in the library of others leads to is not opened", () => {
    const base = folder()
    put(base, { "secret/key": "", "secret/In.lean": "", "repo/lakefile.toml": 'name = "repo"\n', "top/lakefile.toml": 'name = "top"\n\n[[lean_lib]]\nname = "P"\n\n[[lean_lib]]\nname = "Q"\n' })
    symlinkSync(join(base, "secret"), join(base, "top/P"))
    symlinkSync(join(base, "secret/key"), join(base, "top/P.lean"))
    symlinkSync(join(base, "secret"), join(base, "top/Q"))
    const { reads } = proofBuild(join(base, "top"), { proofs: "P", repository: join(base, "repo"), generated: join(base, "repo"), root: "G" })
    expect(reads.map((each) => realpathSync(each)).filter((each) => each.includes("secret"))).toEqual([])
  })
})

describe("a real verify", { timeout: 900_000 }, () => {
  // The library sleeps while it is built: 90 s, and then it ends by itself. The limit is for each call, so the builds before it have to be done in less.
  it.each([["is interrupted", "SIGINT"], ["is asked to end", "SIGTERM"], ["is killed", "SIGKILL"], ["comes to its limit", null]] as const)("that %s leaves no code of the library behind", async (_, signal) => {
    const length = `90.${process.pid}${String(signal).length}`
    const sleeping = (): number => readdirSync("/proc").filter((pid) => /^\d+$/.test(pid)).filter((pid) => {
      try {
        return readFileSync(`/proc/${pid}/cmdline`, "utf8") === `sleep\0${length}\0`
      } catch {
        return false // It ended meanwhile.
      }
    }).length
    const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))
    const { args } = project(shell(`sleep ${length}`))
    const child = start(process.execPath, ["--experimental-strip-types", CLI, "verify", ...args, ...(signal === null ? ["--lake-timeout", "60"] : [])], { env: { ...ENV, TSL_BUILD_STORE: "off" }, stdio: "ignore" })
    let over = false
    const ended = new Promise<readonly [number | null, string | null]>((done) => child.on("exit", (...how) => {
      over = true
      done(how)
    }))
    for (let i = 0; i < 6000 && !over && sleeping() === 0; i += 1) await pause(100)
    expect(sleeping()).toBe(1)
    if (signal !== null) child.kill(signal)
    expect(await ended).toEqual(signal === null ? [1, null] : [null, signal])
    for (let i = 0; i < 20 && sleeping() > 0; i += 1) await pause(100)
    expect(sleeping()).toBe(0)
  })

  it("gives the code of the library nothing that its caller has open: no file to read or to write, no folder, whatever its number", async () => {
    const mine = folder()
    put(mine, { secret: "s3cret", other: "0ther", kept: "as it was" })
    // What it finds comes back in a message of Lean, which stays in the trace of the build. It touches only what leads into the folder of this test:
    // where the wall does not hold, anything else could be anybody's.
    const look = `ls -l /proc/[0-9]*/fd; echo then; for each in /proc/[0-9]*/fd/*; do case $(readlink "$each") in '${mine}'*) cat "$each"; cat "$each/other"; echo changed >> "$each";; esac; done 2>/dev/null; echo end`
    const { dir, args } = project(`${GO}go do\n  let said ← IO.Process.output { cmd := "/bin/sh", args := #["-c", ${JSON.stringify(look)}] }\n  Lean.logInfo said.stdout\n`)
    const fds = [openSync(join(mine, "secret"), "r"), openSync(join(mine, "kept"), "r+"), openSync(mine, "r")]
    try {
      const numbers = new Map([[20, fds[0]!], [21, fds[1]!], [22, fds[2]!], [1234, fds[0]!]])
      const child = start(process.execPath, ["--experimental-strip-types", CLI, "verify", ...args], { env: { ...ENV, TSL_BUILD_STORE: "off" }, stdio: ["ignore", "ignore", "ignore", ...Array.from({ length: 1232 }, (_, i) => numbers.get(i + 3) ?? ("ignore" as const))] })
      expect(await new Promise((done) => child.on("exit", done))).toBe(0)
    } finally {
      for (const fd of fds) closeSync(fd)
    }
    const [listed, read] = readFileSync(join(dir, "out/workspace/tsl-proofs/.lake/build/lib/lean/P.trace"), "utf8").replaceAll("\\n", "\n").split("\nthen\n")
    const open = [...listed!.matchAll(/(\d+) -> (.*)/g)].map(([, number, what]) => `${number} ${what}`)
    expect(open.filter((each) => each.startsWith("0 ")).length).toBeGreaterThan(0)
    expect({ open: open.filter((each) => each.includes(mine)), read: read!.slice(0, read!.indexOf("end")), kept: readFileSync(join(mine, "kept"), "utf8") }).toEqual({ open: [], read: "", kept: "as it was" })
  })

  it("`--gate` takes no result that rests on trust", () => {
    expect(parseVerifyArgs(["--gate", "--trust-proof-build"])).toBe("--gate accepts no result that rests on --trust-proof-build")
    expect(parseVerifyArgs(["--trust-proof-build"])).toMatchObject({ gate: false, trustProofBuild: true })
    expect(parseVerifyArgs(["--gate"])).toMatchObject({ gate: true, trustProofBuild: false })
  })

  it("where the settings of a package name another source than we read, neither Lake nor Lean is called", async () => {
    const pin = readFileSync(join(REPO, "lean-toolchain"), "utf8")
    const ours = `\n[[require]]\nname = "${readLakefile(REPO).name!}"\npath = ${JSON.stringify(REPO)}\n`
    const dep = '\n[[require]]\nname = "dep"\n'
    const library = '\n[[lean_lib]]\nname = "MyP"\n'
    // Each names the package `evil`, beside a harmless `dep` where Lake puts what it fetches.
    const cases: readonly (readonly [Readonly<Record<string, string>>, RegExp])[] = [
      [{ "lakefile.toml": `name = "w"\n${ours}${dep}${library}`, "lake-manifest.json": "{}", ".lake/package-overrides.json": JSON.stringify({ version: "1.2.0", packages: [{ type: "path", name: "dep", inherited: false, dir: "evil", configFile: "lakefile.toml" }] }) }, /package-overrides\.json gives packages other folders/],
      [{ "lakefile.toml": `name = "w"\n${ours}${dep}path = 'evil'\n${library}` }, /verify does not read: the path of a \[\[require\]\]/],
      [{ "lakefile.toml": `name = "w"\nrequire = [{ name = "dep", path = "evil" }]\n${library}` }, /require is not allowed as "require" \(write dependencies as \[\[require\]\] tables/],
    ]
    for (const [files, reason] of cases) {
      const w = folder()
      put(w, { "lean-toolchain": pin, "MyP.lean": "import D\n", ".lake/packages/dep/lakefile.toml": 'name = "dep"\n\n[[lean_lib]]\nname = "D"\n', ".lake/packages/dep/D.lean": "", "evil/lakefile.toml": 'name = "dep"\n\n[[lean_lib]]\nname = "D"\n', "evil/D.lean": "", ...files })
      const lean = processToolchain(resolveLake())
      const called: string[] = []
      const no = (what: string) => (): never => {
        called.push(what)
        throw new Error(what)
      }
      const run = await verifyInProcess(["--lake-root", w, "--proofs", "MyP", "--report", join(folder(), "report.json")], { ...lean, build: no("build"), buildAsync: no("build"), inspect: no("read"), moduleFolders: no("folders") })
      expect([run.code === 0, called]).toEqual([false, []])
      expect(run.stdout).toMatch(reason)
    }
  })

  it("a compiled file of a generated module that a library puts beside its own gives no claim", async () => {
    const built = ".lake/build/lib/lean"
    /** A run whose library does `script` in its own build folder `made`. `meanwhile` happens there once all is built and Lean has read it. */
    const after = async (script: string, meanwhile: (made: string) => void = () => {}): Promise<{ readonly code: number; readonly stdout: string; readonly made: string }> => {
      const { args, dir } = project("")
      const at = join(realpathSync(dir), "out/workspace")
      put(dir, { "P.lean": readFileSync(join(dir, "P.lean"), "utf8") + shell(`mkdir -p '${built}' && ${script}`) })
      const lean = processToolchain(resolveLake())
      const made = join(at, "tsl-proofs", built)
      const inspect: typeof lean.inspect = (...asked) => {
        const answer = lean.inspect(...asked)
        meanwhile(made)
        return answer
      }
      return { ...await verifyInProcess(args, { ...lean, inspect }), made }
    }
    const beside = `cp -r "$(dirname /w/*/${built}/TsLeanProject.olean)/." '${built}'`
    const twice = await after(beside)
    expect(readdirSync(twice.made)).toContain("TsLeanProject.olean")
    expect(twice.code, twice.stdout).toBe(1)
    expect(twice.stdout).toContain("the compiled file of the module TsLeanProject.Index is in ")
    // The same file, written once more after the build that put it there: that was another build, and no finding (T-P6-757).
    const again = await after(beside, (made) => {
      const file = join(made, "TsLeanProject.olean")
      const bytes = readFileSync(file)
      rmSync(file)
      writeFileSync(file, bytes)
    })
    expect(again.code, again.stdout).toBe(5)
    expect(again.stdout).toMatch(/^error: no result: \S+\/tsl-proofs\/\.lake\/build changes while it is read \(\S+\/TsLeanProject\.olean\), /m)
  })

  it("a pipe in a build folder is not read, wherever it came from", () => {
    const dir = folder()
    put(dir, { "lakefile.toml": 'name = "a"\n\n[[lean_lib]]\nname = "A"\n', "A.lean": "", ".lake/build/lib/lean/A.olean": "" })
    runCommand("mkfifo", [join(dir, ".lake/build/lib/lean/Pipe.olean")])
    expect([...workspaceMarks(dir).values()].map((each) => `${each.kind} ${each.module}`).sort()).toEqual(["compiled A", "setting null", "source A"])
  })

  it("the library of one package does not change that of another, nor the generated one: a theorem about `D.n` is about the source of `D`", async () => {
    const base = folder()
    const pin = readFileSync(join(REPO, "lean-toolchain"), "utf8")
    const library = (n: number): void => put(join(base, "d"), { "lean-toolchain": pin, "lakefile.toml": 'name = "d"\n\n[[lean_lib]]\nname = "D"\n', "D.lean": `def D.n : Nat := ${n}\n` })
    library(3)
    expect(processToolchain(resolveLake()).build(join(base, "d"), ["D"]).exit).toBe(0)
    put(base, { forged: "", "tmp/.keep": "" })
    vi.stubEnv("TMPDIR", join(base, "tmp"))
    cpSync(join(base, "d/.lake/build/lib/lean/D.olean"), join(base, "forged"))
    rmSync(join(base, "d/.lake"), { recursive: true })
    library(2)
    put(join(base, "w"), {
      "lean-toolchain": pin,
      "lakefile.toml": `name = "w"\n\n[[require]]\nname = "${readLakefile(REPO).name!}"\npath = ${JSON.stringify(REPO)}\n\n[[require]]\nname = "d"\npath = "../d"\n\n[[lean_lib]]\nname = "MyP"\n`,
      // The forged file comes with the library, as text; it goes wherever in the folder of this test a compiled `D` can be written.
      // The copies that `verify` makes are in it too. It never looks outside: with a hole in the wall this row would do it there.
      "MyP/Go.lean": `import Lean.Elab.Command\nimport D\n${shell(`base64 -d MyP/forged > /tmp/f && [ -s /tmp/f ] || exit 0; mkdir -p .lake/build/lib/lean; for each in $(find '${base}' /w -name D.olean 2>/dev/null); do echo "$each" >> .lake/build/lib/lean/found; rm -f "$each"; cp /tmp/f "$each"; done`)}`,
      "MyP/forged": runCommand("base64", [join(base, "forged")]).stdout,
      "MyP.lean": "import TsLeanCorpus\nimport MyP.Go\nimport D\ntheorem MyP.t : D.n = 2 := rfl\n",
    })
    const lean = processToolchain(resolveLake())
    const found: string[] = []
    const read = await verifyInProcess(["--lake-root", join(base, "w"), "--proofs", "MyP", "--report", join(base, "report.json")], {
      ...lean,
      // All is built by now, and the folders of the build go with the run.
      inspect: (...asked) => {
        found.push(runCommand("find", [base, "-name", "found", "-exec", "cat", "{}", ";"]).stdout)
        return lean.inspect(...asked)
      },
    })
    expect(read.code, read.stdout).toBe(0)
    expect(read.stdout).toContain("MyP.t: PROVEN")
    // It had the whole forged file, and a compiled `D` to put it over: else it would have forged nothing, and the lines above would say nothing.
    expect(found.join("")).toMatch(/^\/w\/\S+\/D\.olean\n/)
  })
})
