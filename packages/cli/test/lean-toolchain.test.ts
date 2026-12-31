import { execFileSync } from "node:child_process"
import { lstatSync, mkdirSync, readFileSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { pathToFileURL } from "node:url"
import { dirname, join, resolve } from "node:path"
import { afterAll, describe, expect, it, onTestFinished, vi } from "vitest"
import { LeanToolchainError, LeanToolchainMismatch, LeanToolchainMissing, checkToolchainVersion, parseLeanDiagnostics, processToolchain, resolveLake, toolchainHint, toolchainVersion } from "../src/lean/index.ts"
import { boundedToolchain } from "../src/lean/start.ts"
import type { LeanToolchain } from "../src/lean/index.ts"
import { withLean } from "./support/fake-lake.ts"

/* T-PIPE-01: the Lean toolchain module at its interface. No Lean is needed:
 * the fake `lake` executables are temp shell scripts. */

const REPO = resolve(import.meta.dirname, "../../..")
const CLI = join(REPO, "packages/cli/src/main.ts")
const SEAM = join(REPO, "scripts/check-lean-seam.mjs")
const PROC = (globalThis as unknown as { readonly process: { readonly execPath: string; readonly platform: string } }).process
const ELAN = [".elan", "bin"]

const existsSync = (path: string): boolean => {
  try {
    lstatSync(path)
    return true
  } catch {
    return false
  }
}

const scratch: string[] = []
const temp = (): string => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-lean-test-"))
  scratch.push(dir)
  return dir
}
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})
const exe = (path: string, body: string): string => {
  mkdirSync(join(path, ".."), { recursive: true })
  writeFileSync(path, `#!/bin/sh\n${body}\n`)
  execFileSync("chmod", ["755", path])
  return path
}

describe("resolveLake", () => {
  it("TSL_LAKE wins when it exists", () => {
    const dir = temp()
    const lake = exe(join(dir, "mylake"), "exit 0")
    const home = temp()
    exe(join(home, ...ELAN, "lake"), "exit 0")
    expect(resolveLake({ TSL_LAKE: lake, HOME: home })).toEqual({ path: lake, source: "TSL_LAKE" })
  })
  it("TSL_LAKE set but missing throws and never falls through", () => {
    const home = temp()
    exe(join(home, ...ELAN, "lake"), "exit 0")
    let thrown: unknown
    try {
      resolveLake({ TSL_LAKE: "/nonexistent/lake", HOME: home })
    } catch (e) {
      thrown = e
    }
    expect(thrown).toBeInstanceOf(LeanToolchainMissing)
    expect((thrown as LeanToolchainMissing).tried).toHaveLength(1)
    expect((thrown as LeanToolchainMissing).message).toContain("/nonexistent/lake")
  })
  it("ELAN_HOME, then HOME, then PATH", () => {
    const elan = temp()
    const lakeElan = exe(join(elan, "bin", "lake"), "exit 0")
    const home = temp()
    const lakeHome = exe(join(home, ...ELAN, "lake"), "exit 0")
    const bin = temp()
    const lakePath = exe(join(bin, "lake"), "exit 0")
    expect(resolveLake({ ELAN_HOME: elan, HOME: home, PATH: bin })).toEqual({ path: lakeElan, source: "ELAN_HOME" })
    expect(resolveLake({ ELAN_HOME: join(elan, "nope"), HOME: home, PATH: bin })).toEqual({ path: lakeHome, source: "HOME" })
    expect(resolveLake({ HOME: temp(), PATH: bin })).toEqual({ path: lakePath, source: "PATH" })
  })
  it("PATH with two entries: the first directory holding an executable lake", () => {
    const empty = temp()
    const bin = temp()
    const lake = exe(join(bin, "lake"), "exit 0")
    expect(resolveLake({ PATH: `${empty}:${bin}` })).toEqual({ path: lake, source: "PATH" })
  })
  it("a directory or a non-executable file named lake is not a lake", () => {
    const bin = temp()
    mkdirSync(join(bin, "lake"))
    expect(() => resolveLake({ PATH: bin })).toThrow(LeanToolchainMissing)
    const plain = temp()
    writeFileSync(join(plain, "lake"), "x")
    expect(() => resolveLake({ PATH: plain })).toThrow(LeanToolchainMissing)
  })
  it("nothing at all: every place tried, in order, and the hint", () => {
    let thrown: LeanToolchainMissing | undefined
    try {
      resolveLake({})
    } catch (e) {
      thrown = e as LeanToolchainMissing
    }
    expect(thrown).toBeInstanceOf(LeanToolchainMissing)
    expect(thrown!.tried).toHaveLength(4)
    expect(thrown!.tried[0]).toContain("TSL_LAKE")
    expect(thrown!.tried[1]).toContain("ELAN_HOME")
    expect(thrown!.tried[2]).toContain("HOME")
    expect(thrown!.tried[3]).toContain("PATH")
    expect(toolchainHint(thrown!)).toContain("install elan")
    expect(toolchainHint(thrown!)).toContain("set TSL_LAKE")
  })
})

describe("toolchainVersion", () => {
  it.each([
    ["leanprover/lean4:4.34.0", "4.34.0"],
    ["leanprover/lean4:v4.34.0\n", "4.34.0"],
    ["leanprover/lean4:v4.34.0-rc1", "4.34.0-rc1"],
  ])("%s", (text, version) => {
    expect(toolchainVersion(text)).toBe(version)
  })
  it("garbage throws", () => {
    expect(() => toolchainVersion("stable")).toThrow()
    expect(() => toolchainVersion("leanprover/lean4:nightly-2026-01-01")).toThrow()
    expect(() => toolchainVersion("")).toThrow()
  })
})

// Captured from the pinned toolchain (Lean 4.34.0).
const LAKE_BUILD_FAILURE = [
  "✔ [2/5] Built Probe.B (150ms)",
  "✖ [3/5] Building Probe.A (201ms)",
  "trace: .> LEAN_PATH=/ws/.lake/build/lib/lean /elan/bin/lean /ws/Probe/A.lean -o /ws/.lake/build/lib/lean/Probe/A.olean --json",
  "warning: Probe/A.lean:1:8: declaration uses `sorry`",
  "error: Probe/A.lean:4:15: Type mismatch",
  '  "x"',
  "has type",
  "  String",
  "but is expected to have type",
  "  Nat",
  "error: Probe/A.lean:6:23: unsolved goals",
  "⊢ False",
  "Some required targets logged failures:",
  "- Probe.A",
  "error: build failed",
].join("\n")

const LEAN_RUN = [
  "hello info",
  "audit-line",
  "1",
  "/ws/Info.lean:6:17: error: Type mismatch",
  '  "x"',
  "has type",
  "  String",
  "but is expected to have type",
  "  Nat",
].join("\n")

/** `lake env lean P.lean` of the pinned toolchain (T-P6-775), whole. Its text: `sorry`, `x.foo`, a String as a Nat, `x.bar`, `#check c`,
 * `logNamedWarning lean.invalidField`, `logError "first\nerror: second"`, and two `IO.println` of a text that looks like a header. */
const LEAN_NAMED = [
  "P.lean:2:8: warning: declaration uses `sorry`",
  "P.lean:3:27: error(lean.invalidField): Invalid field `foo`: The environment does not contain `Nat.foo`, so it is not possible to project the field `foo` from an expression",
  "  x",
  "of type `Nat`",
  "P.lean:4:15: error: Type mismatch",
  "  \"x\"",
  "has type",
  "  String",
  "but is expected to have type",
  "  Nat",
  "P.lean:5:27: error(lean.invalidField): Invalid field `bar`: The environment does not contain `Nat.bar`, so it is not possible to project the field `bar` from an expression",
  "  x",
  "of type `Nat`",
  "c (x : Nat) : Nat",
  "P.lean:8:0: warning(lean.invalidField): named warning",
  "P.lean:10:0: error: first",
  "error: second",
  "A.lean:1:1: error: made up",
  "error: from a program",
]

/** From `lake build` of the same file. */
const LAKE_NAMED = [
  "✖ [2/3] Building P (1.1s)",
  "warning: P.lean:2:8: declaration uses `sorry`",
  "error: P.lean:3:27: Invalid field `foo`: The environment does not contain `Nat.foo`, so it is not possible to project the field `foo` from an expression",
  "  x",
  "of type `Nat`",
  "info: P.lean:6:0: c (x : Nat) : Nat",
  "warning: P.lean:8:0: named warning",
  "error: P.lean:10:0: first",
  "error: second",
  "info: P.lean:11:0: A.lean:1:1: error: made up",
  "Some required targets logged failures:",
  "- P",
  "error: build failed",
]

const INVALID = (field: string): string => `Invalid field \`${field}\`: The environment does not contain \`Nat.${field}\`, so it is not possible to project the field \`${field}\` from an expression\n  x\nof type \`Nat\``

