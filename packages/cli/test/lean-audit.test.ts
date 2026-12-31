import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { markOf } from "../src/lean/compiled.ts"
import { auditPackages, readLakefile } from "../src/lean/index.ts"
import { auditLibrary, formatAuditFinding, introspect } from "../src/lean/judge.ts"
import type { LeanDiagnostic, LeanInspection, LeanProgram, LeanToolchain } from "../src/lean/index.ts"
import type { LeanAuditFinding } from "../src/lean/judge.ts"

/* T-PIPE-02: the Lean audit returns data. No Lean is needed: the toolchain
 * is a stub that answers `inspect` with the report of the audit program,
 * and the workspaces are throwaway directories. The real kernel audit (every
 * red gate) is `axiom-audit.test.ts`. */

const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})
const workspace = (files: Readonly<Record<string, string>>): string => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-lean-audit-"))
  scratch.push(dir)
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(join(dir, file, ".."), { recursive: true })
    writeFileSync(join(dir, file), text)
  }
  return dir
}

const SUMMARY = { modules: 1, declarations: 3, replayed: 3, skipped: 0, replayMs: 7, moduleNames: ["L"] }
const summaryLine = (s: object = SUMMARY): string => `TSL_AUDIT_SUMMARY ${JSON.stringify(s)}`
const findingLine = (kind: string, decl: string | null, module: string | null, detail: string): string => `TSL_AUDIT ${JSON.stringify({ kind, decl, module, detail })}`
const diagnostic = (file: string, line: number, severity: LeanDiagnostic["severity"], message: string): LeanDiagnostic => ({ file, line, column: 1, severity, message })

/** A toolchain whose `inspect` answers `run` and records the programs it was asked to run. */
function stub(run: Partial<LeanInspection>): LeanToolchain & { readonly programs: LeanProgram[]; readonly workspaces: string[] } {
  const programs: LeanProgram[] = []
  const workspaces: string[] = []
  return {
    id: "stub",
    programs,
    workspaces,
    build: () => ({ exit: 0, diagnostics: [], lines: [] }),
    elaborate: () => {
      throw new Error("not used")
    },
    inspect: (ws, program) => {
      programs.push(program)
      workspaces.push(ws)
      return { exit: 0, diagnostics: [], lines: [], report: [], ...run }
    },
    version: () => "Lean (version 4.34.0)",
  }
}

const LIB = 'name = "t"\n\n[[lean_lib]]\nname = "L"\n'
const texts = (findings: readonly LeanAuditFinding[]): string[] => findings.map(formatAuditFinding)

describe("readLakefile: the one lakefile.toml reader", () => {
  it("reads the package name, the libraries with their srcDir, every srcDir, and the [[require]] tables", () => {
    const dir = workspace({
      "lakefile.toml": [
        'name = "pkg"',
        "",
        "[[require]]",
        'name = "dep"',
        'path = "../dep"',
        "",
        "[[lean_lib]]",
        'name = "A"',
        'srcDir = "lean"',
        "",
        "[[lean_exe]]",
        'name = "exe"',
        'srcDir = "tools"',
        "",
        "[[lean_lib]]",
        'name = "B"',
        "",
      ].join("\n"),
    })
    const lakefile = readLakefile(dir)
    expect(lakefile.name).toBe("pkg")
    expect(lakefile.libraries.map((l) => `${l.name}@${l.srcDir}`)).toEqual(["A@lean", "B@."])
    expect(lakefile.srcDirs).toEqual([".", "lean", "tools"])
    expect(lakefile.requires).toEqual([{ name: "dep", path: "../dep" }])
    expect(lakefile.forbiddenKeys).toEqual([])
  })

  it("takes the package name from the text before the first table only", () => {
    expect(readLakefile(workspace({ "lakefile.toml": '[[lean_lib]]\nname = "L"\n\n[x]\nname = "late"\n' })).name).toBeNull()
  })

  it("a missing lakefile.toml throws the file system's message", () => {
    expect(() => readLakefile(workspace({ "x.txt": "" }))).toThrow("ENOENT: no such file or directory, open 'lakefile.toml'")
  })
})

