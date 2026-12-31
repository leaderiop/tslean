import { spawn } from "node:child_process"
import { appendFileSync, chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { LeanToolchainError, LeanToolchainTimeout } from "../../cli/src/lean/start.ts"
import { HEADER, LEAN_PROBE_ENV, REPO, lean } from "./support/lean-probe.ts"
import type { LeanOptions } from "./support/lean-probe.ts"
import { LEAN_PROBE_CACHE_ENV, harnessFiles, markRecorded, probeCacheDirectory, printsText, probeKey, readRecorded, record, timeNow } from "./support/lean-probe-cache.ts"
import type { ProbeRequest } from "./support/lean-probe-cache.ts"

// The Node functions of this file that the workspace's small ambient stubs do not declare.
declare module "node:fs" {
  export function appendFileSync(path: string, text: string): void
  export function chmodSync(path: string, mode: number): void
  export function cpSync(from: string, to: string, options?: { readonly recursive?: boolean }): void
}

/**
 * T-P6-114: a Lean probe whose inputs did not change answers from its recording, and only then. `lean()` runs here on a
 * small workspace with a stand-in for `lake` that logs every start, so "Lean ran" and "Lean did not run" are both seen.
 */

const VERSION = "Lean (version 4.34.0, x86_64-unknown-linux-gnu, commit 0123456789ab, Release)"
const TEXT = "import Lib\n#guard two = 2\n"
const OPTIONS = { buildTargets: ["Lib"], buildTimeoutMs: 50_000, runTimeoutMs: 40_000, name: "Probe" }

const exists = (path: string): boolean => statSync(path, { throwIfNoEntry: false }) !== undefined

let dir = ""
let ws = ""
let savedEnv: Record<string, string | undefined> = {}
const environment = process.env as Record<string, string | undefined>
const setEnv = (name: string, value: string | undefined): void => {
  if (!(name in savedEnv)) savedEnv[name] = environment[name]
  if (value === undefined) delete environment[name]
  else environment[name] = value
}

const write = (path: string, text: string): void => writeFileSync(join(dir, path), text)
/** The stand-in for `lake`. */
const writeLake = (text: string): void => writeFileSync(join(dir, "lake"), text)
/** What the stand-in does when it elaborates: a shell fragment; `$1` is the probe file. */
const elaboration = (script: string): void => write("elaborate.sh", script)
const starts = (): string[] => (exists(join(dir, "starts")) ? readFileSync(join(dir, "starts"), "utf8").split("\n").filter((l) => l !== "") : [])
/** How many elaborations ran so far. */
const elaborations = (): number => starts().filter((l) => l === "elaborate").length
const cacheDir = (): string => join(dir, "cache", "tslean", "lean-probe")
const entries = (): string[] => (exists(cacheDir()) ? readdirSync(cacheDir()).map((f) => join(cacheDir(), f)) : [])

const run = (text = TEXT, options: LeanOptions = {}) => lean(text, { workspace: ws, ...OPTIONS, ...options })
const request = (change: Partial<ProbeRequest> = {}): ProbeRequest => ({ workspace: ws, text: TEXT, version: VERSION, ...OPTIONS, ...change })
const keyOf = (change: Partial<ProbeRequest> = {}): string => {
  const found = probeKey(request(change), {})
  if ("uncached" in found) throw new Error(`no key: ${found.uncached}`)
  return found.key
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "lean-probe-cache-"))
  ws = join(dir, "ws")
  mkdirSync(join(ws, "src/Lib"), { recursive: true })
  write("ws/lakefile.toml", 'name = "w"\n\n[[lean_lib]]\nname = "Lib"\nsrcDir = "src"\n\n[[lean_exe]]\nname = "tool"\nroot = "Tool"\n')
  write("ws/lean-toolchain", "leanprover/lean4:4.34.0\n")
  write("ws/lake-manifest.json", '{"packages": []}\n')
  write("ws/src/Lib.lean", "/- a library /- nested -/ -/\nimport Lib.Deep -- why\nimport Std.Tactic.Do\ndef two := one + one\n")
  write("ws/src/Lib/Deep.lean", "def one := 1\n")
  write("ws/src/Other.lean", "def other := 1\n")
  write("version", `${VERSION}\n`)
  elaboration("exit 0\n")
  write("build.sh", "exit 0\n")
  writeLake(`#!/bin/sh
here='${dir}'
if [ "$1" = build ]; then echo build >> "$here/starts"; . "$here/build.sh"; fi
if [ "$3" = --version ]; then echo version >> "$here/starts"; cat "$here/version"; exit 0; fi
echo elaborate >> "$here/starts"
shift 2
. "$here/elaborate.sh"
`)
  chmodSync(join(dir, "lake"), 0o755)
  // The version is asked of the `lean` beside `lake` (T-P6-465); the stand-in answers for both.
  writeFileSync(join(dir, "lean"), `#!/bin/sh\nexec '${join(dir, "lake")}' env lean "$@"\n`)
  chmodSync(join(dir, "lean"), 0o755)
  savedEnv = {}
  setEnv("TSL_LAKE", join(dir, "lake"))
  setEnv("XDG_CACHE_HOME", join(dir, "cache"))
  for (const name of [LEAN_PROBE_CACHE_ENV, LEAN_PROBE_ENV, "GITHUB_ACTIONS", "TSL_CHECK_PROFILE"]) setEnv(name, undefined)
})
afterEach(() => {
  for (const [name, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete environment[name]
    else environment[name] = value
  }
  rmSync(dir, { recursive: true, force: true })
})

describe("a recorded probe", () => {
  it("answers the second time without a build or an elaboration, with the same result", async () => {
    elaboration('echo "$1:2:0: warning: careful"; echo "  and more"\nexit 0\n')
    const first = await run()
    expect(first).toEqual({ status: 0, output: "<Probe>/Probe.lean:2:0: warning: careful\n  and more\n" })
    expect(starts()).toEqual(["version", "build", "elaborate", "version"])
    expect(await run()).toEqual(first)
    expect(starts().slice(4)).toEqual(["version"])
  })

  it("answers in another worktree with the same content", async () => {
    await run()
    cpSync(ws, join(dir, "elsewhere"), { recursive: true })
    await run(TEXT, { workspace: join(dir, "elsewhere") })
    expect(elaborations()).toBe(1)
  })

  it("a refusal of the text is a result too (the negative controls)", async () => {
    elaboration('echo "$1:2:0: error: no"\nexit 1\n')
    const first = await run()
    expect(first).toEqual({ status: 1, output: "<Probe>/Probe.lean:2:0: error: no\n" })
    expect(await run()).toEqual(first)
    expect(elaborations()).toBe(1)
  })

  it("a file the probe cannot import changes nothing", async () => {
    await run()
    write("ws/src/Other.lean", "def other := 2\n")
    await run()
    expect(elaborations()).toBe(1)
  })
})

describe("one input changed on its own is a miss", () => {
  const rows: Record<string, () => { readonly text?: string; readonly options?: LeanOptions } | void> = {
    "the text": () => ({ text: `${TEXT}\n` }),
    "the text, at the same length": () => ({ text: TEXT.replace("two = 2", "two = 3") }),
    "the file name": () => ({ options: { name: "Probe2" } }),
    "the build targets": () => ({ options: { buildTargets: ["Lib", "Lib.Deep"] } }),
    "the build timeout": () => ({ options: { buildTimeoutMs: 50_001 } }),
    "the run timeout": () => ({ options: { runTimeoutMs: 40_001 } }),
    "lean-toolchain": () => write("ws/lean-toolchain", "leanprover/lean4:4.33.0\n"),
    "the version the compiler reports": () => write("version", `${VERSION.replace("0123456789ab", "ba9876543210")}\n`),
    "lakefile.toml": () => appendFileSync(join(ws, "lakefile.toml"), "# x\n"),
    "lake-manifest.json": () => write("ws/lake-manifest.json", '{"packages": [], "x": 1}\n'),
    "an imported file": () => appendFileSync(join(ws, "src/Lib.lean"), "\n"),
    "a file imported by an imported file": () => write("ws/src/Lib/Deep.lean", "def one := 2\n"),
    "a LEAN variable": () => setEnv("LEAN_NUM_THREADS", "1"),
    "a LAKE variable": () => setEnv("LAKE_NO_CACHE", "1"),
    "an ELAN variable": () => setEnv("ELAN_TOOLCHAIN", "leanprover/lean4:v4.34.0"),
    "a variable of the dynamic linker": () => setEnv("LD_LIBRARY_PATH", "/nonexistent"),
  }
  for (const [what, change] of Object.entries(rows)) {
    it(what, async () => {
      await run()
      await run()
      expect(elaborations()).toBe(1)
      const changed = change() ?? {}
      await run(changed.text ?? TEXT, changed.options)
      expect(elaborations()).toBe(2)
    })
  }

  it("the order of the variables is not an input", () => {
    expect(probeKey(request(), { LEAN_B: "1", LEAN_A: "2" })).toEqual(probeKey(request(), { LEAN_A: "2", LEAN_B: "1" }))
    expect(probeKey(request(), { LEAN_B: "1", LEAN_A: "2" })).not.toEqual(probeKey(request(), { LEAN_B: "2", LEAN_A: "1" }))
  })

  it("the code that renders the result", async () => {
    const names = harnessFiles().map((f) => f.slice(REPO.length + 1))
    // All of the port that the probe loads, and no more: a file on this list is an input of every test that asks Lean.
    expect(names).toEqual([
      ...["lean-probe.ts", "lean-probe-cache.ts"].map((f) => `packages/translate/test/support/${f}`),
      "scripts/lib/marks.mjs",
      "scripts/lib/file-time.mjs",
      ...["adapter.ts", "build-lock.ts", "diagnostics.ts", "discovery.ts", "lakefile.ts", "start.ts"].map((f) => `packages/cli/src/lean/${f}`),
    ])
    // `harnessFiles` reads the imports with one expression; TypeScript's parser gives the same files.
    const { loadedBy } = (await import(join(REPO, "scripts/lib/module-loads.mjs"))) as { loadedBy: (root: string, roots: readonly string[]) => ReadonlyMap<string, { readonly files: ReadonlySet<string> }> }
    const start = "packages/cli/src/lean/start.ts"
    expect(names.slice(4)).toEqual([...loadedBy(REPO, [start]).get(start)!.files].sort())
    write("harness.ts", "a")
    const key = () => probeKey(request(), {}, [join(dir, "harness.ts")])
    const before = key()
    expect(key()).toEqual(before)
    write("harness.ts", "b")
    expect(key()).not.toEqual(before)
    // and lean() keys on the real list
    expect(probeKey(request(), {})).toEqual(probeKey(request(), {}, harnessFiles()))
    expect(probeKey(request(), {})).not.toEqual(probeKey(request(), {}, []))
  })
})

describe("an unknown input is always a miss", () => {
  const rows: Record<string, { readonly why: RegExp; readonly text?: string; readonly options?: LeanOptions; readonly setup?: () => void }> = {
    "an import the build targets do not build": { why: /imports Other/, text: "import Lib\nimport Other\n" },
    "that import behind a nested comment": { why: /imports Other/, text: "import Lib /- /- -/ import -/ import Other\n" },
    "that import after a line comment": { why: /imports Other/, text: "import Lib -- the library\nimport Other\n" },
    "that import with modifiers": { why: /imports Other/, text: "module\nimport Lib\npublic meta import all Other\n" },
    "an import that is not a plain name": { why: /not a plain module name/, text: "import Lib\nimport «Other»\n" },
    "a missing module": { why: /Lib\.Gone has 0 sources/, setup: () => appendFileSync(join(ws, "src/Lib/Deep.lean"), ""), options: { buildTargets: ["Lib", "Lib.Gone"] } },
    "a toolchain name as a build target": { why: /Std has 0 sources/, options: { buildTargets: ["Lib", "Std"] } },
    "an executable as a build target": { why: /tool has 0 sources/, options: { buildTargets: ["Lib", "tool"] } },
    "a module with two sources": { why: /Lib\.Deep has 2 sources/, setup: () => { mkdirSync(join(ws, "Lib")); write("ws/Lib/Deep.lean", "def one := 1\n") } },
    "a text that runs code": { why: /the probe can run code.*#eval/, text: "import Lib\n#eval IO.monoMsNow\n" },
    "a text that reads a file": { why: /the probe can run code.*include_str/, text: 'import Lib\ndef s := include_str "x.txt"\n' },
    "a text that defines an elaborator": { why: /the probe can run code.*elab/, text: 'import Lib\nelab "x" : command => pure ()\n' },
    "a text that names a foreign function": { why: /the probe can run code.*extern/, text: 'import Lib\n@[inline, extern "f"] opaque f : Nat → Nat\n' },
    "an imported file that reads a file": { why: /Lib\.Deep can run code.*include_str/, setup: () => write("ws/src/Lib/Deep.lean", 'def s := include_str "x.txt"\n') },
    "a text that asks the solver": { why: /the probe asks a solver that has a time limit \(bv_decide\)/, text: "import Lib\nexample (a b : BitVec 10) : a * b = b * a := by bv_decide\n" },
    "an imported file that asks the solver": { why: /Lib\.Deep asks a solver that has a time limit \(bv_check\)/, setup: () => write("ws/src/Lib/Deep.lean", 'theorem t (a : BitVec 1) : a = a := by bv_check "x.lrat"\n') },
    "a lakefile.lean": { why: /lakefile\.lean/, setup: () => write("ws/lakefile.lean", "") },
    "a required package": { why: /requires packages/, setup: () => appendFileSync(join(ws, "lakefile.toml"), '\n[[require]]\nname = "x"\npath = "../x"\n') },
    "options in the lakefile": { why: /passes options/, setup: () => appendFileSync(join(ws, "lakefile.toml"), '\n[[lean_lib]]\nname = "L"\nmoreLeanArgs = ["-DmaxRecDepth=1"]\n') },
    "no lakefile.toml": { why: /ENOENT/, setup: () => rmSync(join(ws, "lakefile.toml")) },
    "no lean-toolchain": { why: /no lean-toolchain/, setup: () => rmSync(join(ws, "lean-toolchain")) },
    "a compiler that does not say its version": { why: /does not report a version/, setup: () => write("version", "error: no toolchain\n") },
  }
  for (const [what, { why, text = TEXT, options = {}, setup }] of Object.entries(rows)) {
    it(what, async () => {
      setup?.()
      const version = readFileSync(join(dir, "version"), "utf8").trim()
      expect(probeKey(request({ text, version, ...options }), {})).toEqual({ uncached: expect.stringMatching(why) })
      await run(text, options)
      await run(text, options)
      expect(elaborations()).toBe(2)
      expect(entries()).toEqual([])
    })
  }
})

it("every way to run code while a text elaborates gives up the key", () => {
  const ways = [
    "#eval 1", "#eval! 1", "#time example := 1", "set_option profiler true", "set_option trace.profiler true", 'include_bytes "x"', "run_cmd x", "run_elab x", "run_meta x", "run_tac x", "by_elab x",
    "initialize x", "builtin_initialize x", "elab_rules : term", "simproc x (y) := z", "dsimproc_decl x (y) := z", "@[command_elab x]", "@[term_elab x]", '@[extern "f"]', 'attribute [extern "f"] f', 'attribute [inline, extern "f"] f', "open Lean Elab", "open Lean Meta",
    "x : CommandElabM Unit", "x : TermElabM Unit", "x : TacticM Unit", "x : MetaM Unit", "x : CoreM Unit", "x : SimpM Unit", "unsafeIO x", "unsafeBaseIO x", "unsafeEIO x",
  ]
  for (const way of ways) expect([way, probeKey(request({ text: `${TEXT}${way}\n` }), {})]).toEqual([way, { uncached: expect.stringContaining("the probe can run code") }])
  // What the emitted code says in passing is none of them.
  for (const text of ["-- extern signatures for a.ts", "failModel .unsafeNumber", "-- elaborated as written"]) expect(probeKey(request({ text: `${TEXT}${text}\n` }), {})).toHaveProperty("key")
})

it("every tactic that asks the solver gives up the key", () => {
  for (const tactic of ["bv_decide", "bv_decide?", "bv_decide (timeout := 60)", 'bv_check "x.lrat"', "grind => bv_decide"]) {
    expect([tactic, probeKey(request({ text: `${TEXT}example : True := by ${tactic}\n` }), {})]).toEqual([tactic, { uncached: expect.stringContaining("the probe asks a solver") }])
  }
  // These two do not.
  for (const tactic of ["bv_normalize", "bv_omega"]) expect(probeKey(request({ text: `${TEXT}example : True := by ${tactic}\n` }), {})).toHaveProperty("key")
})

describe("values that a run prints", () => {
  it("are printed by commands that are written here: the text itself has none, and the result is recorded", async () => {
    elaboration('cat "$1" > "$here/elaborated"; sed -n "s/.*String := //p" "$1"\n')
    const prints = ['"a"', "f 1"]
    const first = await run(TEXT, { prints })
    expect(first.output.split("\n").filter((line) => line !== "")).toEqual(prints)
    expect(readFileSync(join(dir, "elaborated"), "utf8")).toBe(`${TEXT}\n${printsText(prints)}`)
    expect(await run(TEXT, { prints })).toEqual(first)
    expect(elaborations()).toBe(1)
  })

  it("are inputs: another term, another order, or none is a miss", () => {
    const keys = [["a", "b"], ["b", "a"], ["a"], []].map((prints) => keyOf({ prints }))
    expect(new Set(keys).size).toBe(4)
    expect(keyOf()).toBe(keys.at(-1))
  })

  it("a term is one line, so it cannot bring a command of its own on the next", () => {
    for (const term of ['"a"\n#eval 1', '"a"\r#eval 1']) expect(() => printsText([term])).toThrow("one line")
    expect(printsText(["x"])).toBe("def tslProbePrint_0 : _root_.String := x\n#eval (_root_.IO.println (α := _root_.String) _root_.tslProbePrint_0 : _root_.IO _root_.Unit)\n")
  })

  // Each way to read the world, or to give another value the next time, from a text or a term with prints.
  const ways: Record<string, string> = {
    "a second #eval": "#eval IO.monoMsNow",
    "a #eval in a string": '"#eval 1"',
    "a macro that writes the command": "macro_rules | `(command| #print $x) => `(command| #check $x)",
    "a macro for the command that prints": 'macro "x" : term => `(1)',
    "a notation in the place of a name": 'notation "f" => 1',
    "a syntax of its own": 'syntax "x" : term',
    "a notation between two strings": 'def s := "a "notation" b" => 1',
    "a notation after a raw string": String.raw`def s := r"\" notation "f" => 1`,
    "a notation after a character": `def c := '"' notation "f" => 1`,
    "a notation after a nested comment": '/- /- -/ " -/ notation "f" => 1 -- "',
    "a macro after a quotation mark in the braces of a string": `def a : String := s!"{'"'}"\nmacro "zz" : term => \`("hidden") -- "`,
    "a macro after a guillemet in the braces of a string": 'def a := s!"{"«"}"\nmacro "zz" : term => `(1) -- »',
    "a macro after a comment mark in the braces of a string": 'def a := s!"{"/-"}"\nmacro "zz" : term => `(1) -- -/',
    "a macro after such a string that a word with a space takes": `def a := println! "{'"'}"\nmacro "zz" : term => \`(1) -- "`,
    "a macro after the braces of a message": `def a := throwError "{'"'}"\nmacro "zz" : term => \`(1) -- "`,
    "code of another language, given later": 'attribute [extern "f"] f',
    "the world handed over by hand": "def f := System.FilePath.isDir p w",
    "an action by its own type": "def f : EST Unit s Nat := g",
    "a string without an end": 'def s := "a',
    "an action inside a string": 'def s := s!"{IO.monoMsNow}"',
    "an action that reads the clock": "def now := IO.monoMsNow",
    "an action that reads a file": 'def file := IO.FS.readFile "x"',
    "another way to run an action": "instance : MonadEval M N := x",
    "an unsafe definition": "unsafe def f := 1",
    "an unsafe term": "def f := unsafe g",
    "code in the place of a definition": "@[implemented_by g] def f := 1",
    "that code, given later": "attribute [implemented_by g] f",
    "a time printed behind a pure type": 'def f := timeit "x" fun _ => 1',
    "a wait behind a pure type": "def f := dbgSleep 1 fun _ => 1",
    "an address behind a pure type": "def f := withPtrAddr x k h",
  }
  it.each(Object.entries(ways))("give up the key with %s", (_, code) => {
    const uncached = { uncached: expect.any(String) }
    expect(probeKey(request({ text: `${TEXT}${code}\n`, prints: ["f"] }), {}), "in the text").toEqual(uncached)
    if (!code.includes("\n")) expect(probeKey(request({ prints: ["f", code] }), {}), "in a term").toEqual(uncached)
  })
  it.each(["@[implemented_by g] def f := 1", "attribute [implemented_by g] f", "unsafe def f := 1", 'def f := timeit "x" fun _ => 1', "def f := dbgTraceVal 1"])("give up the key when an imported file has `%s`", (code) => {
    appendFileSync(join(ws, "src/Lib/Deep.lean"), `${code}\n`)
    expect(keyOf()).toMatch(/^[0-9a-f]{64}$/)
    expect(probeKey(request({ prints: ["f"] }), {})).toEqual({ uncached: expect.stringMatching(/Lib\.Deep can hide an effect/) })
  })
  it("keep the key where such a word is part of another, or only said in a library file", () => {
    for (const text of ["failModel .unsafeNumber", "-- no `implemented_by` here", "def prefixOf := 1", "structure S where\n  «notation» : Nat", 'def names := ["notation", "a \\" macro"]', 'def s := s!"{x} is one"', 'def j := f (TsLean.JsString.ofUtf16 "{\\"a\\": \\"a macro\\"}")', "-- a macro, don't", "def f' := 'a' -- syntax"]) expect(probeKey(request({ text: `${TEXT}${text}\n`, prints: ["f"] }), {}), text).toHaveProperty("key")
    appendFileSync(join(ws, "src/Lib/Deep.lean"), "/-- An unsafe integer fails, by a macro of `IO`; no `implemented_by`. -/\ndef two := 2\n")
    expect(probeKey(request({ prints: ["f"] }), {})).toHaveProperty("key")
  })
})

describe("only a verdict on the text is recorded", () => {
  it("a timeout is not", async () => {
    elaboration("sleep 30\n")
    await expect(run(TEXT, { runTimeoutMs: 3000 })).rejects.toThrow(LeanToolchainTimeout)
    expect(elaborations()).toBe(1)
    expect(entries()).toEqual([])
  })

  // A negative control that asks for "not 0" would pass on a status here, without a word from Lean (T-P6-415).
  it.each([
    ["a signal to lake", "echo 'before the end'\nkill -9 $$\n", 9],
    ["a signal to the lean that lake runs", "echo 'before the end'\nsh -c 'kill -9 $$'\nexit $?\n", 9],
    ["a crash code", 'echo "before the end"\nexit 134\n', 6],
  ])("%s is not: the probe throws, with what was printed before", async (_, script, signal) => {
    elaboration(script)
    const error = await run().then(() => null, (e: unknown) => e as Error)
    expect(error).toBeInstanceOf(LeanToolchainError)
    expect(error!.message).toContain(`ended by signal ${signal} `)
    expect(error!.message).toContain("before the end")
    expect(entries()).toEqual([])
  })

  it("a failure to start is not", async () => {
    write("build.sh", `echo '#!/nonexistent/interpreter' > '${join(dir, "lake")}'\nexit 0\n`)
    await expect(run()).rejects.toThrow(LeanToolchainError)
    expect(entries()).toEqual([])
  })

  it("a compiler that cannot say its version leaves the run as it was", async () => {
    writeLake(readFileSync(join(dir, "lake"), "utf8").replace("exit 0; fi\necho elaborate", "exit 3; fi\necho elaborate"))
    expect((await run()).status).toBe(0)
    expect(starts()).toEqual(["version", "build", "elaborate"])
    expect(entries()).toEqual([])
  })

  it("a failed build is not, and still fails the test", async () => {
    write("build.sh", 'echo "error: Lib.lean:1:0: broken"\nexit 1\n')
    await expect(run()).rejects.toThrow(/broken/)
    expect(elaborations()).toBe(0)
    expect(entries()).toEqual([])
  })

  const rows: Record<string, string> = {
    "an exit 1 without an error in the probe": "exit 1\n",
    "an error in another file": 'echo "src/Lib.lean:2:0: error: no"\nexit 1\n',
    "an error with no place": 'echo "$1:2:0: error: no"\necho "error: something else"\nexit 1\n',
    "a text with the worktree's path": 'echo "$1:2:0: warning: in $PWD/x"\nexit 0\n',
  }
  // One alternative of the two patterns each: the words of Lean 4.34.0, cut so that no other alternative matches.
  const located = (message: string): string => `echo "$1:2:0: error: ${message}"\nexit 1\n`
  const printed = (line: string): string => `echo "${line}"\nexit 0\n`
  Object.assign(rows, {
    "a missing build product": located("object file 'Lib.ir' of module Lib does not exist"),
    "an incompatible build product": located("the header of 'Lib.olean' is not this compiler's"),
    "a library that is not there": located("unknown module prefix 'Lib'"),
    "a build product that cannot be read": located("failed to read file 'Lib.ir'"),
    "a build product that cannot be opened": located("failed to open file 'Lib.ir'"),
    "a panic that exits 0": printed("PANIC at f Lib:1:0: unreachable"),
    "an uncaught exception": printed("uncaught exception: no"),
    "a stack overflow": printed("Stack overflow detected. Aborting."),
    "an exhausted memory": printed("out of memory"),
    "a full disk": printed("no space left on device"),
    "a failed allocation": printed("GNU MP: Cannot allocate memory (size=8)"),
    "a solver out of time": located("The SAT solver timed out while solving the problem."),
    "a kernel out of stack": located("(kernel) deep recursion detected, use maxRecDepth"),
    "an elaborator out of stack": located("deep recursion was detected at 'whnf' (potential solution: increase stack space in your system)"),
    "a kernel over its memory": located("(kernel) excessive memory consumption detected"),
  })
  for (const [what, script] of Object.entries(rows)) {
    it(`${what} is not`, async () => {
      elaboration(script)
      await run()
      await run()
      expect(elaborations()).toBe(2)
      expect(entries()).toEqual([])
    })
  }

  // One text was answered four times and refused once, 7,000 heartbeats below the limit (T-P6-763).
  const LIMITS = ["(deterministic) timeout at whnf, maximum number of heartbeats (200000) has been reached", "maximum recursion depth has been reached"]
  it.each(LIMITS)("a limit that Lean counts is not, for a test that does not expect it: %s", async (message) => {
    elaboration(located(message))
    expect((await run()).output).toContain(message)
    expect(entries()).toEqual([])
    elaboration("exit 0\n")
    expect((await run()).status).toBe(0)
    expect(elaborations()).toBe(2)
    // The answer is a verdict now, and is kept.
    expect((await run()).status).toBe(0)
    expect(elaborations()).toBe(2)
  })

  it.each(LIMITS)("a limit that the test expects is, and answers no test that does not expect it: %s", async (message) => {
    elaboration(located(message))
    expect(await run(TEXT, { limit: true })).toEqual(await run(TEXT, { limit: true }))
    expect(elaborations()).toBe(1)
    elaboration("exit 0\n")
    expect((await run()).status).toBe(0)
    expect(elaborations()).toBe(2)
  })

  it.each(LIMITS)("a run that uses no answer does not turn the store off at a limit: %s", async (message) => {
    elaboration("exit 0\n")
    await run()
    setEnv(LEAN_PROBE_CACHE_ENV, "again")
    elaboration(located(message))
    expect((await run()).output).toContain(message)
    setEnv(LEAN_PROBE_CACHE_ENV, undefined)
    elaboration("exit 0\n")
    expect((await run()).status).toBe(0)
    expect(elaborations()).toBe(3)
  })

  it("a source edited while Lean runs is not: the result belongs to neither content", async () => {
    elaboration(`echo "" >> '${join(ws, "src/Lib/Deep.lean")}'\nexit 0\n`)
    await run()
    expect(entries()).toEqual([])
  })
})

describe("the entries", () => {
  const damages: Record<string, (text: string) => string> = {
    "cut short": (t) => t.slice(0, -5),
    empty: () => "",
    "another status": (t) => t.replace('"status":1', '"status":0'),
    "another output": (t) => t.replace(": error: no", ": error: yes"),
    "no output": (t) => t.replace(/"output":"[^"]*",/, ""),
    "not an object": () => "null",
  }
  const result = (text: string) => ({ ...(JSON.parse(text) as Record<string, unknown>), startedAt: 0, sum: "" })
  for (const [what, damage] of Object.entries(damages)) {
    it(`a damaged entry is a miss, and is replaced: ${what}`, async () => {
      elaboration('echo "$1:2:0: error: no"\nexit 1\n')
      const first = await run()
      const [entry] = entries()
      const good = readFileSync(entry!, "utf8")
      expect(damage(good)).not.toBe(good)
      writeFileSync(entry!, damage(good))
      expect(await run()).toEqual(first)
      expect(elaborations()).toBe(2)
      expect(result(readFileSync(entry!, "utf8"))).toEqual(result(good))
    })
  }

  it("an entry copied to another key is a miss", () => {
    record(cacheDir(), "a", { status: 0, output: "" }, 1)
    cpSync(join(cacheDir(), "a.json"), join(cacheDir(), "b.json"))
    expect(readRecorded(cacheDir(), "a")).toEqual({ status: 0, output: "" })
    expect(readRecorded(cacheDir(), "b")).toBeNull()
  })

  it("two writers at once: a reader sees a whole entry of one of them, never a damaged one", { timeout: 60_000 }, async () => {
    const module = join(import.meta.dirname, "support/lean-probe-cache.ts")
    const writer = (mark: string) => {
      const program = `const { record } = await import(${JSON.stringify(module)}); for (let i = 0; i < 400; i++) record(${JSON.stringify(cacheDir())}, "k", { status: 0, output: ${JSON.stringify(mark)}.repeat(200000) }, 1)`
      const child = spawn(process.execPath, ["--experimental-strip-types", "--no-warnings", "--input-type=module", "-e", program], { cwd: REPO, stdio: ["pipe", "pipe", "pipe"] }) as unknown as { on(event: "exit", listener: (code: number | null) => void): void }
      return new Promise<number | null>((done) => child.on("exit", done))
    }
    let running = true
    const both = Promise.all([writer("a"), writer("b")]).finally(() => { running = false })
    let reads = 0
    while (running) {
      if (exists(join(cacheDir(), "k.json"))) {
        const seen = readRecorded(cacheDir(), "k")
        expect(seen === null ? "damaged" : [seen.output.length, new Set(seen.output).size]).toEqual([200000, 1])
        reads += 1
      }
      await new Promise((next) => setTimeout(next, 0))
    }
    expect(await both).toEqual([0, 0])
    expect(reads).toBeGreaterThan(0)
    expect(readdirSync(cacheDir())).toEqual(["k.json"])
  })

  it("both limits hold after a sweep, and the least recently used entries go first", () => {
    const old = (key: string, second: number) => utimesSync(join(cacheDir(), `${key}.json`), new Date(second * 1000), new Date(second * 1000))
    const none = { entries: 100, bytes: 1_000_000, sweepEvery: 1 }
    const fill = () => ["a", "b", "c"].forEach((key, i) => { record(cacheDir(), key, { status: 0, output: "x".repeat(1000) }, 1, none); old(key, i + 1) })
    fill()
    expect(readRecorded(cacheDir(), "a")).not.toBeNull() // now the most recently used
    record(cacheDir(), "d", { status: 0, output: "" }, 1, { ...none, entries: 3 })
    expect(readdirSync(cacheDir()).sort()).toEqual(["a.json", "c.json", "d.json"])
    fill()
    record(cacheDir(), "e", { status: 0, output: "x".repeat(1000) }, 1, { ...none, bytes: 2500 })
    expect(readdirSync(cacheDir()).filter((f) => ["a.json", "b.json", "c.json"].includes(f))).not.toContain("a.json")
    expect(readdirSync(cacheDir())).toContain("e.json")
    expect(readdirSync(cacheDir()).length).toBeLessThan(4)
  })

  /** The clock of a lone record run (`scripts/lib/test-record-clock.mjs`): only `Date` moves. */
  const ahead = async <T>(work: () => Promise<T>): Promise<T> => {
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 1000 * 86_400_000 })
    try {
      return await work()
    } finally {
      vi.useRealTimers()
    }
  }
  /** The time of the machine, also when these rows run alone and `Date` is moved already. */
  const now = (): number => performance.timeOrigin + performance.now()
  const begun = (entry: string): number => (JSON.parse(readFileSync(entry, "utf8")) as { readonly startedAt: number }).startedAt

  it("an answer that is made or used under a moved date has the time of the machine, and a mark ends it (T-P6-763)", async () => {
    await ahead(run)
    const [entry] = entries()
    expect(Math.abs(begun(entry!) - now())).toBeLessThan(600_000)
    utimesSync(entry!, new Date(0), new Date(0))
    await ahead(run)
    expect(elaborations()).toBe(1)
    expect(Math.abs(statSync(entry!, { throwIfNoEntry: false })!.mtimeMs - now())).toBeLessThan(600_000)
    // The mark of a run that was ended, made under the right date and under the moved one: both end what was there, and nothing that comes later.
    for (const [starts, marked] of [[2, async (work: () => Promise<unknown>) => work()], [3, ahead]] as const) {
      await marked(async () => markRecorded(cacheDir(), entry!.slice(cacheDir().length + 1, -".json".length)))
      await new Promise((next) => setTimeout(next, 20)) // more than one tick of the kernel's clock
      await run()
      await run()
      expect(elaborations()).toBe(starts)
    }
  })

  it("an answer that says that it began after its file was made does not count, and is made anew", async () => {
    await run()
    const [entry] = entries()
    const key = entry!.slice(cacheDir().length + 1, -".json".length)
    record(cacheDir(), key, { status: 0, output: "of a moved clock" }, Date.now() + 1000 * 86_400_000)
    expect(readRecorded(cacheDir(), key)).toBeNull()
    expect((await run()).output).toBe("")
    expect(elaborations()).toBe(2)
    expect(Math.abs(begun(entry!) - now())).toBeLessThan(600_000)
  })

  it("a last use in the future is no use later than the kernel saw it", async () => {
    const limits = { entries: 100, bytes: 1_000_000, sweepEvery: 1 }
    record(cacheDir(), "future", { status: 0, output: "" }, 1, limits)
    utimesSync(join(cacheDir(), "future.json"), new Date(Date.now() + 1e11), new Date(Date.now() + 1e11))
    await new Promise((next) => setTimeout(next, 20))
    for (const key of ["a", "b"]) record(cacheDir(), key, { status: 0, output: "" }, 1, { ...limits, entries: 2 })
    expect(entries().map((entry) => entry.slice(cacheDir().length + 1)).filter((name) => name.endsWith(".json")).sort()).toEqual(["a.json", "b.json"])
  })

  it("a process sweeps at its first write: most write fewer entries than lie between two sweeps", async () => {
    const limits = { entries: 1, bytes: 1_000_000, sweepEvery: 1000 }
    const fresh = async () => { vi.resetModules(); return (await import("./support/lean-probe-cache.ts")).record }
    for (const key of ["a", "b"]) (await fresh())(cacheDir(), key, { status: 0, output: "" }, 1, limits)
    expect(entries()).toHaveLength(1)
    // and not at each of the next ones
    const again = await fresh()
    for (const key of ["c", "d", "e"]) again(cacheDir(), key, { status: 0, output: "" }, 1, limits)
    expect(entries()).toHaveLength(3)
  })

  it("a directory that cannot be written keeps nothing and fails nothing", async () => {
    write("cache", "a file")
    expect((await run()).status).toBe(0)
    expect((await run()).status).toBe(0)
    expect(elaborations()).toBe(2)
  })
})

