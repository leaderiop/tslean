import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { SCENARIO_FORMAT, UnrecordedLeanCall, checkingToolchain, decodeScenario, encodeScenario, libraryIsBuilt, materializeScenario, noAnswers, normalizeInspection, normalizeRun, recordedToolchain, recordingToolchain, sha256 } from "../src/lean/recording.ts"
import type { LeanProgram, LeanRun, LeanToolchain } from "../src/lean/index.ts"
import type { LeanAudit } from "../src/lean/judge.ts"
import type { LeanScenario, RecordedCall } from "../src/lean/recording.ts"
import { DRIVERS } from "./fixtures/lean/drivers.ts"
import type { LeanStepsResult } from "./fixtures/lean/drivers.ts"

/* T-PIPE-03: the recorded Lean scenarios at the step-sequence interface. No
 * Lean is touched: the adapter contracts run on stub toolchains, and each
 * committed scenario is replayed through its driver under
 * `recordedToolchain`. That the recordings equal the real toolchain's answers
 * is `node scripts/lean-scenarios.mjs --check` (check step 81), not a test. */

const REPO = resolve(import.meta.dirname, "../../..")
const SCENARIO_DIR = join(REPO, "packages/cli/test/fixtures/lean")

const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})
const temp = (): string => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-scenario-test-"))
  scratch.push(dir)
  return dir
}

const run = (over: Partial<LeanRun> = {}): LeanRun => ({ exit: 0, diagnostics: [], lines: [], ...over })
const diag = (file: string, line: number, message: string, severity: "error" | "warning" | "info" = "error", column = 1) => ({ file, line, column, severity, message })
const program: LeanProgram = { name: "audit", file: "KernelAudit.lean", text: "#eval 1" }

const synthetic = (calls: readonly RecordedCall[], files: Readonly<Record<string, string>> = {}): LeanScenario => ({
  format: SCENARIO_FORMAT,
  name: "synthetic",
  description: "d",
  driver: "lean-steps",
  args: {},
  toolchain: "leanprover/lean4:4.34.0\n",
  files,
  calls,
})

const ANSWER = run({ exit: 1, diagnostics: [diag("A.lean", 3, "bad")], lines: ["error: build failed"] })
const CALLS: readonly RecordedCall[] = [
  { op: "build", workspace: ".", targets: ["A", "B"], result: ANSWER },
  { op: "elaborate", workspace: ".", program: { name: program.name, file: program.file, sha256: sha256(program.text) }, result: run({ lines: ["hello"] }) },
  { op: "inspect", workspace: ".", program: { name: program.name, file: program.file, sha256: sha256(program.text) }, result: { ...run(), report: ["TSL_AUDIT x"] } },
  { op: "version", workspace: "{{repo}}", result: "Lean (version 4.34.0, arm64)" },
]

/** A toolchain that answers from fixed runs and counts its calls. */
function stub(answers: { build?: LeanRun; elaborate?: LeanRun; report?: readonly string[]; version?: string } = {}): LeanToolchain & { readonly asked: string[] } {
  const asked: string[] = []
  return {
    id: "stub",
    asked,
    build(workspace, targets) {
      asked.push(`build ${workspace} ${targets.join(",")}`)
      return answers.build ?? run()
    },
    elaborate(workspace, p) {
      asked.push(`elaborate ${workspace} ${p.name}`)
      return answers.elaborate ?? run()
    },
    inspect(workspace, p) {
      asked.push(`inspect ${workspace} ${p.name}`)
      return { ...run(), report: [...(answers.report ?? [])] }
    },
    version(workspace) {
      asked.push(`version ${workspace}`)
      return answers.version ?? "Lean (version 4.34.0)"
    },
  }
}