describe("auditPackages: a refused lakefile key is found however it is spelled, and only where it is a key", () => {
  const lib = '[[lean_lib]]\nname = "L"\n'
  const dep = (lakefile: string): Readonly<Record<string, string>> => ({ "dep/lakefile.toml": lakefile })
  const cases: ReadonlyArray<readonly [string, string, RegExp | null, Readonly<Record<string, string>>?]> = [
    ["subtable", `${lib}\n[lean_lib.leanOptions]\nmaxHeartbeats = 0\n`, /^lakefile\.toml: leanOptions is not allowed/],
    ["dotted", `${lib}leanOptions.maxHeartbeats = 0\n`, /leanOptions is not allowed/],
    ["quoted", `${lib}"moreLeanArgs" = ["-DmaxHeartbeats=0"]\n`, /moreLeanArgs is not allowed/],
    ["literal", `${lib}'weakLeanArgs' = []\n`, /weakLeanArgs is not allowed/],
    ["escape-u", `${lib}"more\\u004CeanArgs" = []\n`, /moreLeanArgs is not allowed/],
    ["escape-U", `${lib}"plu\\U00000067ins" = []\n`, /plugins is not allowed/],
    ["inline", `${lib}x = { dynlibs = [] }\n`, /dynlibs is not allowed/],
    ["package", `leanOptions = { maxHeartbeats = 0 }\n${lib}`, /leanOptions is not allowed/],
    ["precompile", `${lib}precompileModules = true\n`, /precompileModules is not allowed/],
    ["extra-deps", `${lib}extraDepTargets = ["x"]\n`, /extraDepTargets is not allowed/],
    ["server-args", `${lib}moreServerArgs = []\n`, /moreServerArgs is not allowed/],
    ["needs", `${lib}needs = ["x"]\n`, /needs is not allowed/],
    ["globs", `${lib}globs = ["L.+"]\n`, /globs is not allowed/],
    // A dependency is followed: located, configured by lakefile.toml, and
    // checked like the package itself (its modules are then audited).
    ["require-missing", `${lib}\n[[require]]\nname = "dep"\npath = "dep"\n`, /^lakefile\.toml: the dependency dep cannot be located/],
    ["require-lean", `${lib}\n[[require]]\nname = "dep"\npath = "dep"\n`, /^dep\/lakefile\.lean: a Lean lakefile runs arbitrary code/, { "dep/lakefile.lean": "import Lake\n" }],
    ["require-key", `${lib}\n[[require]]\nname = "dep"\npath = "dep"\n`, /^dep\/lakefile\.toml: moreLeanArgs is not allowed/, dep('name = "dep"\nmoreLeanArgs = []\n')],
    ["require-inline", `require = [{ name = "dep", path = "dep" }]\n${lib}`, /require is not allowed as "require"/, dep('name = "dep"\n')],
    // Values and comments that mention the keys are not keys.
    ["values", `description = "no leanOptions, no [[require]]"\n# moreLeanArgs = []\n${lib}`, null],
  ]
  for (const [name, lakefile, expected, files] of cases) {
    it(name, () => {
      const dir = workspace({ "lakefile.toml": `name = "toml"\n\n${lakefile}`, ...files })
      const { findings } = auditPackages(dir)
      if (expected === null) expect(findings).toEqual([])
      else expect(texts(findings).join("\n")).toMatch(expected)
    })
  }

  it("lists the audited package first, then each required package once, relative to the workspace", () => {
    const dir = workspace({
      "lakefile.toml": `name = "root"\n\n${lib}\n[[require]]\nname = "dep"\npath = "dep"\n\n[[require]]\nname = "again"\npath = "dep"\n`,
      "dep/lakefile.toml": 'name = "dep"\n',
    })
    expect(auditPackages(dir)).toEqual({ findings: [], packages: [".", "dep"] })
  })

  it("a missing lakefile.toml and a lakefile.lean are findings with today's text", () => {
    const { findings } = auditPackages(workspace({ "lakefile.lean": "import Lake\n" }))
    expect(findings.map((f) => f.kind)).toEqual(["lakefile-lean", "lakefile-missing"])
    expect(texts(findings)).toEqual([
      "lakefile.lean: a Lean lakefile runs arbitrary code at configuration time; the audited packages use lakefile.toml only",
      "lakefile.toml: missing; the audited packages are configured by lakefile.toml",
    ])
  })
})