describe("a run that asks again (T-P6-589)", () => {
  const again = async <T>(work: () => Promise<T>): Promise<T> => {
    setEnv(LEAN_PROBE_CACHE_ENV, "again")
    try {
      return await work()
    } finally {
      setEnv(LEAN_PROBE_CACHE_ENV, undefined)
    }
  }
  const off = (): string => join(cacheDir(), "OFF")

  it("runs Lean, and the answer that Lean gives again counts from this run on", async () => {
    await run()
    const [entry] = entries()
    const startedAt = (): number => (JSON.parse(readFileSync(entry!, "utf8")) as { readonly startedAt: number }).startedAt
    const first = startedAt()
    expect(await again(run)).toEqual({ status: 0, output: "" })
    expect(elaborations()).toBe(2)
    expect(startedAt()).toBeGreaterThan(first)
    await run()
    expect(elaborations()).toBe(2)
  })

  it("another status with the same output is another answer", async () => {
    elaboration('echo "$1:2:0: error: no"\nexit 0\n')
    await run()
    elaboration('echo "$1:2:0: error: no"\nexit 1\n')
    await expect(again(run)).rejects.toThrow("A KEPT ANSWER OF LEAN WAS WRONG")
  })

  it("the size bound never drops the note that a wrong answer leaves", () => {
    mkdirSync(cacheDir(), { recursive: true })
    writeFileSync(off(), "{}")
    for (const key of ["a", "b"]) record(cacheDir(), key, { status: 0, output: "" }, 1, { entries: 0, bytes: 0, sweepEvery: 1 })
    expect(entries().map((entry) => entry.slice(cacheDir().length + 1))).toEqual(["OFF"])
  })

  it("leaves no mark where the answer is no verdict and nothing was kept", async () => {
    elaboration('echo "$1:1:0: error: object file is missing"\nexit 1\n')
    await again(run)
    expect(entries().filter((entry) => entry.endsWith(".json"))).toEqual([])
    expect(readdirSync(join(cacheDir(), "marks"))).toEqual([])
  })

  it("keeps an answer that was not there", async () => {
    await again(run)
    await run()
    expect(elaborations()).toBe(1)
  })

  it.each([["another output", 'echo "$1:2:0: warning: careful"\nexit 0\n'], ["another status", 'echo "$1:2:0: error: no"\nexit 1\n']])("with %s it is red and names it, and no answer is taken any more", async (_, script) => {
    await run()
    await run("import Lib\n#guard two = 1 + 1\n")
    elaboration(script)
    await expect(again(run)).rejects.toThrow(/^A KEPT ANSWER OF LEAN WAS WRONG: the kept answer [0-9a-f]{64} of Lean to Probe was exit 0, "", now it is exit [01], "<Probe>/)
    expect(readFileSync(off(), "utf8")).toContain("the kept answer")
    expect(probeCacheDirectory()).toBeNull()
    await run("import Lib\n#guard two = 1 + 1\n")
    expect(elaborations(), "of another text too").toBe(4)
    rmSync(off(), {})
    await run()
    expect(elaborations(), "the wrong one never counts again").toBe(5)
  })

  it.each([["no verdict", 'echo "$1:1:0: error: object file is missing"\nexit 1\n'], ["an end by a signal", "kill -s KILL $$\n"]])("after %s the kept answer does not count", async (_, script) => {
    await run()
    elaboration(script)
    await again(run).catch(() => null)
    expect(exists(off())).toBe(false)
    elaboration("exit 0\n")
    await run()
    expect(elaborations()).toBe(3)
  })

  it.each(["SIGTERM", "SIGKILL"] as const)("nor after %s ended the process that asked", async (signal) => {
    await run()
    const probe = join(import.meta.dirname, "support/lean-probe-cache.ts")
    // What `lean()` does before Lean runs; it needs vitest around it, which would be the process that is ended.
    const program = `const { markRecorded } = await import(${JSON.stringify(probe)}); markRecorded(${JSON.stringify(cacheDir())}, ${JSON.stringify(entries().map((f) => f.slice(cacheDir().length + 1, -5))[0])}); console.log("marked"); setTimeout(() => {}, 60000)`
    const child = spawn(process.execPath, ["--experimental-strip-types", "--no-warnings", "--input-type=module", "-e", program], { cwd: REPO, stdio: ["pipe", "pipe", "pipe"] }) as unknown as { on(event: "exit", listener: () => void): void; kill(signal: string): void; readonly stdout: { on(event: "data", listener: () => void): void } }
    const ended = new Promise<void>((done) => child.on("exit", done))
    await new Promise<void>((done) => child.stdout.on("data", done))
    child.kill(signal)
    await ended
    elaboration("exit 0\n")
    await run()
    expect(elaborations()).toBe(2)
  })

  it("the mark is there while Lean runs, and an answer whose run began before it does not count", async () => {
    await run()
    const key = keyOf()
    elaboration(`ls '${join(cacheDir(), "marks")}' > '${dir}/marks'\nexit 0\n`)
    await again(run)
    expect(readFileSync(join(dir, "marks"), "utf8")).toMatch(/^[0-9a-f]{64}\.\d+\.\S+\n$/)
    const before = Math.floor(timeNow()) - 1
    const unmark = markRecorded(cacheDir(), key)
    record(cacheDir(), key, { status: 0, output: "" }, before)
    expect(readRecorded(cacheDir(), key)).toBeNull()
    unmark()
    expect(readRecorded(cacheDir(), key)).toEqual({ status: 0, output: "" })
  })

  it("a directory that cannot be written stops nothing", async () => {
    write("cache", "a file")
    expect((await again(run)).status).toBe(0)
  })
})

describe("the switch", () => {
  for (const [name, value] of [[LEAN_PROBE_CACHE_ENV, "off"], ["GITHUB_ACTIONS", "true"], ["TSL_CHECK_PROFILE", "local"]] as const) {
    it(`${name}=${value}: a recorded result is not read, and none is written`, async () => {
      await run()
      setEnv(name, value)
      await run()
      expect(elaborations()).toBe(2)
      await run("import Lib\n")
      expect(entries()).toHaveLength(1)
    })
  }

  it("the ci profile keeps it on: agents' full checks use it", () => {
    expect(probeCacheDirectory({ TSL_CHECK_PROFILE: "ci", HOME: "/h" })).toBe("/h/.cache/tslean/lean-probe")
  })

  it("any other value is an error, before Lean starts", async () => {
    setEnv(LEAN_PROBE_CACHE_ENV, "of")
    await expect(run()).rejects.toThrow(`${LEAN_PROBE_CACHE_ENV} must be "off", "again" or unset, got "of"`)
    expect(starts()).toEqual([])
  })

  it("the directory follows XDG_CACHE_HOME when it is absolute, else HOME; with neither there is no cache", () => {
    expect(probeCacheDirectory({ XDG_CACHE_HOME: "/x", HOME: "/h" })).toBe("/x/tslean/lean-probe")
    expect(probeCacheDirectory({ XDG_CACHE_HOME: "x", HOME: "/h" })).toBe("/h/.cache/tslean/lean-probe")
    expect(probeCacheDirectory({})).toBeNull()
  })

  it("TSL_LEAN_PROBE is judged before the cache: a mutation run never passes on a recording", async () => {
    await run()
    setEnv(LEAN_PROBE_ENV, "skp")
    await expect(run()).rejects.toThrow(LEAN_PROBE_ENV)
  })
})

describe("this repository", () => {
  const real = (text: string, buildTargets: string[]) => probeKey({ ...request({ text }), workspace: REPO, buildTargets }, {})

  it("a usual probe has a key: a library file that can run code while it elaborates would turn the cache off for all of them", () => {
    expect(real(`${HEADER([])}\n`, ["TsLean"])).toEqual({ key: expect.stringMatching(/^[0-9a-f]{64}$/) })
  })

  it("a probe over the corpus has one only when it builds what it imports", () => {
    const text = "import TsLeanCorpus.Apps.PermissionProvenance\n"
    expect(real(text, ["TsLeanCorpus.Apps.PermissionProvenance"])).toHaveProperty("key")
    expect(real(text, ["TsLean"])).toHaveProperty("uncached")
  })

  it("the fixture's key is stable, and is the content's alone", () => {
    expect(keyOf()).toBe(keyOf())
    cpSync(ws, join(dir, "copy"), { recursive: true })
    expect(keyOf({ workspace: join(dir, "copy") })).toBe(keyOf())
  })
})