describe("the tsl-lean-scenario/0 format", () => {
  const s = synthetic(CALLS, { "lakefile.toml": 'path = "{{repo}}"\n', "sub/B.lean": "def b := 1\n" })

  it("encodes canonically and decodes to what was encoded", () => {
    const text = encodeScenario(s)
    expect(text.endsWith("}\n")).toBe(true)
    expect(decodeScenario(text)).toEqual(s)
    expect(encodeScenario(decodeScenario(text))).toBe(text)
    // `files` are sorted by path, whatever the order they were given in.
    const shuffled = { ...s, files: { "sub/B.lean": "def b := 1\n", "lakefile.toml": 'path = "{{repo}}"\n' } }
    expect(encodeScenario(shuffled)).toBe(text)
  })

  it("refuses an unknown key at any level, a missing key, and another format", () => {
    const doc = JSON.parse(encodeScenario(s)) as Record<string, unknown>
    expect(() => decodeScenario(JSON.stringify({ ...doc, extra: 1 }))).toThrow(/unknown key "extra"/)
    const { description: _description, ...without } = doc
    expect(() => decodeScenario(JSON.stringify(without))).toThrow(/missing key "description"/)
    expect(() => decodeScenario(JSON.stringify({ ...doc, format: "tsl-lean-scenario/1" }))).toThrow(/format/)
    const calls = doc.calls as Record<string, unknown>[]
    const result = calls[0]!.result as Record<string, unknown>
    expect(() => decodeScenario(JSON.stringify({ ...doc, calls: [{ ...calls[0], result: { ...result, extra: 1 } }] }))).toThrow(/calls\[0\]\.result: unknown key "extra"/)
    expect(() => decodeScenario(JSON.stringify({ ...doc, calls: [{ ...calls[0], op: "teleport" }] }))).toThrow(/op/)
  })

  it("refuses an absolute workspace, a malformed digest, and a file outside the scenario directory", () => {
    const doc = JSON.parse(encodeScenario(s)) as { calls: Record<string, unknown>[]; files: Record<string, string> }
    expect(() => decodeScenario(JSON.stringify({ ...doc, calls: [{ ...doc.calls[0], workspace: "/tmp/x" }] }))).toThrow(/never an absolute path/)
    const elaborate = doc.calls[1] as { program: Record<string, unknown> }
    expect(() => decodeScenario(JSON.stringify({ ...doc, calls: [{ ...doc.calls[1], program: { ...elaborate.program, sha256: "abc" } }] }))).toThrow(/sha256/)
    for (const bad of ["../x", "/etc/passwd", "a/../b", ".lake/build/x", "a//b", ""]) {
      expect(() => decodeScenario(JSON.stringify({ ...doc, files: { [bad]: "x" } })), bad).toThrow(/files:/)
    }
  })

  it("materializes every file with the repository path in place of {{repo}}", () => {
    const dir = temp()
    expect(materializeScenario(s, join(dir, "w"), { repo: "/the/repo" })).toBe(join(dir, "w"))
    expect(readFileSync(join(dir, "w/lakefile.toml"), "utf8")).toBe('path = "/the/repo"\n')
    expect(readFileSync(join(dir, "w/sub/B.lean"), "utf8")).toBe("def b := 1\n")
  })
})