describe("formatAuditFinding: today's text, for every kind", () => {
  const kernel = (kind: "shadow" | "redeclare" | "reserved" | "toolchain-name" | "replay" | "axiom" | "uses-axiom" | "unsafe" | "extension" | "unreadable-name", decl: string | null, module: string | null): LeanAuditFinding => ({ kind, decl, module, detail: "D" })
  const cases: ReadonlyArray<readonly [LeanAuditFinding, string]> = [
    [kernel("uses-axiom", "T.t", "T"), "T.t depends on disallowed axiom D"],
    [kernel("replay", "T.t", "T"), "kernel replay rejected T.t (module T): D"],
    [kernel("replay", "T.t", null), "kernel replay rejected T.t: D"],
    [kernel("axiom", "T.a", "T"), "T.a (module T): D"],
    [kernel("unsafe", "T.u", "T"), "T.u (module T): D"],
    [kernel("redeclare", "T.r", "T"), "T.r (module T): D"],
    [kernel("reserved", "T.r", "T"), "T.r (module T): D"],
    [kernel("unreadable-name", "T.n", "T"), "T.n (module T): D"],
    [kernel("toolchain-name", "r", "T"), "r (module T): D"],
    [{ kind: "toolchain-name", decl: "r", module: "T", detail: "D", line: 3, file: "T.lean" }, "T.lean:3: r (module T): D"],
    [kernel("shadow", null, "Lake.Util.Casing"), "module Lake.Util.Casing: D"],
    [kernel("extension", null, "M"), "module M: D"],
    [{ kind: "source-token", file: "lean/A.lean", line: 3, detail: 'forbidden Lean token "sorry"' }, 'lean/A.lean:3: forbidden Lean token "sorry"'],
    [{ kind: "source-attribute", file: "A.lean", line: 1, detail: 'forbidden Lean attribute "csimp"' }, 'A.lean:1: forbidden Lean attribute "csimp"'],
    [{ kind: "source-option", file: "A.lean", line: 2, detail: 'forbidden Lean option "debug.skipKernelTC"' }, 'A.lean:2: forbidden Lean option "debug.skipKernelTC"'],
    [{ kind: "unscannable", file: "A.lean", line: 1, detail: "the scan cannot lex this file: x; simplify the string literals" }, "A.lean:1: the scan cannot lex this file: x; simplify the string literals"],
    [{ kind: "lakefile-key", file: "lakefile.toml", detail: "needs is not allowed (why; key \"needs\")" }, 'lakefile.toml: needs is not allowed (why; key "needs")'],
    [{ kind: "lakefile-lean", file: "dep/lakefile.lean", detail: "runs code" }, "dep/lakefile.lean: runs code"],
    [{ kind: "lakefile-missing", file: "lakefile.toml", detail: "missing" }, "lakefile.toml: missing"],
    [{ kind: "unlocatable-dependency", file: "lakefile.toml", detail: "the dependency x cannot be located" }, "lakefile.toml: the dependency x cannot be located"],
    [{ kind: "module-source-missing", file: "M.lean", detail: "module M: no source file" }, "module M: no source file"],
    [{ kind: "incomplete", detail: "the kernel audit of L did not complete (exit 1):\ntail" }, "the kernel audit of L did not complete (exit 1):\ntail"],
  ]
  for (const [finding, text] of cases) it(`${finding.kind}: ${text.split("\n")[0]}`, () => expect(formatAuditFinding(finding)).toBe(text))
})