describe("parseLeanDiagnostics", () => {
  it("lake build output: warning, multi-line error, progress and trailer lines", () => {
    const { diagnostics, lines } = parseLeanDiagnostics(LAKE_BUILD_FAILURE, "/ws")
    expect(diagnostics.map((d) => [d.severity, d.file, d.line, d.column])).toEqual([
      ["warning", "Probe/A.lean", 1, 8],
      ["error", "Probe/A.lean", 4, 15],
      ["error", "Probe/A.lean", 6, 23],
    ])
    expect(diagnostics[0]!.message).toBe("declaration uses `sorry`")
    expect(diagnostics[1]!.message).toBe('Type mismatch\n  "x"\nhas type\n  String\nbut is expected to have type\n  Nat')
    expect(diagnostics[2]!.message).toBe("unsolved goals\n⊢ False")
    expect(lines).toEqual([
      "✔ [2/5] Built Probe.B (150ms)",
      "✖ [3/5] Building Probe.A (201ms)",
      "trace: .> LEAN_PATH=/ws/.lake/build/lib/lean /elan/bin/lean /ws/Probe/A.lean -o /ws/.lake/build/lib/lean/Probe/A.olean --json",
      "Some required targets logged failures:",
      "- Probe.A",
      "error: build failed",
    ])
  })
  it("lake env lean output: unlabelled info and IO.println lines, absolute path made workspace-relative", () => {
    const { diagnostics, lines } = parseLeanDiagnostics(LEAN_RUN, "/ws")
    expect(lines).toEqual(["hello info", "audit-line", "1"])
    expect(diagnostics).toEqual([{ file: "Info.lean", line: 6, column: 17, severity: "error", message: 'Type mismatch\n  "x"\nhas type\n  String\nbut is expected to have type\n  Nat' }])
  })
  it("./-prefixed paths lose the prefix; an elaborated program keeps <name>/<file>", () => {
    const { diagnostics } = parseLeanDiagnostics("error: ./proof/X.lean:12:4: bad\n<introspection>/Introspect.lean:3:1: warning: w\n", "/ws")
    expect(diagnostics.map((d) => d.file)).toEqual(["proof/X.lean", "<introspection>/Introspect.lean"])
    expect(diagnostics.map((d) => d.severity)).toEqual(["error", "warning"])
  })
  it("a located info header is an info diagnostic", () => {
    expect(parseLeanDiagnostics("info: A.lean:1:2: note", "/ws").diagnostics).toEqual([{ file: "A.lean", line: 1, column: 2, severity: "info", message: "note" }])
  })
  it("an error or a warning that Lean names is one diagnostic with its own place, whatever stands before it", () => {
    const { diagnostics, lines } = parseLeanDiagnostics(LEAN_NAMED.join("\n"), "/ws")
    expect(diagnostics).toEqual([
      { file: "P.lean", line: 2, column: 8, severity: "warning", message: "declaration uses `sorry`" },
      { file: "P.lean", line: 3, column: 27, severity: "error", name: "lean.invalidField", message: INVALID("foo") },
      { file: "P.lean", line: 4, column: 15, severity: "error", message: 'Type mismatch\n  "x"\nhas type\n  String\nbut is expected to have type\n  Nat' },
      // An info of `lean` has no header, so it joins what stands before it.
      { file: "P.lean", line: 5, column: 27, severity: "error", name: "lean.invalidField", message: `${INVALID("bar")}\nc (x : Nat) : Nat` },
      { file: "P.lean", line: 8, column: 0, severity: "warning", name: "lean.invalidField", message: "named warning" },
      { file: "P.lean", line: 10, column: 0, severity: "error", message: "first" },
      // A line that the program printed: the text cannot tell it from an error (the note in diagnostics.ts).
      { file: "A.lean", line: 1, column: 1, severity: "error", message: "made up" },
    ])
    expect(lines).toEqual(["error: second", "error: from a program"])
    const alone = parseLeanDiagnostics(LEAN_NAMED.slice(1, 4).join("\n"), "/ws")
    expect(alone).toEqual({ diagnostics: [diagnostics[1]], lines: [] })
  })
  it("lake says the same of that file without the names", () => {
    const { diagnostics, lines } = parseLeanDiagnostics(LAKE_NAMED.join("\n"), "/ws")
    expect(diagnostics).toEqual([
      { file: "P.lean", line: 2, column: 8, severity: "warning", message: "declaration uses `sorry`" },
      { file: "P.lean", line: 3, column: 27, severity: "error", message: INVALID("foo") },
      { file: "P.lean", line: 6, column: 0, severity: "info", message: "c (x : Nat) : Nat" },
      { file: "P.lean", line: 8, column: 0, severity: "warning", message: "named warning" },
      { file: "P.lean", line: 10, column: 0, severity: "error", message: "first" },
      { file: "P.lean", line: 11, column: 0, severity: "info", message: "A.lean:1:1: error: made up" },
    ])
    expect(lines).toEqual(["✖ [2/3] Building P (1.1s)", "error: second", "Some required targets logged failures:", "- P", "error: build failed"])
  })
  it("the end of a place, which Lean prints when it is asked for, is no part of the message", () => {
    // From Lean's source (`mkErrorStringWithPos`), not from a run.
    expect(parseLeanDiagnostics("P.lean:3:27-3:32: error(lean.invalidField): Invalid field", "/ws").diagnostics).toEqual([{ file: "P.lean", line: 3, column: 27, severity: "error", name: "lean.invalidField", message: "Invalid field" }])
  })
  it("a missing import is an error at its place, and a missing file is plain lines", () => {
    expect(parseLeanDiagnostics("Missing.lean:1:0: error: unknown module prefix 'Nope'\n\nNo directory 'Nope' or file 'Nope.olean' in the search path entries:\n/ws/lib", "/ws")).toEqual({
      diagnostics: [{ file: "Missing.lean", line: 1, column: 0, severity: "error", message: "unknown module prefix 'Nope'\n\nNo directory 'Nope' or file 'Nope.olean' in the search path entries:\n/ws/lib" }],
      lines: [],
    })
    expect(parseLeanDiagnostics("no such file or directory (error code: 2)\n  file: C.lean\n", "/ws")).toEqual({ diagnostics: [], lines: ["no such file or directory (error code: 2)", "  file: C.lean"] })
  })
  it("a clean build has no diagnostics", () => {
    expect(parseLeanDiagnostics("Build completed successfully (2 jobs).\n", "/ws")).toEqual({ diagnostics: [], lines: ["Build completed successfully (2 jobs)."] })
  })
})