describe("normalizeRun", () => {
  const dir = "/tmp/tsl-scenario-x1"
  const repo = "/work/effect-lean"
  const raw = run({
    exit: 1,
    diagnostics: [
      diag("B.lean", 4, "zeta", "error", 2),
      diag("A.lean", 9, `see ${dir}/A.lean and ${repo}/lean/TsLean.lean`),
      diag("A.lean", 2, "alpha"),
      diag("A.lean", 2, "alpha", "warning"),
    ],
    lines: [
      "✔ [3/7] Built TsLean.Num (1.2s)",
      "✖ [4/7] Building ScratchProofs",
      "⚠ [5/7] Built X",
      "trace: .> LEAN_PATH=…",
      "Build completed successfully (7 jobs).",
      "error: build failed",
      `TSL_KERNEL {"checked":43,"ok":true}`,
      `TSL_AUDIT_SUMMARY {"declarations":3235,"modules":99,"replayMs":1234}`,
      `searched ${dir} and ${repo}, ${dir}/.lake`,
      "no directory /home/x/.elan/toolchains/leanprover--lean4---v4.34.0/lib/lean",
    ],
  })

  it("drops lake's progress, spells dir and repo as . and {{repo}}, zeroes the volatile counters", () => {
    const n = normalizeRun(raw, { dir, repo })
    expect(n.lines).toEqual([
      "error: build failed",
      `TSL_KERNEL {"checked":0,"ok":true}`,
      `TSL_AUDIT_SUMMARY {"declarations":0,"modules":0,"replayMs":0}`,
      "searched . and {{repo}}, ./.lake",
      "no directory {{sysroot}}/lib/lean",
    ])
    expect(n.exit).toBe(1)
    expect(n.diagnostics.find((d) => d.line === 9)!.message).toBe("see ./A.lean and {{repo}}/lean/TsLean.lean")
  })

  it("sorts diagnostics by (file, line, column, severity, message), unless asked to keep the order", () => {
    const sorted = normalizeRun(raw, { dir, repo }).diagnostics.map((d) => `${d.file}:${d.line}:${d.column}:${d.severity}`)
    expect(sorted).toEqual(["A.lean:2:1:error", "A.lean:2:1:warning", "A.lean:9:1:error", "B.lean:4:2:error"])
    const kept = normalizeRun(raw, { dir, repo, sortDiagnostics: false }).diagnostics.map((d) => d.file)
    expect(kept).toEqual(["B.lean", "A.lean", "A.lean", "A.lean"])
  })

  it("is the same for the same answer in another directory, and is idempotent", () => {
    const move = (t: string): string => t.split(dir).join("/var/tmp/other-dir")
    const moved = { ...raw, lines: raw.lines.map(move), diagnostics: raw.diagnostics.map((d) => ({ ...d, message: move(d.message) })) }
    const again = normalizeRun(moved, { dir: "/var/tmp/other-dir", repo })
    expect(again).toEqual(normalizeRun(raw, { dir, repo }))
    const once = normalizeRun(raw, { dir, repo })
    expect(normalizeRun(once, { dir, repo })).toEqual(once)
  })

  it("keeps only the scenario's own modules in the audit summary: a new repository module changes nothing, a missing own module does", () => {
    const summary = (names: readonly string[]) => ({ ...run(), report: [`TSL_AUDIT_SUMMARY ${JSON.stringify({ declarations: 5, moduleNames: names, modules: names.length, replayMs: 3, replayed: 4, skipped: 1 })}`] })
    const own = (f: string): boolean => f === "ScratchProofs.lean"
    const norm = (names: readonly string[]) => normalizeInspection(summary(names), { dir, repo, ownFile: own })
    const base = norm(["ScratchProofs", "TsLean", "TsLean.Num"])
    expect(norm(["ScratchProofs", "TsLean", "TsLean.NewModule", "TsLean.Num", "TsLeanCorpus.New"])).toEqual(base)
    expect(base.report![0]).toContain('"moduleNames":["ScratchProofs"]')
    expect(norm(["TsLean", "TsLean.Num"])).not.toEqual(base)
    // Without a notion of ownership the line is only counter-normalized.
    expect(normalizeInspection(summary(["TsLean"]), { dir, repo }).report![0]).toContain('"moduleNames":["TsLean"]')
  })

  it("drops the warnings of files the scenario does not own, never an error", () => {
    const n = normalizeRun(run({ diagnostics: [diag("lean/TsLean/Fixpoint.lean", 89, "deprecated", "warning"), diag("lean/TsLean/Fixpoint.lean", 90, "broken", "error"), diag("Own.lean", 1, "w", "warning"), diag("<audit>/KernelAudit.lean", 1, "i", "info")] }), {
      dir,
      repo,
      ownFile: (f) => f === "Own.lean",
    })
    expect(n.diagnostics.map((d) => d.message)).toEqual(["i", "w", "broken"])
  })
})