describe("auditLibrary with a stub toolchain", () => {
  it("a clean audit: the program is run as audit/KernelAudit.lean, in the workspace, and the summary is data", () => {
    const dir = workspace({ "lakefile.toml": LIB, "L.lean": "theorem L.t : True := trivial\n" })
    const tc = stub({ report: [summaryLine()] })
    const audit = auditLibrary(tc, dir, "L")
    expect(audit).toEqual({ library: "L", clean: true, findings: [], summary: SUMMARY, sourceFiles: 1 })
    expect(tc.workspaces).toEqual([dir])
    expect(tc.programs.map((p) => [p.name, p.file])).toEqual([["audit", "KernelAudit.lean"]])
    expect(tc.programs[0]!.text).toContain('let libs := #["L".toName]')
  })

  it("the findings come in the order the script has always printed them: workspace, kernel, missing modules, source scan", () => {
    const dir = workspace({
      "lakefile.toml": `name = "t"\nneeds = []\n\n[[lean_lib]]\nname = "L"\n`,
      "L.lean": "import Ghost\ntheorem L.t : True := by sorry\n",
    })
    const tc = stub({
      report: [
        findingLine("axiom", "L.a", "L", "an axiom declared outside the Lean toolchain"),
        findingLine("uses-axiom", "L.t", "L", "sorryAx"),
        summaryLine({ ...SUMMARY, moduleNames: ["L", "Ghost"] }),
      ],
    })
    const audit = auditLibrary(tc, dir, "L")
    expect(audit.clean).toBe(false)
    expect(audit.sourceFiles).toBe(1)
    expect(audit.findings.map((f) => f.kind)).toEqual(["lakefile-key", "axiom", "uses-axiom", "module-source-missing", "source-token"])
    expect(texts(audit.findings)).toEqual([
      'lakefile.toml: needs is not allowed (other build targets would run before the libraries are built; key "needs")',
      "L.a (module L): an axiom declared outside the Lean toolchain",
      "L.t depends on disallowed axiom sorryAx",
      "module Ghost: no source file under the audited packages' source directories (.); the scan cannot read it",
      'L.lean:2: forbidden Lean token "sorry"',
    ])
  })

  it("an audit that did not complete: the library's own files are still scanned, then one incomplete finding with the <audit> tail", () => {
    const dir = workspace({ "lakefile.toml": LIB, "L.lean": "run_cmd pure ()\n" })
    const tc = stub({
      exit: 1,
      diagnostics: [diagnostic("<audit>/KernelAudit.lean", 4, "error", "unknown module"), { ...diagnostic("<audit>/KernelAudit.lean", 5, "error", "Invalid field"), name: "lean.invalidField" }],
      lines: ["error: could not load"],
    })
    const audit = auditLibrary(tc, dir, "L")
    expect(audit.clean).toBe(false)
    expect(audit.summary).toBeNull()
    expect(audit.findings.map((f) => f.kind)).toEqual(["source-token", "incomplete"])
    expect(formatAuditFinding(audit.findings[1]!)).toBe(
      "the kernel audit of L did not complete (exit 1):\n<audit>/KernelAudit.lean:4:1: error: unknown module\n<audit>/KernelAudit.lean:5:1: error(lean.invalidField): Invalid field\nerror: could not load",
    )
  })

  it("only the last ten lines of the output are kept", () => {
    const dir = workspace({ "lakefile.toml": LIB, "L.lean": "def x := 1\n" })
    const lines = Array.from({ length: 14 }, (_, i) => `line ${i + 1}`)
    const audit = auditLibrary(stub({ exit: 1, lines }), dir, "L")
    expect(formatAuditFinding(audit.findings[0]!)).toBe(`the kernel audit of L did not complete (exit 1):\n${lines.slice(4).join("\n")}`)
  })

  it("a successful exit without exactly one summary is incomplete too", () => {
    const dir = workspace({ "lakefile.toml": LIB, "L.lean": "def x := 1\n" })
    expect(auditLibrary(stub({ report: [summaryLine(), summaryLine()] }), dir, "L").findings.map((f) => f.kind)).toEqual(["incomplete"])
    expect(auditLibrary(stub({}), dir, "L").clean).toBe(false)
    // A summary that Lean printed is no report.
    expect(auditLibrary(stub({ report: null, lines: [summaryLine()] }), dir, "L").findings.map((f) => f.kind)).toEqual(["incomplete"])
  })

  it("an unparsable marker line is an incomplete finding carrying the parser's message, never a throw", () => {
    const dir = workspace({ "lakefile.toml": LIB, "L.lean": "def x := 1\n" })
    const audit = auditLibrary(stub({ report: ["TSL_AUDIT {not json"] }), dir, "L")
    expect(audit.findings.map((f) => f.kind)).toEqual(["incomplete"])
    expect(audit.findings[0]!.kind === "incomplete" && audit.findings[0]!.detail.length > 0).toBe(true)
    expect(texts(auditLibrary(stub({ report: ["hello", summaryLine()] }), dir, "L").findings)).toEqual(["the report of the kernel audit has a line that is none of its own: hello"])
  })

  it("a library the lakefile does not declare, or one with no sources, is exactly one incomplete finding and no elaboration", () => {
    const dir = workspace({ "lakefile.toml": `${LIB}needs = []\n`, "Other.lean": "" })
    const tc = stub({ report: [summaryLine()] })
    const missing = auditLibrary(tc, dir, "Nope")
    expect(texts(missing.findings)).toEqual(["library Nope is not declared in lakefile.toml"])
    const empty = auditLibrary(tc, dir, "L")
    expect(texts(empty.findings)).toEqual(["no Lean sources found for L"])
    expect(tc.programs).toEqual([])
    const nolake = auditLibrary(tc, workspace({ "x.txt": "" }), "L")
    expect(texts(nolake.findings)).toEqual(["ENOENT: no such file or directory, open 'lakefile.toml'"])
  })

  it("paths are relative to the workspace, not to the process working directory; srcDir and required packages included", () => {
    const dir = workspace({
      "lakefile.toml": 'name = "t"\n\n[[lean_lib]]\nname = "L"\nsrcDir = "src"\n\n[[require]]\nname = "dep"\npath = "dep"\n',
      "src/L.lean": "import D\ndef a := 1\n",
      "dep/lakefile.toml": 'name = "dep"\n\n[[lean_lib]]\nname = "D"\n',
      "dep/D.lean": "theorem D.t : True := by sorry\n",
    })
    const audit = auditLibrary(stub({ report: [summaryLine({ ...SUMMARY, moduleNames: ["D", "L"] })] }), dir, "L")
    expect(audit.sourceFiles).toBe(2)
    expect(texts(audit.findings)).toEqual(['dep/D.lean:1: forbidden Lean token "sorry"'])
  })

  it("a module found under two source directories has both scanned", () => {
    const dir = workspace({
      "lakefile.toml": 'name = "t"\n\n[[lean_lib]]\nname = "L"\n\n[[lean_lib]]\nname = "M"\nsrcDir = "other"\n',
      "L.lean": "import M\n",
      "M.lean": "def m := 1\n",
      "other/M.lean": "def m := 2\n",
    })
    const audit = auditLibrary(stub({ report: [summaryLine({ ...SUMMARY, moduleNames: ["L", "M"] })] }), dir, "L")
    expect(audit.clean).toBe(true)
    expect(audit.sourceFiles).toBe(3)
  })
})