describe("processToolchain against a fake lake", () => {
  const ws = (): string => temp()
  it("build maps exit and diagnostics; a failing build is data", () => {
    const lake = exe(join(temp(), "lake"), `echo "args: $*"; echo 'error: A.lean:1:2: boom'; exit 1`)
    const tc = processToolchain({ path: lake, source: "TSL_LAKE" })
    expect(tc.id).toBe(`process:${lake}`)
    const run = tc.build(ws(), ["X", "Y"])
    expect(run.exit).toBe(1)
    expect(run.diagnostics.map((d) => d.message)).toEqual(["boom"])
    expect(run.lines).toEqual(["args: build X Y"])
  })
  it("elaborate replaces the private temp directory by <name>, removes it, and runs under the workspace", () => {
    const lake = exe(join(temp(), "lake"), `echo "pwd $(pwd)"; head -1 "$3"; echo "$3:3:1: error: bad"; exit 1`)
    const tc = processToolchain({ path: lake, source: "TSL_LAKE" })
    // The private directory is created under `tmpdir()`, which every spawning test process shares: counting `tsl-lean-*` there races
    // with any other test that elaborates (a concurrent Lean probe creates its own). The call runs under a TMPDIR of its own, so the
    // only `tsl-lean-*` that can appear in it is this call's.
    const own = temp()
    const env = process.env as unknown as Record<string, string | undefined>
    const previous = env.TMPDIR
    env.TMPDIR = own
    try {
      const before = readdirSync(tmpdir()).filter((n) => n.startsWith("tsl-lean-") && !n.startsWith("tsl-lean-test-"))
      expect(before).toEqual([])
      const dir = ws()
      const run = tc.elaborate(dir, { name: "audit", file: "KernelAudit.lean", text: "-- program text\n" })
      expect(run.exit).toBe(1)
      expect(run.diagnostics).toEqual([{ file: "<audit>/KernelAudit.lean", line: 3, column: 1, severity: "error", message: "bad" }])
      expect(run.lines.some((l) => l.startsWith("pwd "))).toBe(true)
      expect(run.lines).toContain("-- program text")
      expect(readdirSync(tmpdir()).filter((n) => n.startsWith("tsl-lean-") && !n.startsWith("tsl-lean-test-"))).toEqual(before)
    } finally {
      if (previous === undefined) delete env.TMPDIR
      else env.TMPDIR = previous
    }
  })
  it("version is what the `lean` beside lake says of itself in the workspace, trimmed", () => {
    const lake = withLean(exe(join(temp(), "lake"), `[ "$*" = "env lean --version" ] && echo "Lean (version 4.34.0, x86_64, commit abc, Release)  " || exit 3`))
    expect(processToolchain({ path: lake, source: "TSL_LAKE" }).version(ws())).toBe("Lean (version 4.34.0, x86_64, commit abc, Release)")
  })
  describe("inspect: the toolchain's own lean, by its full path, and a report of its own (T-P6-465)", () => {
    const PROGRAM = { name: "audit", file: "KernelAudit.lean", text: "" }
    const REPORT = 'echo "BEGIN $TSL_INSPECT_KEY" > "$TSL_INSPECT_REPORT"; echo one >> "$TSL_INSPECT_REPORT"'
    const project = (pin = "leanprover/lean4:v4.34.0\n"): string => {
      const dir = ws()
      writeFileSync(join(dir, "lean-toolchain"), pin)
      return dir
    }
    const asking = (body: string) => processToolchain({ path: withLean(exe(join(temp(), "lake"), body)), source: "TSL_LAKE" })

    it("runs outside the project, without what an environment says about a project, and reads the report alone", () => {
      const dir = project()
      // A program named lean where `lake env` would find it first.
      exe(join(dir, ".lake", "build", "bin", "lean"), "echo the project answered")
      const env = process.env as unknown as Record<string, string | undefined>
      const names = ["LEAN_PATH", "LEAN_SRC_PATH", "LEAN_SYSROOT"]
      const previous = names.map((name) => env[name])
      for (const name of names) env[name] = dir
      try {
        const run = asking(`${REPORT}; echo "END $TSL_INSPECT_KEY 1" >> "$TSL_INSPECT_REPORT"; echo "in $(pwd)"; echo "[$LEAN_PATH$LEAN_SRC_PATH$LEAN_SYSROOT]"; echo "modules $TSL_INSPECT_PATH"`).inspect(dir, PROGRAM)
        expect(run).toEqual({ exit: 0, diagnostics: [], lines: ["in <audit>", "[]", `modules ${dir}`], report: ["one"] })
      } finally {
        names.forEach((name, i) => {
          if (previous[i] === undefined) delete env[name]
          else env[name] = previous[i]
        })
      }
    })

    it.each([
      ["no closing line", REPORT],
      ["another run's value at the end", `${REPORT}; echo "END 0123 1" >> "$TSL_INSPECT_REPORT"`],
      ["another run's value at the beginning", `echo "BEGIN 0123" > "$TSL_INSPECT_REPORT"; echo "END $TSL_INSPECT_KEY 0" >> "$TSL_INSPECT_REPORT"`],
      ["another number of lines", `${REPORT}; echo "END $TSL_INSPECT_KEY 2" >> "$TSL_INSPECT_REPORT"`],
      ["a line after it", `${REPORT}; printf 'END %s 1\nmore\n' "$TSL_INSPECT_KEY" >> "$TSL_INSPECT_REPORT"`],
      ["the same lines, printed", 'echo "BEGIN $TSL_INSPECT_KEY"; echo one; echo "END $TSL_INSPECT_KEY 1"'],
      ["nothing", "true"],
    ])("a report that is not whole is none: %s", (_, body) => {
      expect(asking(body).inspect(project(), PROGRAM)).toMatchObject({ exit: 0, report: null })
    })

    it("refuses a lean-toolchain that is no release of Lean: elan takes a folder for one, with any lean in it", () => {
      const own = temp()
      exe(join(own, "bin", "lean"), "echo the project answered")
      for (const pin of [own, "someone/lean4:v4.34.0"]) expect(() => asking("true").inspect(project(pin), PROGRAM)).toThrow(/lean-toolchain is not a release pin/)
      expect(() => asking("true").inspect(ws(), PROGRAM)).toThrow(LeanToolchainError)
    })

    it("says so when there is no lean beside lake, and takes no other", () => {
      const lake = exe(join(temp(), "lake"), "echo LEAN_PATH=")
      const alone = processToolchain({ path: lake, source: "TSL_LAKE" })
      for (const ask of [() => alone.inspect(project(), PROGRAM), () => alone.version(project())]) {
        expect(ask).toThrow(`there is no program \`lean\` beside this lake (looked in ${dirname(lake)})`)
        expect(ask).toThrow("set TSL_LAKE to the lake there")
      }
    })

    it("follows a link to lake, as a package manager makes one, to the lean of the installation", () => {
      const lake = withLean(exe(join(temp(), "lake"), 'echo "Lean (version 4.34.0, x86_64, commit abc, Release)"'))
      const link = join(temp(), "lake")
      symlinkSync(lake, link)
      expect(processToolchain({ path: link, source: "PATH" }).version(project())).toContain("4.34.0")
    })
  })
  it("LeanToolchainError when the tool could not run: a non-executable path, a signal", () => {
    const tc = processToolchain({ path: join(temp(), "missing-lake"), source: "TSL_LAKE" })
    expect(() => tc.build(ws(), ["X"])).toThrow(LeanToolchainError)
    const killed = processToolchain({ path: exe(join(temp(), "lake"), "kill -9 $$"), source: "TSL_LAKE" })
    expect(() => killed.build(ws(), ["X"])).toThrow(LeanToolchainError)
  })
  it("output over the buffer limit is a LeanToolchainError", () => {
    const lake = exe(join(temp(), "lake"), `yes x | head -c 100000`)
    expect(() => processToolchain({ path: lake, source: "TSL_LAKE" }, { maxBuffer: 1000 }).build(ws(), [])).toThrow(LeanToolchainError)
  })
})

describe("checkToolchainVersion", () => {
  const workspace = (pin: string): string => {
    const dir = temp()
    writeFileSync(join(dir, "lean-toolchain"), pin)
    return dir
  }
  const reporting = (text: string): LeanToolchain => ({ id: "memory", build: () => { throw new Error("unused") }, elaborate: () => { throw new Error("unused") }, inspect: () => { throw new Error("unused") }, version: () => text })
  it("passes on a match", () => {
    expect(() => checkToolchainVersion(reporting("Lean (version 4.34.0, arm64, commit x, Release)"), workspace("leanprover/lean4:v4.34.0\n"))).not.toThrow()
    expect(() => checkToolchainVersion(reporting("Lean (version 4.34.0-rc1, arm64, commit x, Release)"), workspace("leanprover/lean4:v4.34.0-rc1"))).not.toThrow()
  })
  it("a mismatch throws with both versions", () => {
    let thrown: unknown
    try {
      checkToolchainVersion(reporting("Lean (version 4.30.0, arm64, commit x, Release)"), workspace("leanprover/lean4:v4.34.0"))
    } catch (e) {
      thrown = e
    }
    expect(thrown).toBeInstanceOf(LeanToolchainMismatch)
    expect(thrown).toMatchObject({ expected: "4.34.0", actual: "4.30.0" })
    expect(toolchainHint(thrown as LeanToolchainMismatch)).toContain("4.30.0")
  })
  it("an unparseable report is a mismatch", () => {
    expect(() => checkToolchainVersion(reporting("not lean"), workspace("leanprover/lean4:v4.34.0"))).toThrow(LeanToolchainMismatch)
  })
})

describe("the CLI refuses a missing or wrong toolchain with exit 2", () => {
  const runVerify = (extra: readonly string[], env: Record<string, string>): { code: number; stderr: string } => {
    try {
      execFileSync(PROC.execPath, ["--experimental-strip-types", CLI, "verify", ...extra], { cwd: REPO, encoding: "utf8", env, stdio: ["pipe", "pipe", "pipe"] })
      return { code: 0, stderr: "" }
    } catch (error) {
      const e = error as { status?: number; stderr?: string }
      return { code: e.status ?? -1, stderr: e.stderr ?? "" }
    }
  }
  it("TSL_LAKE=/nonexistent: exit 2, stderr names it, no report written", () => {
    const report = join(temp(), "r.json")
    const r = runVerify(["--report", report], { TSL_LAKE: "/nonexistent", HOME: "/nonexistent-home", PATH: "/nonexistent-bin" })
    expect(r.code).toBe(2)
    expect(r.stderr).toContain("/nonexistent")
    expect(existsSync(report)).toBe(false)
  })
  it("a lake without the lean of its installation: exit 2, and what to do", () => {
    const bin = temp()
    exe(join(bin, "lake"), "exit 0")
    const r = runVerify(["--report", join(bin, "r.json")], { PATH: bin, HOME: "/nonexistent-home", ELAN_HOME: "/nonexistent-elan" })
    expect(r.code).toBe(2)
    expect(r.stderr).toContain("there is no program `lean` beside this lake")
    expect(r.stderr).toContain("set TSL_LAKE")
    expect(existsSync(join(bin, "r.json"))).toBe(false)
  })
  it("a lake that reports another Lean version: exit 2 with the mismatch message", () => {
    const bin = temp()
    withLean(exe(join(bin, "lake"), `echo "Lean (version 9.9.9, x86_64, commit 0, Release)"`))
    const report = join(temp(), "r.json")
    const r = runVerify(["--report", report], { PATH: bin, HOME: "/nonexistent-home", ELAN_HOME: "/nonexistent-elan" })
    expect(r.code).toBe(2)
    expect(r.stderr).toContain("not the pinned version")
    expect(r.stderr).toContain("9.9.9")
    expect(existsSync(report)).toBe(false)
  })
  it("drt with TSL_LAKE=/nonexistent exits 2 with the hint", () => {
    const out = temp()
    const r = (() => {
      try {
        execFileSync(PROC.execPath, ["--experimental-strip-types", CLI, "drt", "--profile", "pr", "--out", out], { cwd: REPO, encoding: "utf8", env: { TSL_LAKE: "/nonexistent" }, stdio: ["pipe", "pipe", "pipe"] })
        return { code: 0, stderr: "" }
      } catch (error) {
        const e = error as { status?: number; stderr?: string }
        return { code: e.status ?? -1, stderr: e.stderr ?? "" }
      }
    })()
    expect(r.code).toBe(2)
    expect(r.stderr).toContain("the Lean toolchain is missing")
    expect(r.stderr).toContain("/nonexistent")
  })
})