describe("recordedToolchain", () => {
  const s = synthetic(CALLS)
  const repo = "/the/repo"
  const dir = "/tmp/scn"
  const make = () => recordedToolchain(s, dir, { repo })

  it("answers the recorded calls, in order, and never runs anything", () => {
    const tc = make()
    expect(tc.id).toBe("recorded:synthetic")
    expect(tc.build(dir, ["A", "B"])).toEqual(ANSWER)
    expect(tc.elaborate(dir, program)).toEqual((CALLS[1] as Extract<RecordedCall, { op: "elaborate" }>).result)
    expect(tc.inspect(dir, program)).toEqual((CALLS[2] as Extract<RecordedCall, { op: "inspect" }>).result)
    expect(tc.version(repo)).toBe("Lean (version 4.34.0, arm64)")
  })

  it("refuses a different target list, program text, file or name, op, or workspace", () => {
    const refusal = (f: (tc: LeanToolchain) => unknown): UnrecordedLeanCall => {
      try {
        f(make())
      } catch (e) {
        if (e instanceof UnrecordedLeanCall) return e
        throw e
      }
      throw new Error("expected UnrecordedLeanCall")
    }
    expect(refusal((tc) => tc.build(dir, ["A"])).index).toBe(0)
    expect(refusal((tc) => tc.build(dir, ["B", "A"])).expected).toEqual(CALLS[0])
    expect(refusal((tc) => tc.build(repo, ["A", "B"])).message).toMatch(/not recorded/)
    expect(refusal((tc) => tc.elaborate(dir, program)).actual).toMatchObject({ op: "elaborate" })
    expect(refusal((tc) => tc.version(dir)).index).toBe(0)
    const later = (f: (tc: LeanToolchain) => unknown): UnrecordedLeanCall => {
      const tc = make()
      tc.build(dir, ["A", "B"])
      try {
        f(tc)
      } catch (e) {
        if (e instanceof UnrecordedLeanCall) return e
        throw e
      }
      throw new Error("expected UnrecordedLeanCall")
    }
    expect(later((tc) => tc.elaborate(dir, { ...program, text: "#eval 2" })).index).toBe(1)
    expect(later((tc) => tc.elaborate(dir, { ...program, file: "Other.lean" })).index).toBe(1)
    expect(later((tc) => tc.elaborate(dir, { ...program, name: "other" })).index).toBe(1)
    expect(later((tc) => tc.elaborate(repo, program)).index).toBe(1)
    expect(later((tc) => tc.version(dir)).index).toBe(1)
  })

  it("a refused call does not consume the recorded one; a call past the end is refused", () => {
    const tc = make()
    expect(() => tc.build(dir, ["Nope"])).toThrow(UnrecordedLeanCall)
    expect(tc.build(dir, ["A", "B"])).toEqual(ANSWER)
    tc.elaborate(dir, program)
    expect(() => tc.elaborate(dir, program)).toThrow(UnrecordedLeanCall)
    tc.inspect(dir, program)
    tc.version(repo)
    try {
      tc.version(repo)
      throw new Error("expected UnrecordedLeanCall")
    } catch (e) {
      expect(e).toBeInstanceOf(UnrecordedLeanCall)
      expect((e as UnrecordedLeanCall).index).toBe(4)
      expect((e as UnrecordedLeanCall).expected).toBeNull()
    }
  })

  it("refuses a workspace that is neither the scenario directory nor the repository", () => {
    expect(() => make().build("/somewhere/else", ["A", "B"])).toThrow(/not in \/somewhere\/else/)
  })
})