describe("introspect with a stub toolchain", () => {
  const request = { proofs: "P", corpusNames: ["Root.f"], root: "Root" }
  const kernel = { ok: true, checked: 4, error: null }

  it("reads the report alone, and runs introspection/Introspect.lean", () => {
    const tc = stub({
      // What Lean printed is no report, whoever printed it.
      diagnostics: [diagnostic("<introspection>/Introspect.lean", 9, "info", `TSL_KERNEL ${JSON.stringify(kernel)}`)],
      lines: [`TSL_KERNEL ${JSON.stringify(kernel)}`],
      report: [`TSL_KERNEL ${JSON.stringify(kernel)}`, `TSL_DECL ${JSON.stringify({ lean: "Root.f", present: false })}`],
    })
    const result = introspect(tc, "/ws", request)
    expect("failure" in result).toBe(false)
    if ("failure" in result) return
    expect(result.kernel).toEqual(kernel)
    expect(result.decls).toEqual([{ lean: "Root.f", present: false }])
    expect(tc.workspaces).toEqual(["/ws"])
    expect(tc.programs.map((p) => [p.name, p.file])).toEqual([["introspection", "Introspect.lean"]])
    expect(tc.programs[0]!.text).toContain('TslInspect.libraries #["P".toName, "Root".toName]')
  })

  it("no kernel result is no claim: kernel.ok is false", () => {
    const result = introspect(stub({}), "/ws", request)
    expect("failure" in result ? null : result.kernel).toEqual({ ok: false, checked: 0, error: "expected one kernel replay result, got 0" })
  })

  it("a failing run is the last five output lines, joined", () => {
    const result = introspect(stub({ exit: 1, diagnostics: [diagnostic("<introspection>/Introspect.lean", 1, "error", "first")], lines: ["a", "b", "c", "d", "e"] }), "/ws", request)
    expect(result).toEqual({ failure: "a | b | c | d | e" })
  })

  it("a report that is not whole is a failure, whatever the exit code; a line that is none of its own is never skipped", () => {
    expect(introspect(stub({ report: null }), "/ws", request)).toEqual({ failure: "the report is not whole (exit 0)" })
    expect(() => introspect(stub({ report: ["TSL_NOTHING {}"] }), "/ws", request)).toThrow(/a line that is none of its own: TSL_NOTHING/)
  })
})

it("the mark of a file has its bytes, its inode, its size and the time of its last change", () => {
  const stat = { ino: 1n, size: 2n, ctimeNs: 3n }
  const marks = [markOf(new TextEncoder().encode("ab"), stat), markOf(new TextEncoder().encode("ac"), stat), markOf(new TextEncoder().encode("ab"), { ...stat, ino: 2n }), markOf(new TextEncoder().encode("ab"), { ...stat, size: 3n }), markOf(new TextEncoder().encode("ab"), { ...stat, ctimeNs: 4n })]
  expect(new Set(marks).size).toBe(5)
  expect(markOf(new TextEncoder().encode("ab"), { ...stat })).toBe(marks[0])
})