describe("the seam gate (scripts/check-lean-seam.mjs)", () => {
  const MOD = "packages/cli/src/lean"
  const tree = (files: Readonly<Record<string, string>>): string => {
    const root = temp()
    const doors = {
      "index.ts": ["adapter", "build-lock", "built", "diagnostics", "discovery", "helper-watch", "inspect", "judge-build", "kept-library", "lakefile", "settled", "toolchain", "version", "wall", "workspace"],
      "start.ts": ["adapter", "build-lock", "diagnostics", "discovery", "lakefile"],
    }
    const module = Object.entries(doors).flatMap(([door, loads]) => [
      [`${MOD}/${door}`, loads.map((name) => `export * from "./${name}.ts"\n`).join("")] as const,
      ...loads.map((name) => [`${MOD}/${name}.ts`, `import { join } from "node:path"\nexport const a = join\n`] as const),
    ])
    for (const [name, text] of Object.entries({ ...Object.fromEntries(module), ...files })) {
      mkdirSync(join(root, name, ".."), { recursive: true })
      writeFileSync(join(root, name), text)
    }
    return root
  }
  const gate = (root: string): { code: number; stderr: string } => {
    try {
      execFileSync(PROC.execPath, [SEAM, "--root", root], { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] })
      return { code: 0, stderr: "" }
    } catch (error) {
      const e = error as { status?: number; stderr?: string }
      return { code: e.status ?? -1, stderr: e.stderr ?? "" }
    }
  }
  // That the repository passes: tests/gates-on-the-repository.test.ts.
  it("a clean tree passes", () => {
    expect(gate(tree({ "scripts/ok.mjs": `import { resolveLake } from "../${MOD}/index.ts"\nresolveLake()\n` })).code).toBe(0)
  })
  it("(a) an elan installation path outside the module fails, naming file and line", () => {
    const r = gate(tree({ "scripts/tmp-seam.mjs": `const x = 1\nconst lake = "${["$HOME", ".elan", "bin", "lake"].join("/")}"\n` }))
    expect(r.code).toBe(1)
    expect(r.stderr).toContain("scripts/tmp-seam.mjs:2")
  })
  it("(a) the frozen exemption list is honoured", () => {
    expect(gate(tree({ "src/legacy.ts": `const lake = "${[".elan", "bin", "lake"].join("/")}"\n` })).code).toBe(0)
  })
  it("(b) a process spawned as lake or lean by name fails", () => {
    expect(gate(tree({ "scripts/s.mjs": `import { spawnSync } from "node:child_process"\nspawnSync("lake", ["build"])\n` })).code).toBe(1)
    expect(gate(tree({ "packages/front/test/s.test.ts": `execFileSync('lean', [f])\n` })).code).toBe(1)
  })
  it("L1: a package file spawning the resolved lake binary by variable fails (T-PIPE-06)", () => {
    for (const text of [
      `import { spawnSync } from "node:child_process"\nconst LAKE = "x"\nspawnSync(LAKE, ["build"])\n`,
      `import { spawn } from "node:child_process"\nspawn(lake.path, ["env"])\n`,
      `import { execFileSync } from "node:child_process"\nexecFileSync(resolveLake().path, ["build"])\n`,
    ]) {
      const r = gate(tree({ "packages/translate/test/tmp.test.ts": text }))
      expect(r.code, text).toBe(1)
      expect(r.stderr).toMatch(/packages\/translate\/test\/tmp\.test\.ts:[23]: L1 /)
      expect(r.stderr).toContain("L1")
    }
    // spawning node, or a built oracle binary, is not a Lean spawn; neither is a regex `.exec`
    expect(gate(tree({ "packages/translate/test/ok.test.ts": `spawnSync(process.execPath, ["x"])\nspawn(oraclePath, [])\nclean.exec(x)\n` })).code).toBe(0)
  })
  it("L1: a script, check step, spec script or root test spawning the resolved lake binary by variable fails (T-PIPE-11)", () => {
    const spawns = [
      `import { spawnSync } from "node:child_process"\nconst lakeBin = "x"\nspawnSync(lakeBin, ["build"])\n`,
      `import { spawn } from "node:child_process"\nspawn(lake.path, ["build", "tsl-oracle"])\n`,
      `import { spawnSync } from "node:child_process"\nspawnSync(resolveLake().path, ["build", "TsLean"], { stdio: "inherit" })\n`,
    ]
    for (const file of ["scripts/tmp.mjs", "scripts/check-steps/99-tmp.mjs", "spec/scripts/tmp.ts", "tests/tmp.test.ts"]) {
      for (const text of spawns) {
        const r = gate(tree({ [file]: text }))
        expect(r.code, `${file}: ${text}`).toBe(1)
        expect(r.stderr, `${file}: ${text}`).toMatch(new RegExp(`${file.replace(/[./]/g, "\\$&")}:[23]: L1 spawns \`[^\`]+\` \\(the lake/lean binary\\)`))
      }
    }
    // the module itself spawns the resolved binary (the one spawner), and the frozen legacy src/ is still exempt
    expect(gate(tree({ [`${MOD}/b.ts`]: `import { spawnSync } from "node:child_process"\nexport const b = (lake: { path: string }) => spawnSync(lake.path, [])\n` })).code).toBe(0)
    expect(gate(tree({ "src/legacy.ts": `import { spawnSync } from "node:child_process"\nspawnSync(lakeBin, ["build"])\n` })).code).toBe(0)
    // a script spawning node, or a built oracle binary, is not a Lean spawn
    expect(gate(tree({ "scripts/ok.mjs": `import { spawnSync } from "node:child_process"\nspawnSync(process.execPath, ["scripts/check-lean-axioms.mjs", "TsLean"])\nspawnSync(oracleBin, [])\n` })).code).toBe(0)
  })
  it("L1: aliased, execa, Bun and resolved-path spellings fail in packages (T-PIPE-06 review)", () => {
    const cp = `import { spawnSync as run } from "node:child_process"\n`
    for (const text of [
      `${cp}run(LAKE, ["build"])\n`,
      `${cp}run("lake", ["build"])\n`,
      `import { execa } from "execa"\nawait execa("lake", ["build"])\n`,
      `await execa(lakePath, ["build"])\n`,
      `Bun.spawn(["lake", "build"])\n`,
      `Bun.spawnSync([lakeBin, "build"])\n`,
      `import { spawnSync } from "node:child_process"\nconst sh = (c, a) => spawnSync(c, a)\nsh("lake", ["build"])\n`,
      `const tc = resolveLake().path\n`,
      ...["spawn", "spawnSync", "execSync", "execFile", "execFileSync", "fork"].map((fn) => `${fn}(lakeBin, ["build"])\n`),
    ]) {
      const r = gate(tree({ "packages/translate/test/tmp.test.ts": text }))
      expect(r.code, text).toBe(1)
      expect(r.stderr, text).toMatch(/tmp\.test\.ts:\d+: L1 /)
    }
    // property names and error command arrays that merely spell "lean"/"lake" are not spawns
    expect(gate(tree({ "packages/translate/test/ok.test.ts": `import { spawnSync } from "node:child_process"\nexpect(r).not.toHaveProperty("lean")\nnew E("m", ["lake", "build"])\nspawnSync(cleanup, [])\n` })).code).toBe(0)
  })
  it("L1: each of those spellings fails in a script, check step, spec script or root test too (T-PIPE-12)", () => {
    const cp = `import { spawnSync as run } from "node:child_process"\n`
    const wrapper = `import { spawn } from "node:child_process"\nconst run = (cmd, args) => spawn(cmd, args)\n`
    const cases: readonly (readonly [text: string, line: number, reason: string])[] = [
      // SPAWN_IMPORT_ALIAS
      [`${cp}run(LAKE, ["build"])\n`, 2, "spawns `LAKE` through the alias `run`"],
      // OTHER_SPAWNERS
      [`await execa(lakePath, ["build"])\n`, 1, "spawns `lakePath` (the lake/lean binary)"],
      // LITERAL_FIRST
      [`${wrapper}run("lake", ["build"])\n`, 3, "passes the literal lake/lean as a command"],
      [`${wrapper}tools.run("lean", ["--version"])\n`, 3, "passes the literal lake/lean as a command"],
      // LAKE_PATH_LEAK: the spellings run-check, tsl-census-e2e and dpg1-pack had
      [`${wrapper}await run(resolveLake().path, ["build", "EffectLean"])\n`, 3, "takes the resolved lake binary's `.path` out of the module"],
      [`const lakeBin = resolveLake().path\n`, 1, "takes the resolved lake binary's `.path` out of the module"],
      ["const command = `\"${resolveLake().path}\" env lean --version`\n", 1, "takes the resolved lake binary's `.path` out of the module"],
    ]
    for (const file of ["scripts/tmp.mjs", "scripts/check-steps/99-tmp.mjs", "spec/scripts/tmp.ts", "tests/tmp.test.ts"]) {
      for (const [text, line, reason] of cases) {
        const r = gate(tree({ [file]: text }))
        expect(r.code, `${file}: ${text}`).toBe(1)
        expect(r.stderr, `${file}: ${text}`).toContain(`${file}:${line}: L1 ${reason}`)
      }
    }
    // the frozen legacy src/ is still exempt from all four
    for (const [text] of cases) expect(gate(tree({ "src/legacy.ts": text })).code, text).toBe(0)
  })
  it("L1: a path built from the lean/ directory is not a command, in a file that spawns (T-PIPE-12)", () => {
    const cp = `import { spawnSync } from "node:child_process"\n`
    expect(gate(tree({ "scripts/ok.mjs": `${cp}path.join("lean", "TsLean")\njoin("lean", "TsLean")\npath.resolve("lean", f)\nresolve("lean", f)\n` })).code).toBe(0)
    // only the path builders: a method of another object, or a longer name, is still a command position
    for (const call of [`runner.join("lake", ["build"])`, `rejoin("lake", ["build"])`, `my.path.join("lake", [])`, `resolveAndRun("lake", [])`]) {
      const r = gate(tree({ "scripts/bad.mjs": `${cp}${call}\n` }))
      expect(r.code, call).toBe(1)
      expect(r.stderr, call).toContain("scripts/bad.mjs:2: L1 passes the literal lake/lean as a command")
    }
  })
  it("L1: the frozen exemption list holds the legacy src/ alone (T-PIPE-06)", async () => {
    const { EXEMPT_UNTIL } = (await import(pathToFileURL(SEAM).href)) as { EXEMPT_UNTIL: ReadonlyMap<string, string> }
    expect([...EXEMPT_UNTIL.keys()]).toEqual(["src/"])
  })
  it("every rule names itself in its message: L1 to L5 (L6 and L7 below) (T-PIPE-06)", () => {
    expect(gate(tree({ "scripts/m.mjs": `const l = "${[".elan", "bin", "lake"].join("/")}"\n` })).stderr).toMatch(/scripts\/m\.mjs:1: L1 /)
    expect(gate(tree({ [`${MOD}/b.ts`]: `import x from "effect"\n` })).stderr).toMatch(/b\.ts:1: L2 /)
    expect(gate(tree({ "scripts/m.mjs": `import "../${MOD}/discovery.ts"\n` })).stderr).toMatch(/scripts\/m\.mjs:1: L3 imports .*discovery\.ts" directly.*use one of index\.ts, start\.ts, judge\.ts, recording\.ts, package-copy\.ts, walled-build\.ts /)
    expect(gate(tree({ "packages/translate/src/m.ts": `import "../../cli/src/lean/index.ts"\n` })).stderr).toMatch(/m\.ts:1: L4 /)
    expect(gate(tree({ "packages/drt/test/m.test.ts": `import "../../cli/src/corpus.ts"\n` })).stderr).toMatch(/m\.test\.ts:1: L5 .*rule \(c\)/)
  })
  it("L2: the module importing outside itself fails", () => {
    const root = tree({ [`${MOD}/version.ts`]: `import "../../../tsir/src/index.ts"\n` })
    const r = gate(root)
    expect(r.code).toBe(1)
    expect(r.stderr).toContain("L2")
    expect(gate(tree({ [`${MOD}/b.ts`]: `import x from "effect"\n` })).code).toBe(1)
  })
  it("L3: importing behind the door fails", () => {
    const r = gate(tree({ "scripts/tmp-seam.mjs": `import { resolveLake } from "../${MOD}/discovery.ts"\n` }))
    expect(r.code).toBe(1)
    expect(r.stderr).toContain("L3")
  })
  it("L4: another package's src importing the module fails; a test may", () => {
    const r = gate(tree({ "packages/translate/src/index.ts": `export * from "../../cli/src/lean/index.ts"\n` }))
    expect(r.code).toBe(1)
    expect(r.stderr).toContain("L4")
    expect(gate(tree({ "packages/translate/test/t.test.ts": `import "../../cli/src/lean/start.ts"\n` })).code).toBe(0)
  })
  it.each([
    ["itself", { [`${MOD}/start.ts`]: `export * from "./adapter.ts"\nexport * from "./build-lock.ts"\nexport * from "./diagnostics.ts"\nexport * from "./discovery.ts"\nexport * from "./lakefile.ts"\nexport { x } from "./helper-watch.ts"\n` }],
    ["through a module it may load", { [`${MOD}/adapter.ts`]: `import { x } from "./version.ts"\nimport { y } from "./helper-watch.ts"\n` }],
  ])("L6: a door that loads more than its list fails, naming the module (%s)", (_, files) => {
    const { code, stderr } = gate(tree(files))
    expect(code).toBe(1)
    expect(stderr).toContain(`${MOD}/start.ts: L6 loads helper-watch.ts`)
  })
  it("L6: a type is not loaded; a list that is longer than what the door loads fails", () => {
    expect(gate(tree({ [`${MOD}/adapter.ts`]: `import type { X } from "./helper-watch.ts"\n` })).code).toBe(0)
    const r = gate(tree({ [`${MOD}/start.ts`]: `export * from "./adapter.ts"\nexport * from "./build-lock.ts"\nexport * from "./diagnostics.ts"\nexport * from "./discovery.ts"\n` }))
    expect(r.code).toBe(1)
    expect(r.stderr).toContain(`${MOD}/start.ts: L6 does not load lakefile.ts any more`)
  })
  it("L7: a test outside packages/cli that loads the watchdog fails, at any distance; one of packages/cli may", () => {
    const direct = gate(tree({ "packages/translate/test/t.test.ts": `import "../../cli/src/lean/index.ts"\n` }))
    expect(direct.code).toBe(1)
    expect(direct.stderr).toContain("packages/translate/test/t.test.ts: L7")
    const support = { "packages/translate/test/support/a.ts": `import { x } from "./b.ts"\n`, "packages/translate/test/support/b.ts": `import { x } from "../../../cli/src/lean/index.ts"\n` }
    const far = gate(tree({ ...support, "packages/translate/test/t.test.ts": `import { x } from "./support/a.ts"\n` }))
    expect(far.code).toBe(1)
    expect(far.stderr.match(/L\d.*/g)).toEqual([expect.stringContaining("L7 loads packages/cli/src/lean/helper-watch.ts")])
    expect(gate(tree({ "packages/cli/test/t.test.ts": `import "../src/lean/index.ts"\n` })).code).toBe(0)
  })
  // Every way to load a module that the review of T-P6-415 found unseen, and what looks like one.
  const INDEX = "../../cli/src/lean/index.ts"
  it.each([
    `import { x } from "${INDEX}"`, `import x, { y } from '${INDEX}'`, `import "${INDEX}"`, `import { type X } from "${INDEX}"`, `export * as x from "${INDEX}"`,
    `import { x, /* "a"; from */ y } from "${INDEX}"`, `import {\n  x, // it's; "x"\n  y\n}\nfrom\n"${INDEX}"`, `import x = require("${INDEX}")`, `import type, { x } from "${INDEX}"`,
    `await import("${INDEX}")`, `await import(\`${INDEX}\`)`, `await import(/* why */ "${INDEX}")`, `await import(\n  "${INDEX}", {})`, `await import("../../cli/src/le" + "an/index.ts")`,
    `const { x } = require("${INDEX}")`, `createRequire(import.meta.url)("${INDEX}")`, `const load = module.createRequire(import.meta.url)\nload("${INDEX}")`,
    `await vi.importActual("${INDEX}")`, `await vi.importActual<typeof import("./x.ts")>("${INDEX}")`,
    `const t = \`a \${await import("${INDEX}")} b\``, `const r = !/["'\`]/.test(s)\nawait import("${INDEX}")`, `const q = x! / 2\nawait import("${INDEX}") // /`,
    // Where a `/` starts a regular expression and where it divides: a reader that is not a parser loses the load.
    `if (x) /\`/.test(y)\nawait import("${INDEX}")\nconst z = "\`"`, `while (a) /"/.exec(b); import("${INDEX}")`, `function f() {}\n/\`/.test(s)\nawait import("${INDEX}")\nconst z = "\`"`, `x = {} / 2; import("${INDEX}"); 1 / 2`,
    ...["from", "type", "of", "get", "async", "string", "x as number", "obj.default", "o.return", "(a)", "b!"].map((value) => `const q = ${value} / 2; import("${INDEX}"); const r = 1 / 2`),
    `import from, { a } from "${INDEX}"`, `await import(("${INDEX}"))`, `await import("${INDEX}" as string)`, `require?.("${INDEX}")`, `(require)("${INDEX}")`, `(0, require)("${INDEX}")`, `module.require("${INDEX}")`,
    `createRequire(u)?.("${INDEX}")`, `const r: NodeJS.Require = createRequire(u)\nr("${INDEX}")`, `let r\nr = createRequire(u) as any\nr("${INDEX}")`, `import { createRequire as c } from "node:module"\nc(u)("${INDEX}")`, `await vi["importActual"]("${INDEX}")`,
  ])("L7 sees: %s", (text) => {
    expect(gate(tree({ "packages/translate/test/t.test.ts": `${text}\n` })).stderr).toMatch(/packages\/translate\/test\/t\.test\.ts: L7 loads/)
  })
  it.each([
    `import type { X } from "${INDEX}"`, `export type { X } from "${INDEX}"`, `import type * as x from "${INDEX}"`, `import type x = require("${INDEX}")`, `type X = typeof import("${INDEX}")`,
    `// import "${INDEX}"`, `/* import("${INDEX}") */`, `const s = 'import "${INDEX}"'`, `const s = \`import("${INDEX}")\``, `loader.require("${INDEX}")`,
    `let x: import("${INDEX}").T`, `class A { require(x) {} }\nconst s = "${INDEX}"`,
  ])("L7: this loads nothing: %s", (text) => {
    expect(gate(tree({ "packages/translate/test/t.test.ts": `${text}\n` })).stderr).not.toContain("L7")
  })
  const PROBE = { "packages/translate/test/support/lean-probe.ts": `import { x } from "../../../cli/src/lean/start.ts"\n` }
  const BARE = ["expect(r.status).not.toBe(0)", "expect((await lean(t)).status, t).not.toEqual(0)", "expect(status).not.toStrictEqual(0)", "expect(r.status).toBe(1)", "expect(r.status !== 0).toBe(true)", "expect(0 === r.status).toBe(false)", "expect(r.status).toBeGreaterThan(0)", "expect(r).toMatchObject({ status: 1 })", "expect(r).not.toMatchObject({ status: 0 })", "expect(r.status)\n  .not // no\n  .toBe(0)",
    "expect.soft(r.status).not.toBe(0)", "expect(r.status).toBeTruthy()", "expect(r.status).not.toBeFalsy()", `expect(r["status"]).not.toBe(0)`, `expect(r).toHaveProperty("status", 1)`, "expect(run.exit).not.toBe(0)", "expect(run).toMatchObject({ exit: 1 })", "expect(r).toMatchObject({ status: 1, output: expect.any(String) })"]
  it.each(BARE)("L8: where a test can start Lean this is refused: %s", (text) => {
    const files = { ...PROBE, "packages/drt/test/t.test.ts": `import "../../translate/test/support/lean-probe.ts"\n${text}\n`, "tests/t.test.ts": `import { lean } from "../packages/translate/test/support/lean-probe.ts"\n${text}\n` }
    const { code, stderr } = gate(tree(files))
    expect(code).toBe(1)
    for (const file of ["packages/drt/test/t.test.ts", "tests/t.test.ts"]) expect(stderr).toContain(`${file}:2: L8 asks only`)
    // The same text where no Lean starts is another program's exit code.
    expect(gate(tree({ "packages/drt/test/t.test.ts": `${text}\n`, "tests/t.test.ts": `${text}\n` })).stderr).not.toContain("L8")
  })
  it.each(["expect(r.status).toBe(0)", "expect(r.status).not.toBeNull()", "expect(r.status).toBe(3)", `expect(r).toEqual({ status: 1, output: "x" })`, `expect(r.status).not.toBe("refused")`, "// expect(r.status).not.toBe(0)", "expectRejected(r, FALSE_GUARD)", "expect(r.output).toBeTruthy()", "expect(r.status).toBeFalsy()", `expect(r).toHaveProperty("status", 0)`, `expect(r).toHaveProperty("status")`, "expect(run.exit).toBe(0)", `expect(r).toMatchObject({ status: 1, output: expect.stringContaining("Type mismatch") })`])("L8: this is not refused: %s", (text) => {
    expect(gate(tree({ ...PROBE, "packages/drt/test/t.test.ts": `import "../../translate/test/support/lean-probe.ts"\n${text}\n` })).stderr).not.toContain("L8")
  })
  it("a file with a syntax error stops the gate, with its name and line", () => {
    const r = gate(tree({ "packages/translate/test/t.test.ts": `const s = 1\nconst t = \`never closed\nawait import("${INDEX}")\n` }))
    expect(r.code).toBe(1)
    expect(r.stderr).toMatch(/packages\/translate\/test\/t\.test\.ts cannot be read at line \d+: /)
  })
  it("L6: a door may not load a module by a name that only a run knows", () => {
    for (const load of ["await import(name)", "await import(`./${name}.ts`)", "require(name)", "createRequire(import.meta.url)(name)"]) {
      const r = gate(tree({ [`${MOD}/adapter.ts`]: `const name = "./helper-watch.ts"\n${load}\n` }))
      expect(r.code, load).toBe(1)
      expect(r.stderr, load).toContain(`${MOD}/adapter.ts:2: L6 loads a module whose name only a run knows`)
    }
  })
  it("L7: a file on the list may, and is taken off it when it does not any more", () => {
    const file = "packages/drt/test/zone-window.test.ts"
    expect(gate(tree({ [file]: `import "../../cli/src/lean/index.ts"\n` })).code).toBe(0)
    const r = gate(tree({ [file]: `import "../../cli/src/lean/start.ts"\n` }))
    expect(r.code).toBe(1)
    expect(r.stderr).toContain(`${file}: L7 does not load`)
  })
  it("(c) a test outside packages/cli importing a cli source fails, naming file and line; L5 exempts the module's door only", () => {
    const r = gate(tree({ "packages/drt/test/tmp.test.ts": `import { x } from "../../cli/src/pipeline/drt-corpus.ts"\n` }))
    expect(r.code).toBe(1)
    expect(r.stderr).toContain("packages/drt/test/tmp.test.ts:1")
    expect(r.stderr).toContain("rule (c)")
    expect(gate(tree({ "packages/front/test/tmp.test.ts": `export const m = import("../../cli/src/corpus.ts")\n` })).code).toBe(1)
    // a bare specifier that spells the path is caught too (it does not resolve relative to the file).
    expect(gate(tree({ "packages/smt/test/tmp.test.ts": `import "@ts-lean/cli/src/corpus.ts"\n` })).code).toBe(1)
    expect(gate(tree({ "packages/drt/test/tmp.test.ts": `import "../../cli/src/lean/start.ts"\n` })).code).toBe(0)
    // behind the door is still refused (L3), and a cli test may import its own sources.
    expect(gate(tree({ "packages/drt/test/tmp.test.ts": `import "../../cli/src/lean/discovery.ts"\n` })).code).toBe(1)
    expect(gate(tree({ "packages/cli/test/tmp.test.ts": `import "../src/pipeline/drt-corpus.ts"\n` })).code).toBe(0)
    // a test of another package importing its own sources is not a cli import.
    expect(gate(tree({ "packages/drt/test/tmp.test.ts": `import "../src/run.ts"\n` })).code).toBe(0)
  })
  it("(c) a path that only resolves into packages/cli/src fails: non-normalised spellings carry no `cli/src/` text (T-PIPE-09)", () => {
    // `cli/./src/` and `cli/test/../src/` contain neither `packages/cli/src` nor `cli/src/`; only the resolved path shows the import.
    const dot = gate(tree({ "packages/drt/test/tmp.test.ts": `import { x } from "../../cli/./src/pipeline/drt-corpus.ts"\n` }))
    expect(dot.code).toBe(1)
    expect(dot.stderr).toContain("packages/drt/test/tmp.test.ts:1")
    expect(dot.stderr).toContain("rule (c)")
    const dotdot = gate(tree({ "packages/smt/test/tmp.test.ts": `import "../../cli/test/../src/corpus.ts"\n` }))
    expect(dotdot.code).toBe(1)
    expect(dotdot.stderr).toContain("rule (c)")
    // the same spellings aimed at the module's door are L5-exempt, and into the cli's own tests are not a cli source.
    expect(gate(tree({ "packages/drt/test/tmp.test.ts": `import "../../cli/./src/lean/start.ts"\n` })).code).toBe(0)
    expect(gate(tree({ "packages/drt/test/tmp.test.ts": `import "../../cli/./test/helper.ts"\n` })).code).toBe(0)
  })
  it("(c) a test file is not exempt from (c) by name: packages/drt/test/run.test.ts importing a cli source fails (T-PIPE-09)", () => {
    const r = gate(tree({ "packages/drt/test/run.test.ts": `import "../../cli/src/corpus.ts"\n` }))
    expect(r.code).toBe(1)
    expect(r.stderr).toContain("packages/drt/test/run.test.ts:1")
    expect(r.stderr).toContain("rule (c)")
  })
  it("(c) the frozen exemption list holds no foreign test that imports the cli, and no packages/drt/test entry (T-PIPE-09)", async () => {
    const { EXEMPT_UNTIL } = (await import(pathToFileURL(SEAM).href)) as { EXEMPT_UNTIL: ReadonlyMap<string, string> }
    // The exact content of EXEMPT_UNTIL is not pinned (T-PIPE-06 empties it): only that (a)/(b)'s list cannot silently also excuse rule (c)
    // for a test: those entries do not import a cli source.
    const keys = [...EXEMPT_UNTIL.keys()]
    expect(keys.filter((k) => k.startsWith("packages/drt/test/"))).toEqual([])
    const importsCli = /(?:packages\/)?cli\/src\/(?!lean\/index\.ts)/ // the module's own door (L5) is allowed
    for (const key of keys) {
      if (!/^packages\/(?!cli\/)[^/]+\/test\//.test(key) || !existsSync(join(REPO, key))) continue
      expect(readFileSync(join(REPO, key), "utf8"), `${key} is exempt (a)/(b) and must not import a cli source`).not.toMatch(importsCli)
    }
  })
})

// T-P6-422: lake has no lock. Two builds of one workspace overwrite each other's files, and one of them fails.
describe.runIf(PROC.platform === "linux")("two builds of one workspace", () => {
  /** A lake that fails when another one is at work in the same folder, and says when it started. Asked for `--no-build` and a target, it
   * knows only `built` as built. */
  const jealous = (): string => exe(join(temp(), "lake"), 'case "$2 $3" in "--no-build built") echo nothing to do; echo late >&2; exit 0;; "--no-build "?*) echo not built; exit 3;; esac\necho x >> started\nmkdir busy || exit 1\nsleep "${1#build}${2}"\nrmdir busy')
  const started = (workspace: string): number => (existsSync(join(workspace, "started")) ? readFileSync(join(workspace, "started"), "utf8").length / 2 : 0)
  const until = async (holds: () => boolean): Promise<void> => {
    for (let i = 0; !holds(); i++) {
      if (i > 400) throw new Error("not in 20 s")
      await new Promise((done) => setTimeout(done, 50))
    }
  }

  it("run one after the other, from this process or from two", async () => {
    const [lake, workspace] = [jealous(), temp()]
    const tools = processToolchain({ path: lake, source: "PATH" })
    const bounded = boundedToolchain({ path: lake, source: "PATH" }, { timeoutMs: 60_000 })
    const first = [tools.buildAsync!(workspace, ["0.5"]), tools.buildAsync!(workspace, ["0.5"])]
    await until(() => started(workspace) > 0)
    expect([bounded.build(workspace, ["0"]).exit, tools.build(workspace, ["0"]).exit]).toEqual([0, 0])
    expect((await Promise.all(first)).map((run) => run.exit)).toEqual([0, 0])
    expect(started(workspace)).toBe(4)
  })

  it("the second one starts when the first is killed, and what is no build does not wait", async () => {
    const [lake, workspace] = [jealous(), temp()]
    const tools = processToolchain({ path: lake, source: "PATH" })
    const stop = new AbortController()
    const first = tools.buildAsync!(workspace, ["600"], { signal: stop.signal })
    const ended = first.catch((error: unknown) => error)
    await until(() => existsSync(join(workspace, "busy")))
    const version = withLean(exe(join(temp(), "lake"), "echo 4.34.0"))
    expect(await processToolchain({ path: version, source: "PATH" }).versionAsync!(workspace)).toBe("4.34.0")
    expect(tools.build(temp(), ["0"]).exit).toBe(0)
    const second = tools.buildAsync!(workspace, ["0"])
    await new Promise((done) => setTimeout(done, 300))
    expect(started(workspace)).toBe(1)
    rmSync(join(workspace, "busy"), { recursive: true })
    stop.abort()
    expect(await ended).toBeInstanceOf(LeanToolchainError)
    expect((await second).exit).toBe(0)
  })

  it("a build that builds nothing does not wait", async () => {
    const [lake, workspace] = [jealous(), temp()]
    const tools = processToolchain({ path: lake, source: "PATH" })
    const first = tools.buildAsync!(workspace, ["1"])
    await until(() => existsSync(join(workspace, "busy")))
    expect(tools.build(workspace, ["--no-build"]).exit, "it met the other one").toBe(1)
    expect((await first).exit).toBe(0)
  })

  // T-P6-499: in the gate a check held the lock for 11 minutes, and tests beside it that needed nothing built reached their limit.
  /** A module whose trace is `after` seconds younger than its outputs, all written `ago` seconds before now; `null`: it has no trace yet.
   * Now is what the file system says: the shell compares with that, and a run that is recorded has another date in this process. */
  const moduleOf = (workspace: string, ago: number, after: number | null, name = "W"): void => {
    const [lib, ir] = [join(workspace, ".lake/build/lib/lean"), join(workspace, ".lake/build/ir")]
    for (const dir of [lib, ir]) mkdirSync(dir, { recursive: true })
    writeFileSync(join(workspace, "now"), "")
    const at = (lstatSync(join(workspace, "now")) as unknown as { readonly mtimeMs: number }).mtimeMs / 1000 - ago
    for (const [output, time] of [[join(lib, `${name}.olean`), at], [join(lib, `${name}.ilean`), at], [join(ir, `${name}.c`), at], ...(after === null ? [] : [[join(lib, `${name}.trace`), at + after] as const])] as const) {
      writeFileSync(output, "")
      execFileSync("touch", ["-d", `@${time}`, output], { encoding: "utf8", timeout: 60_000, killSignal: "SIGKILL" } as never)
    }
  }
  it("a build of what is built already ends while another one holds the lock; one of the rest waits, and what it asked is not in its answer", async () => {
    const [lake, workspace] = [jealous(), temp()]
    moduleOf(workspace, 5, 1)
    const tools = processToolchain({ path: lake, source: "PATH" })
    const bounded = boundedToolchain({ path: lake, source: "PATH" }, { timeoutMs: 60_000 })
    const stop = new AbortController()
    onTestFinished(() => stop.abort())
    const first = tools.buildAsync!(workspace, ["600"], { signal: stop.signal }).catch((error: unknown) => error)
    await until(() => existsSync(join(workspace, "busy")))
    for (const door of [tools, bounded]) {
      for (const answer of [door.build(workspace, ["built"]), await door.buildAsync!(workspace, ["built"])]) expect(answer).toEqual({ exit: 0, diagnostics: [], lines: ["nothing to do", "late"] })
    }
    // In a copied folder the trace may be the older one.
    moduleOf(workspace, 600, -1)
    expect(tools.build(workspace, ["built"]).lines).toEqual(["nothing to do", "late"])
    const last = tools.buildAsync!(workspace, ["0"])
    rmSync(join(workspace, "busy"), { recursive: true })
    stop.abort()
    expect(await first).toBeInstanceOf(LeanToolchainError)
    expect(await last).toEqual({ exit: 0, diagnostics: [], lines: [] })
  })

  // Lake writes the trace of a module after its outputs, so for a moment the old trace stands beside the new ones.
  it("what the other one is just making again is not built, whatever lake says of it", { timeout: 120_000 }, async () => {
    const tools = processToolchain({ path: jealous(), source: "PATH" })
    for (const [ago, after] of [[2, -600], [2, 0]] as const) {
      const workspace = temp()
      const stop = new AbortController()
      onTestFinished(() => stop.abort())
      const first = tools.buildAsync!(workspace, ["600"], { signal: stop.signal }).catch((error: unknown) => error)
      await until(() => existsSync(join(workspace, "busy")))
      moduleOf(workspace, ago, after)
      let answered = false
      const second = tools.buildAsync!(workspace, ["built"]).then((run) => ((answered = true), run))
      await new Promise((done) => setTimeout(done, 4500))
      expect(answered, `${after}`).toBe(false)
      rmSync(join(workspace, "busy"), { recursive: true })
      stop.abort()
      await first
      await second
      expect(started(workspace), "it was built, under the lock").toBe(2)
    }
  })

  it("a module of another target that is not ready keeps nobody: one without a trace never, one with its old trace until the new one is there", { timeout: 60_000 }, async () => {
    const workspace = temp()
    const tools = processToolchain({ path: jealous(), source: "PATH" })
    const stop = new AbortController()
    const first = tools.buildAsync!(workspace, ["600"], { signal: stop.signal }).catch((error: unknown) => error)
    try {
      await until(() => existsSync(join(workspace, "busy")))
      moduleOf(workspace, 5, 1)
      moduleOf(workspace, 1, null, "Fresh")
      const answered = tools.buildAsync!(workspace, ["built"])
      expect(await Promise.race([answered, new Promise((done) => setTimeout(() => done("it waits"), 20_000))])).toMatchObject({ lines: ["nothing to do", "late"] })
      moduleOf(workspace, 1, -600, "Again")
      const second = tools.buildAsync!(workspace, ["built"])
      await new Promise((done) => setTimeout(done, 4000))
      moduleOf(workspace, 1, 1, "Again")
      expect(await Promise.race([second, new Promise((done) => setTimeout(() => done("it waits"), 20_000))])).toMatchObject({ lines: ["nothing to do", "late"] })
      expect([existsSync(join(workspace, "busy")), started(workspace)], "the first one is still at work").toEqual([true, 1])
    } finally {
      stop.abort()
      await first
    }
  })

  it("a target that the other one builds again waits for it, in the real Lake, also when its source is again what it was", { timeout: 120_000 }, async () => {
    const workspace = temp()
    const put = (text: string): void => writeFileSync(join(workspace, "W.lean"), text)
    writeFileSync(join(workspace, "lean-toolchain"), readFileSync(join(REPO, "lean-toolchain"), "utf8"))
    writeFileSync(join(workspace, "lakefile.toml"), 'name = "w"\n[[lean_lib]]\nname = "W"\n')
    const tools = processToolchain(resolveLake())
    const [olean, was] = [join(workspace, ".lake/build/lib/lean/W.olean"), "def a := 1\n"]
    put(was)
    expect(tools.build(workspace, ["W"]).exit).toBe(0)
    const first = readFileSync(olean, "utf8")
    put("def a := 2\n#eval (do while !(← System.FilePath.pathExists \"go\") do IO.sleep 50 : IO Unit)\n")
    let ended = false
    const other = tools.buildAsync!(workspace, ["W"]).then((run) => ((ended = true), run))
    await until(() => !existsSync(olean))
    put(was)
    const asked = tools.buildAsync!(workspace, ["W"]).then((run) => [ended, run.exit])
    await new Promise((done) => setTimeout(done, 2000))
    writeFileSync(join(workspace, "go"), "")
    expect(await asked).toEqual([true, 0])
    expect((await other).exit).toBe(0)
    expect(readFileSync(olean, "utf8") === first, "the answer is about the source as it is now").toBe(true)
  })

  it("where the lock cannot be taken, lake runs without it", async () => {
    // A file system that refuses it, a flock that does not know an option, and one that says `held` for that.
    for (const ends of ["echo 'flock: .: No locks available' >&2; exit 71", "exit 64", "exit 1"]) {
      const [bin, workspace] = [temp(), temp()]
      exe(join(bin, "flock"), ends)
      vi.stubEnv("PATH", `${bin}:${(globalThis as unknown as { readonly process: { readonly env: Readonly<Record<string, string>> } }).process.env.PATH}`)
      try {
        const lake = exe(join(temp(), "lake"), "echo ran")
        for (const tools of [processToolchain({ path: lake, source: "PATH" }), boundedToolchain({ path: lake, source: "PATH" }, { timeoutMs: 60_000 })]) {
          expect(tools.build(workspace, ["x"]), ends).toEqual({ exit: 0, diagnostics: [], lines: ["ran"] })
          expect((await tools.buildAsync!(workspace, ["x"])).lines, ends).toEqual(["ran"])
        }
      } finally {
        vi.unstubAllEnvs()
      }
    }
  })

  it("a lake that is not there is named, not the lock", () => {
    expect(() => processToolchain({ path: "/nonexistent/lake", source: "PATH" }).build(temp(), ["x"])).toThrow(/could not run lake.*ENOENT/)
  })
})

// T-P6-701: two projects that use one library, which each build made at once in the folder of the library, and one project was refused.
describe.runIf(PROC.platform === "linux")("builds of two workspaces that require one package, in the real Lake", { timeout: 120_000 }, () => {
  /** Packages side by side in a new folder: each with one module of its name in capitals, and the paths of what it requires. */
  const setting = (packages: Readonly<Record<string, { readonly requires?: readonly string[]; readonly text: (at: string) => string }>>): string => {
    const at = temp()
    for (const [name, { requires = [], text }] of Object.entries(packages)) {
      mkdirSync(join(at, name))
      writeFileSync(join(at, name, "lean-toolchain"), readFileSync(join(REPO, "lean-toolchain"), "utf8"))
      const tables = requires.map((path) => `[[require]]\nname = "${path.split("/").at(-1)!.slice(0, 1)}"\npath = "${path}"\n`)
      writeFileSync(join(at, name, "lakefile.toml"), `name = "${name}"\n${tables.join("")}[[lean_lib]]\nname = "${name.toUpperCase()}"\n`)
      writeFileSync(join(at, name, `${name.toUpperCase()}.lean`), text(at))
    }
    return at
  }
  /** What a module does while it is built, `once` at a time: a second one at the same moment is an error. Each time leaves a line. */
  const alone = (at: string, name: string, ms = 700): string =>
    `#eval (do IO.FS.createDir "${at}/${name}-busy"; IO.FS.withFile "${at}/${name}-made" .append (·.putStrLn "x"); IO.sleep ${ms}; IO.FS.removeDir "${at}/${name}-busy" : IO Unit)\n`
  /** Leaves the sign `mine` and waits for `other`, 40 s at most. */
  const meets = (at: string, mine: string, other: string): string =>
    `#eval (do IO.FS.writeFile "${at}/${mine}" ""; (for _ in [0:800] do (unless (← System.FilePath.pathExists "${at}/${other}") do IO.sleep 50)); (unless (← System.FilePath.pathExists "${at}/${other}") do throw (IO.userError "nobody came")) : IO Unit)\n`
  const made = (at: string, name: string): number => (existsSync(join(at, `${name}-made`)) ? readFileSync(join(at, `${name}-made`), "utf8").length / 2 : 0)
  const tools = (): LeanToolchain => processToolchain(resolveLake())
  const until = async (holds: () => boolean): Promise<void> => {
    for (let i = 0; !holds(); i++) {
      if (i > 800) throw new Error("not in 40 s")
      await new Promise((done) => setTimeout(done, 50))
    }
  }

  it.each([["by its path", "../l"], ["one of them through a link", "../links/l"]])("make its modules once, one after the other: %s", async (_, path) => {
    const at = setting({ l: { text: (dir) => alone(dir, "l") }, a: { requires: ["../l"], text: () => "import L\n" }, b: { requires: [path], text: () => "import L\n" } })
    mkdirSync(join(at, "links"))
    symlinkSync("../l", join(at, "links/l"))
    const runs = await Promise.all(["a", "b"].map((name) => tools().buildAsync!(join(at, name), [name.toUpperCase()])))
    expect(runs.map((run) => run.exit), JSON.stringify(runs)).toEqual([0, 0])
    expect(made(at, "l")).toBe(1)
    // What the question beforehand made is not there for the build, which says so itself.
    expect(runs.map((run) => run.lines.some((line) => line.includes("no previous manifest")))).toEqual([true, true])
  })

  it("take the locks of two packages in one order, whatever the order of their lakefiles", async () => {
    const both = { x: { text: (dir: string) => alone(dir, "x") }, y: { text: (dir: string) => alone(dir, "y") } }
    const at = setting({ ...both, a: { requires: ["../x", "../y"], text: () => "import X\nimport Y\n" }, z: { requires: ["../y", "../x"], text: () => "import Y\nimport X\n" } })
    const runs = await Promise.all(["a", "z"].map((name) => tools().buildAsync!(join(at, name), [name.toUpperCase()])))
    expect(runs.map((run) => run.exit), JSON.stringify(runs)).toEqual([0, 0])
    expect([made(at, "x"), made(at, "y")]).toEqual([1, 1])
  })

  it("run beside each other when they share nothing, and when what they share is built", async () => {
    const own = (path: string | null) => ({
      l: { text: () => "def l := 1\n" },
      a: { requires: path === null ? [] : [path], text: (dir: string) => `${path === null ? "" : "import L\n"}${meets(dir, "a-here", "b-here")}` },
      b: { requires: path === null ? [] : [path], text: (dir: string) => `${path === null ? "" : "import L\n"}${meets(dir, "b-here", "a-here")}` },
    })
    for (const path of [null, "../l"]) {
      const at = setting(own(path))
      expect(tools().build(join(at, "l"), ["L"]).exit).toBe(0)
      const runs = await Promise.all(["a", "b"].map((name) => tools().buildAsync!(join(at, name), [name.toUpperCase()])))
      expect(runs.map((run) => run.exit), `${path} ${JSON.stringify(runs)}`).toEqual([0, 0])
    }
  })

  it("wait for no lock of the package when nothing of it is to be made, and begin when the one that made it is killed", async () => {
    const at = setting({
      l: { text: () => "def l := 1\n" },
      m: { text: (dir) => `${alone(dir, "m", 0)}#eval (do while !(← System.FilePath.pathExists "${dir}/go") do IO.sleep 50 : IO Unit)\n` },
      a: { requires: ["../l", "../m"], text: () => "import M\n" },
      b: { requires: ["../l", "../m"], text: () => "import L\n" },
      c: { requires: ["../m"], text: () => "import M\n" },
    })
    const stop = new AbortController()
    const first = tools().buildAsync!(join(at, "a"), ["A"], { signal: stop.signal }).catch((error: unknown) => error)
    try {
      await until(() => made(at, "m") === 1)
      // `A` holds the locks of both packages. The first build of `B` has to make `L`; so it is made here, as another program would.
      execFileSync(resolveLake().path, ["build", "L"], { cwd: join(at, "l"), encoding: "utf8", timeout: 60_000, killSignal: "SIGKILL" } as never)
      for (const round of ["it makes its own module", "all is built"]) expect((await tools().buildAsync!(join(at, "b"), ["B"])).exit, round).toBe(0)
      let ended = false
      const last = tools().buildAsync!(join(at, "c"), ["C"]).then((run) => ((ended = true), run))
      await new Promise((done) => setTimeout(done, 2000))
      expect([ended, made(at, "m")], "it waits").toEqual([false, 1])
      stop.abort()
      expect(await first).toBeInstanceOf(LeanToolchainError)
      writeFileSync(join(at, "go"), "")
      rmSync(join(at, "m-busy"), { recursive: true, force: true })
      expect((await last).exit).toBe(0)
      expect(made(at, "m")).toBe(2)
    } finally {
      stop.abort()
      await first
    }
  })
})