describe("recordingToolchain and checkingToolchain", () => {
  const dir = "/tmp/scn-rec"
  const repo = "/the/repo"

  it("records every call, normalized, in the order made, and returns the inner answer untouched", () => {
    const inner = stub({ build: run({ lines: ["✔ [1/1] Built A", `at ${dir}/A.lean`, "ok"] }), version: "Lean (version 4.34.0)" })
    const rec = recordingToolchain(inner, dir, { repo })
    const answer = rec.build(dir, ["A"])
    expect(answer.lines).toContain("✔ [1/1] Built A")
    rec.elaborate(dir, program)
    rec.version(repo)
    expect(rec.calls).toEqual([
      { op: "build", workspace: ".", targets: ["A"], result: run({ lines: ["at ./A.lean", "ok"] }) },
      { op: "elaborate", workspace: ".", program: { name: "audit", file: "KernelAudit.lean", sha256: sha256(program.text) }, result: run() },
      { op: "version", workspace: "{{repo}}", result: "Lean (version 4.34.0)" },
    ])
    expect(inner.asked).toEqual([`build ${dir} A`, `elaborate ${dir} audit`, `version ${repo}`])
  })

  it("keeps an elaboration's diagnostics in the order Lean printed them and sorts a build's", () => {
    const out = [diag("B.lean", 1, "b"), diag("A.lean", 1, "a")]
    const rec = recordingToolchain(stub({ build: run({ diagnostics: out }), elaborate: run({ diagnostics: out }) }), dir, { repo })
    rec.build(dir, ["X"])
    rec.elaborate(dir, program)
    expect(rec.calls.map((c) => (c.op === "version" ? [] : c.result.diagnostics.map((d) => d.file)))).toEqual([["A.lean", "B.lean"], ["B.lean", "A.lean"]])
  })

  it("a scenario keeps the name that Lean gives an error, and refuses one that is no text (T-P6-775)", () => {
    const named = { ...diag("A.lean", 1, "Invalid field `foo`"), name: "lean.invalidField" }
    const text = encodeScenario(synthetic([{ op: "build", workspace: ".", targets: [], result: run({ exit: 1, diagnostics: [named] }) }]))
    expect((decodeScenario(text).calls[0] as Extract<RecordedCall, { op: "build" }>).result.diagnostics).toEqual([named])
    expect(() => decodeScenario(text.replace('"lean.invalidField"', "1"))).toThrow(/name: expected a string/)
  })

  it("what is recorded replays, and checks equal", () => {
    const inner = stub({ build: ANSWER, elaborate: run({ lines: ["hello"] }) })
    const rec = recordingToolchain(inner, dir, { repo })
    const drive = (tc: LeanToolchain) => {
      tc.build(dir, ["A"])
      tc.elaborate(dir, program)
    }
    drive(rec)
    const s = synthetic(rec.calls)
    const check = checkingToolchain(inner, s, dir, { repo })
    drive(check)
    expect(check.differences()).toEqual([])
    const replay = recordedToolchain(s, dir, { repo })
    expect(replay.build(dir, ["A"])).toEqual(rec.calls[0]!.result)
  })

  it("reports the scenario, the call index and the first differing field of every difference", () => {
    const s = synthetic([
      { op: "build", workspace: ".", targets: ["A"], result: run({ exit: 1, diagnostics: [diag("A.lean", 3, "recorded message")] }) },
      { op: "elaborate", workspace: ".", program: { name: "audit", file: "KernelAudit.lean", sha256: sha256(program.text) }, result: run({ lines: ["x", "y"] }) },
    ])
    const check = checkingToolchain(stub({ build: run({ exit: 1, diagnostics: [diag("A.lean", 3, "real message")] }), elaborate: run({ lines: ["x"] }) }), s, dir, { repo })
    const answer = check.build(dir, ["A"])
    expect(answer.diagnostics[0]!.message).toBe("real message")
    check.elaborate(dir, program)
    expect(check.differences()).toEqual([
      'synthetic: call #0 (build): result.diagnostics[0].message: recorded "recorded message", real "real message"',
      'synthetic: call #1 (elaborate): result.lines[1]: recorded "y", real nothing',
    ])
  })

  it("reports a different program, different targets, an extra call and a missing call", () => {
    const s = synthetic([
      { op: "build", workspace: ".", targets: ["A"], result: run() },
      { op: "elaborate", workspace: ".", program: { name: "audit", file: "KernelAudit.lean", sha256: sha256(program.text) }, result: run() },
    ])
    const check = checkingToolchain(stub(), s, dir, { repo })
    check.build(dir, ["B"])
    check.elaborate(dir, { ...program, text: "#eval 2" })
    check.version(dir)
    expect(check.differences()).toEqual([
      'synthetic: call #0 (build): targets[0]: recorded "A", real "B"',
      expect.stringMatching(/^synthetic: call #1 \(elaborate\): program\.sha256: recorded/),
      "synthetic: call #2 (version): the scenario records no such call",
    ])
    const short = checkingToolchain(stub(), s, dir, { repo })
    short.build(dir, ["A"])
    expect(short.differences()).toEqual(["synthetic: the driver made 1 call(s), the scenario records 2"])
  })
})

/* ---- the committed scenarios, replayed through their drivers ---- */

const stems = readdirSync(SCENARIO_DIR).filter((f) => f.endsWith(".scenario.json")).map((f) => f.slice(0, -".scenario.json".length)).sort()
const load = (name: string): LeanScenario => decodeScenario(readFileSync(join(SCENARIO_DIR, `${name}.scenario.json`), "utf8"))

/** Replays a committed scenario through its driver under `recordedToolchain`. */
function replay(name: string): { readonly scenario: LeanScenario; readonly result: LeanStepsResult; readonly dir: string } {
  const scenario = load(name)
  const dir = temp()
  materializeScenario(scenario, dir, { repo: REPO })
  const tc = recordedToolchain(scenario, dir, { repo: REPO })
  const result = DRIVERS[scenario.driver]!(tc, dir, scenario.args) as LeanStepsResult
  return { scenario, result, dir }
}

const lineOf = (scenario: LeanScenario, file: string, pattern: RegExp): number => scenario.files[file]!.split("\n").findIndex((l) => pattern.test(l)) + 1

const findings = (a: LeanAudit, kind: string) => a.findings.filter((f) => f.kind === kind)

describe("what --write refuses to record (T-P6-473)", () => {
  const build = (over: Partial<LeanRun>): RecordedCall => ({ op: "build", workspace: ".", targets: ["P"], result: run(over) })
  const inspect = (over: Partial<LeanRun>): RecordedCall => ({ op: "inspect", workspace: ".", program: { name: "audit", file: "A.lean", sha256: sha256("") }, result: { ...run(over), report: null } })

  it("a run on a library that is not built, or only half, and one that ended with a code that is no verdict", () => {
    const missing = "error: no such file or directory (error code: 2)\n  file: {{repo}}/.lake/build/lib/lean/TsLean/Logic.ilean"
    const olean = "object file '{{repo}}/.lake/build/lib/lean/TsLeanCorpus.olean' of module TsLeanCorpus does not exist"
    expect(noAnswers([build({}), build({ exit: 1, lines: [missing] })])).toEqual([`call #1 (build) speaks of the build of the repository's library: ${missing}`])
    expect(noAnswers([inspect({ exit: 1, diagnostics: [diag("<introspection>/I.lean", 1, olean)] })])).toEqual([`call #0 (inspect) speaks of the build of the repository's library: ${olean}`])
    expect(noAnswers([inspect({ exit: 137 })])).toEqual(["call #0 (inspect) ended with exit code 137"])
  })

  it("a proof that fails, and a library that the scenario itself does not have, are answers", () => {
    expect(noAnswers([build({ exit: 1, diagnostics: [diag("P.lean", 3, "Tactic `rfl` failed")] }), { op: "version", workspace: ".", result: "" }])).toEqual([])
    for (const file of readdirSync(SCENARIO_DIR).filter((f) => f.endsWith(".scenario.json"))) expect(noAnswers(decodeScenario(readFileSync(join(SCENARIO_DIR, file), "utf8")).calls), file).toEqual([])
  })

  it("the library counts as built only when lake has nothing to build", () => {
    const asked: unknown[] = []
    const lake = (exit: number) => ({ build: (dir: string, targets: readonly string[]) => (asked.push([dir, targets]), run({ exit })) })
    expect(libraryIsBuilt(lake(0), "/repo")).toBe(true)
    expect(libraryIsBuilt(lake(3), "/repo")).toBe(false)
    expect(asked).toEqual(Array(2).fill(["/repo", ["--no-build", "TsLean", "TsLeanCorpus"]]))
  })
})

describe("the committed Lean scenarios", () => {
  it("are the seven first scenarios and the five project scenarios of T-PIPE-04, each in canonical form, named for its file, recorded under the repository's toolchain", () => {
    expect(stems).toEqual([
      "audit-source-token",
      "broken-proof",
      "external-hypothesis",
      "introspection-failure",
      "missing-library",
      "project-broken-proof",
      "project-external-hypothesis",
      "project-introspection-failure",
      "project-skip-kernel",
      "project-sorry",
      "skip-kernel",
      "sorry-proof",
    ])
    for (const name of stems) {
      const text = readFileSync(join(SCENARIO_DIR, `${name}.scenario.json`), "utf8")
      const s = decodeScenario(text)
      expect(s.name, name).toBe(name)
      expect(encodeScenario(s), name).toBe(text)
      expect(Object.keys(DRIVERS), name).toContain(s.driver)
      expect(s.calls.length, name).toBeGreaterThan(0)
      expect(s.description.length, name).toBeGreaterThan(40)
      expect(s.files["lean-toolchain"], name).toBe(s.toolchain)
      expect(s.toolchain, name).toBe(readFileSync(join(REPO, "lean-toolchain"), "utf8"))
      // Self-contained: the repository is spelled {{repo}}, never as a path.
      expect(text, name).not.toContain(REPO)
      expect(text, name).not.toMatch(/\/Users\/|\/home\//)
    }
  })

  it("replay exactly their recorded calls: a driver that asks for one more is refused", async () => {
    for (const name of stems) {
      const scenario = load(name)
      const dir = temp()
      materializeScenario(scenario, dir, { repo: REPO })
      const tc = recordedToolchain(scenario, dir, { repo: REPO })
      await DRIVERS[scenario.driver]!(tc, dir, scenario.args)
      expect(() => tc.version(dir), name).toThrow(UnrecordedLeanCall)
    }
  }, 120000)

  it("broken-proof: the build fails, with the error located in the proof file; nothing downstream runs", () => {
    const { scenario, result } = replay("broken-proof")
    expect(result.build.exit).not.toBe(0)
    const errors = result.build.diagnostics.filter((d) => d.severity === "error")
    expect(errors).toHaveLength(1)
    expect(errors[0]).toMatchObject({ file: "ScratchProofs.lean", line: lineOf(scenario, "ScratchProofs.lean", /^\s+rfl$/) })
    expect(result.introspection).toBeNull()
    expect(result.audits).toEqual([])
    expect(scenario.calls.map((c) => c.op)).toEqual(["build"])
  })

  it("sorry-proof: the audit has a uses-axiom sorryAx and a source token; the theorem's axioms include sorryAx", () => {
    const { scenario, result } = replay("sorry-proof")
    expect(result.build.exit).toBe(0)
    const [audit] = result.audits
    expect(audit!.clean).toBe(false)
    expect(findings(audit!, "uses-axiom")).toEqual([expect.objectContaining({ decl: "ScratchProofs.clampDepth_nan_claimed", detail: "sorryAx" })])
    const token = findings(audit!, "source-token")
    expect(token).toEqual([expect.objectContaining({ file: "ScratchProofs.lean", line: lineOf(scenario, "ScratchProofs.lean", /^\s+sorry$/) })])
    const intro = result.introspection
    expect(intro !== null && !("failure" in intro)).toBe(true)
    const theorems = intro !== null && !("failure" in intro) ? intro.theorems : []
    expect(theorems.find((t) => t.name === "ScratchProofs.clampDepth_nan_claimed")!.axioms).toContain("sorryAx")
    expect(theorems.find((t) => t.name === "ScratchProofs.int_add_comm_ok")!.axioms).not.toContain("sorryAx")
    expect(theorems.find((t) => t.name === "ScratchProofs.clampDepth_nan_claimed")!.about).toEqual(["TsLeanCorpus.Apps.NumberGuardErasure.clampDepth"])
  })

  it("skip-kernel: the audit's replay finding names the injected declaration; the introspection's kernel is not ok", () => {
    const { result } = replay("skip-kernel")
    const [audit] = result.audits
    const replayed = findings(audit!, "replay")
    expect(replayed).toEqual([expect.objectContaining({ decl: "ScratchProofs.false_claim", module: "ScratchProofs" })])
    expect(JSON.stringify(replayed)).toMatch(/while replaying declaration 'ScratchProofs\.false_claim'/)
    expect(findings(audit!, "source-option")).toEqual([expect.objectContaining({ file: "ScratchProofs.lean" })])
    expect(audit!.clean).toBe(false)
    const intro = result.introspection
    if (intro === null || "failure" in intro) throw new Error("expected an introspection")
    expect(intro.kernel.ok).toBe(false)
    expect(intro.kernel.error).toMatch(/ScratchProofs\.false_claim/)
  })

  it("external-hypothesis: the hypothesis is external, with the External constant, and the audit is clean", () => {
    const { result } = replay("external-hypothesis")
    const intro = result.introspection
    if (intro === null || "failure" in intro) throw new Error("expected an introspection")
    const external = "ScratchCorpus.External.ext_es_Number_prototype_toLocaleString_c421318a"
    const t = intro.theorems.find((x) => x.name === "ScratchProofs.via_def")!
    expect(t.hypotheses.map((h) => [h.kind, h.externals])).toEqual([["external", [external]]])
    expect(intro.hypotheses).toEqual([expect.objectContaining({ constant: "ScratchProofs.Harmless", externals: [external] })])
    expect(intro.kernel.ok).toBe(true)
    expect(result.audits[0]!.findings).toEqual([])
  })

  it("introspection-failure: the build passes and the introspection is a failure that names what Lean could not import", () => {
    const { scenario, result } = replay("introspection-failure")
    expect(result.build.exit).toBe(0)
    expect(result.introspection).toEqual({ failure: expect.stringContaining("TsLeanCorpus") })
    expect(JSON.stringify(result.introspection)).toContain("No directory 'TsLeanCorpus'")
    expect(result.audits).toEqual([])
    // The failing call is the introspection program, located in it, and it exits non-zero.
    const call = scenario.calls[1]!
    expect(call).toMatchObject({ op: "inspect", program: { name: "introspection", file: "Introspect.lean" } })
    if (call.op !== "inspect") throw new Error("unreachable")
    expect(call.result.exit).not.toBe(0)
    expect(call.result.diagnostics[0]).toMatchObject({ file: "<introspection>/Introspect.lean", severity: "error", message: expect.stringContaining("unknown module prefix 'TsLeanCorpus'") })
    expect(scenario.description).toMatch(/no `\[\[require\]\]`/)
  })

  it("audit-source-token: a forbidden option in a theorem that builds is a source-option finding at its line, and nothing else", () => {
    const { scenario, result } = replay("audit-source-token")
    expect(result.build.exit).toBe(0)
    const [audit] = result.audits
    expect(audit!.findings).toEqual([expect.objectContaining({ kind: "source-option", file: "ScratchProofs.lean", line: lineOf(scenario, "ScratchProofs.lean", /set_option debug\./) })])
    expect(audit!.summary).not.toBeNull()
    expect(audit!.clean).toBe(false)
  })

  it("missing-library: lake's own error, a non-zero exit, and no diagnostic located in a .lean file", () => {
    const { result } = replay("missing-library")
    expect(result.build.exit).not.toBe(0)
    expect(result.build.diagnostics.filter((d) => d.file.endsWith(".lean"))).toEqual([])
    expect(result.build.lines.join("\n")).toMatch(/unknown target `NoSuchLibrary`/)
    expect(result.introspection).toBeNull()
    expect(result.audits).toEqual([])
  })
})
