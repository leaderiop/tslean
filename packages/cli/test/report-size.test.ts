import { createHash } from "node:crypto"
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { ReplayRun, ReplayTarget } from "@ts-lean/smt"
import { REPORTED_CHARS, fromJson, reportedText, resolveShared, toJson, type TslValue } from "@ts-lean/tsir"
import { describeLean, describeNode, inputOf, type DrtCase, type DrtFunction } from "@ts-lean/drt"
import { claimInvariants } from "../src/claims.ts"
import { counterexampleLine, parseAnalyzeArgs, replayedRow, rowJson, run, runAnalyze, withinReport } from "../src/commands/analyze.ts"
import { runDrtCommand } from "../src/commands/drt.ts"

// T-P6-448: nine functions with a parameter of 15 levels ended `analyze` with "Invalid string length": no report, and no finding on stdout.

const REPO = fileURLToPath(new URL("../../..", import.meta.url))
const dirs: string[] = []
const temp = (): string => {
  const dir = mkdtempSync(join(tmpdir(), "tslean-size-"))
  dirs.push(dir)
  return dir
}
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

/** `count` functions with a parameter of `levels`, whose deepest field they return or that they never read, and one that is about a number alone. */
function project(levels: number, count: number, read = false): string {
  const dir = temp()
  const types = Array.from({ length: levels }, (_, i) => `export interface R${i} { readonly a: R${i + 1}; readonly b: R${i + 1} }\n`).join("")
  const wide = Array.from({ length: count }, (_, i) => `//@ ensures __result > 0\n${read ? `export function f${i}(x: R0): number { return x${".a".repeat(levels)}.v }` : `export function f${i}(x: R0, n: number): number { return n > 5 ? -1 : 1 }`}\n`).join("")
  writeFileSync(join(dir, "m.ts"), `${types}export interface R${levels} { readonly v: number }\n${wide}//@ ensures __result > 0\nexport function other(n: number): number { return n > 5 ? -1 : 1 }\n`)
  writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "esnext", strict: true, module: "nodenext", moduleResolution: "nodenext", noEmit: true, types: [] }, include: ["./*.ts"] }))
  return join(dir, "tsconfig.json")
}
/** A whole value of 15 levels, as the inputs of the last call were. */
let called: unknown[] = []
const plain = (v: unknown): unknown => (typeof v === "object" && v !== null ? { rec: Object.entries(v).map(([k, x]) => [k, plain(x)]) } : typeof v === "number" && Number.isInteger(v) ? { int: String(v) } : v === Infinity ? "+Inf" : v)
/** Real inputs, and a Lean side that differs, so every row has a finding with its arguments and its request. */
const diverging = (): ReplayTarget & { close(): void } => ({
  async replay({ fn, args }): Promise<ReplayRun> {
    called = [...args]
    return { ts: { k: "returned", value: -1 }, lean: { k: "diverge", kind: "ok/ok", ts: "ok -1", lean: "ok 1" }, request: JSON.stringify({ fn: fn.id, args: args.map(plain) }), faults: [] }
  },
  close(): void {},
})
const ARGS = { bench: false, depth: 3, timeoutMs: 20_000, leanReplay: "auto", help: false } as const
type Row = { fn: string; verdict: string; input: Record<string, unknown>; findings: { args: unknown[]; request: string }[] }
/** The line of `other`, with an input for which it gives -1: any above 5, whichever the solver takes. */
const expectOther = (stdout: string): void => {
  const n = /other {2}REFUTED \[spec\] {2}input \{n: (\S+)\} {2}returned -1/.exec(stdout)?.[1]
  expect(Number(n), stdout.slice(0, 2000)).toBeGreaterThan(5)
}
const whole = (json: unknown): unknown => toJson(resolveShared(fromJson(json)))

describe("the report of analyze stays small whatever its values are", () => {
  it("nine functions with an unread parameter of 15 levels: every finding, inputs that read back whole, and requests that can be asked again", { timeout: 300_000 }, async () => {
    const { report, stdout } = await runAnalyze({ ...ARGS, project: project(15, 9) }, diverging)
    const written = JSON.stringify(report, null, 2)
    expect(written.length).toBeLessThan(300_000)
    expect(stdout.length).toBeLessThan(100_000)
    expect(claimInvariants(JSON.parse(written))).toEqual([])
    const rows = report["functions"] as Row[]
    expect(rows.filter((r) => r.verdict === "REFUTED").map((r) => r.fn)).toEqual([...Array.from({ length: 9 }, (_, i) => `f${i}`), "other"])
    expectOther(stdout)
    // The input is whole, though each equal part is there once.
    const row = rows.find((r) => r.fn === "f8")!
    let [value, levels] = [whole(row.input["x"]) as { rec: [string, unknown][] }, 0]
    for (; value.rec[0]![0] === "a"; levels += 1) value = value.rec[levels % 2]![1] as typeof value
    expect([levels, value]).toEqual([15, { rec: [["v", { int: "0" }]] }])
    expect(row.findings[0]!.args).toEqual([row.input["x"], row.input["n"]])
    const request = JSON.parse(row.findings[0]!.request) as { fn: string; args: unknown[] }
    expect([request.fn, request.args.map(whole)]).toEqual(["v:m.ts#f8", [whole(row.input["x"]), whole(row.input["n"])]])
    // The replay itself had the whole value.
    expect(called).toHaveLength(1)
  })

  it("thirty functions, and three whose value has too many parts to be made (16 and 17 levels): the function about a number alone keeps its finding", { timeout: 300_000 }, async () => {
    for (const [levels, count, chars] of [[11, 30, 600_000], [16, 3, 60_000], [17, 3, 60_000]] as const) {
      const { report, stdout } = await runAnalyze({ ...ARGS, project: project(levels, count) }, diverging)
      expect(JSON.stringify(report, null, 2).length, String(levels)).toBeLessThan(chars)
      expectOther(stdout)
      expect((report["functions"] as Row[]).filter((r) => r.verdict === "REFUTED")).toHaveLength(levels === 11 ? 31 : 1)
    }
  })

  // Three of them ended the run with "Invalid string length" as soon as the solver's model was read (T-P6-463).
  it("the value of the solver's model for a parameter that is read, of 16 and 17 levels and in thirty functions, is a small input that reads back whole", { timeout: 600_000 }, async () => {
    // A model has one value at the place that is read and may have another at the 1,023 others: 3.5 million characters for thirty functions, and 3.0 with one value
    // everywhere (T-P6-683). An input whose equal parts are not shared has 1.1 million alone, and the report has two for each row.
    for (const [levels, count, chars] of [[16, 3, 600_000], [17, 1, 200_000], [10, 30, 4_000_000]] as const) {
      const { report, stdout } = await runAnalyze({ ...ARGS, project: project(levels, count, true) }, diverging)
      expect(JSON.stringify(report, null, 2).length, String(levels)).toBeLessThan(chars)
      expect(stdout.length, String(levels)).toBeLessThan(chars)
      expectOther(stdout)
      const refuted = (report["functions"] as Row[]).filter((r) => r.verdict === "REFUTED")
      expect(new Set(refuted.map((r) => r.fn)).size).toBe(count + 1)
      let [value, depth] = [whole(refuted[0]!.input["x"]) as { rec: [string, unknown][] }, 0]
      for (; value.rec[0]![0] === "a"; depth += 1) value = value.rec[depth % 2]![1] as typeof value
      expect(depth).toBe(levels)
    }
  })

  it("`--value-limit` says how much of a value is written, and the line says that it was cut", { timeout: 120_000 }, async () => {
    expect(parseAnalyzeArgs(["--value-limit", "100"]).valueLimit).toBe(100)
    for (const bad of [["--value-limit"], ["--value-limit", "99"], ["--value-limit", "x"]]) expect(parseAnalyzeArgs(bad).usageError).toBe("--value-limit needs a number of characters from 100 on")
    const { report, stdout } = await runAnalyze({ ...ARGS, project: project(9, 1), valueLimit: 100 }, diverging)
    expect((report["functions"] as Row[])[0]!.input["x"]).toEqual({ cut: { begins: expect.stringMatching(/^\{a: part8, b: part8\} where part8 = /) as string, written: 100, of: expect.any(Number) as number, sha256: expect.stringMatching(/^[0-9a-f]{64}$/) as string } })
    expect(stdout).toMatch(/input \{x: \{a: part8.*… \(cut: 100 of \d+ characters, sha256 [0-9a-f]{16}\); `--value-limit <characters>` writes more/)
    expect(claimInvariants(JSON.parse(JSON.stringify(report)))).toEqual([])
  })

  it("texts of the program and of the tools have the limit, too", () => {
    const long = "m".repeat(REPORTED_CHARS + 1)
    const short = reportedText(long)
    const row = (lean: unknown, findings: unknown[], replay: unknown = { status: "thrown", detail: long }): ReturnType<typeof replayedRow> => replayedRow(
      { model: "", depth: 1, args: [1], replay, confirmed: true, reason: long, lean, findings, request: null, faults: [{ message: long, afterCall: true }] } as never,
      { id: "v:m.ts#f", name: "f", params: [{ id: "l:n", name: "n", type: { k: "num" } }], result: { k: "num" } } as never,
      { path: "m.ts", types: [], functions: [] } as never,
    )
    const each = row({ k: "diverge", kind: "ok/ok", ts: long, lean: long }, [
      { k: "translation-divergence", args: [1], request: null, kind: "ok/ok", ts: long, lean: long }, { k: "harness", args: [1], detail: long }, { k: "fault", args: [1], message: long, afterCall: true },
    ])
    expect([each.reason, each.counterexample!.result, each.replay!.faults[0]!.message, each.replay!.lean]).toEqual([short, { kind: "threw", message: short }, short, { k: "diverge", kind: "ok/ok", ts: short, lean: short }])
    expect(each.replay!.findings.map((f) => f.json)).toMatchObject([{ ts: short, lean: short }, { detail: short }, { message: short }])
    for (const f of each.replay!.findings) expect(f.text.length).toBeLessThan(41_000)
    expect(row({ k: "harness", detail: long }, []).replay!.lean).toEqual({ k: "harness", detail: short })
    expect(row({ k: "skipped", reason: long }, []).replay!.lean).toEqual({ k: "skipped", reason: short })
    expect(row({ k: "outside", reason: long }, []).replay!.lean).toEqual({ k: "outside", reason: short })
  })

  it("a report whose cut value does not say so is refused: step 90 and the reader of a report see no beginning as a whole value", () => {
    const cut = { begins: "[1", written: 2, of: 900, sha256: "0".repeat(64) }
    const problems = (actual: unknown, where: "result" | "input" | "args" = "result"): string[] => claimInvariants({
      reportVersion: "smt-analyze/4", modules: [], summary: {},
      functions: [{ module: "m.ts", fn: "f", verdict: "REFUTED", query: "no-fail", replayStatus: "ok", lean: { k: "agree" }, input: { x: where === "input" ? actual : { int: "1" } }, result: { actual: where === "result" ? actual : { frac: "0.5" } }, findings: where === "args" ? [{ k: "fault", args: [{ int: "1" }, actual] }] : [] }],
    }).filter((line) => line.includes("a cut value"))
    expect(problems({ cut })).toEqual([])
    for (const bad of [{ ...cut, sha256: "0" }, { ...cut, written: 3 }, { ...cut, of: 2 }, { ...cut, of: 100 }, { begins: "[1", written: 2, of: 900 }, "[1"]) expect(problems({ cut: bad }), JSON.stringify(bad)).toEqual(["functions[0].result.actual: a cut value that does not say how much of it stands here, of how much, and its sha256"])
    expect(problems({ cut: "[1" }, "input")).toEqual([expect.stringContaining("functions[0].input.x")])
    expect(problems({ cut: "[1" }, "args")).toEqual([expect.stringContaining("functions[0].findings[0].args[1]")])
  })

  const big = (chars: number): Parameters<typeof withinReport>[0][number] => ({
    module: "m.ts", fn: "f", judgement: { level: "REFUTED", query: "spec" } as never, query: "spec", reason: "why",
    counterexample: { input: [["x", { tsl: { k: "str", value: "y".repeat(chars) } }], ["n", { tsl: { k: "int", digits: "7" } }]], result: { kind: "returned", actual: { tsl: { k: "int", digits: "-1" } } } },
    replay: { status: "ok", lean: { k: "diverge", kind: "ok/ok", ts: "t".repeat(9000), lean: "l" }, findings: [{ json: { k: "translation-divergence", args: ["y".repeat(chars), { int: "7" }], request: "r".repeat(9000), replay: "pnpm x" }, text: "z".repeat(9000) }], faults: [{ message: "w".repeat(9000), afterCall: 1 }] },
  })

  it("the whole report has a limit, too: the first large rows keep their values, small ones always do", () => {
    const small = { ...big(5), replay: undefined } as unknown as ReturnType<typeof big>
    const { rows, leftOut } = withinReport([big(20_000), big(20_000), big(20_000), small], 230_000)
    expect(leftOut).toBe(1)
    expect(rows.map((r) => JSON.stringify(rowJson(r)).length > 5000)).toEqual([true, true, false, false])
    expect(rows[3]).toBe(small)
    const yHash = createHash("sha256").update(JSON.stringify("y".repeat(20_000))).digest("hex")
    const left = rowJson(rows[2]!) as unknown as { input: unknown; result: unknown; lean: { ts: string }; findings: [{ args: unknown; replay: string }] }
    expect(left.input).toEqual({ x: { cut: { begins: "", written: 0, of: 20_002, sha256: yHash } }, n: { int: "7" } })
    expect(left.result).toEqual({ actual: { int: "-1" } })
    expect([left.findings[0].args, left.findings[0].replay]).toEqual([[{ cut: { begins: "", written: 0, of: 20_002, sha256: yHash } }, { int: "7" }], "pnpm x"])
    expect((left as unknown as { faults: unknown[] }).faults).toEqual([{ message: expect.stringMatching(/^w{400}… \(cut: 400 of 9000 characters, sha256 [0-9a-f]{16}\)$/) as string, afterCall: 1 }])
    expect(left.lean.ts).toMatch(/^t{400}… \(cut: 400 of 9000 characters, sha256 [0-9a-f]{16}\)$/)
    expect(counterexampleLine(rows[2]!)).toContain("f  REFUTED [spec]  input {x: … (cut: 0 of 20002 characters, sha256 ")
    expect(withinReport([big(20_000)]).leftOut).toBe(0)
    // A value that is cut already keeps its own length and hash.
    const cut = { cut: { begins: "z".repeat(5000), written: 5000, of: 90_000, sha256: "a".repeat(64) } }
    const again = big(5)
    const row = withinReport([{ ...again, counterexample: { ...again.counterexample!, input: [["x", cut]] }, replay: { ...again.replay!, findings: [{ json: { k: "fault", args: [cut] }, text: "" }] } }], 0).rows[0]!
    const none = { cut: { ...cut.cut, begins: "", written: 0 } }
    expect(rowJson(row)).toMatchObject({ input: { x: none }, findings: [{ args: [none] }] })
    expect(withinReport([small], 0).rows[0]).toBe(small)
  })
})

describe("a report that cannot be written leaves the findings, and does not exit 0", () => {
  const saying = async (work: () => Promise<number>): Promise<{ code: number; out: string; err: string }> => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {})
    const error = vi.spyOn(console, "error").mockImplementation(() => {})
    try {
      const code = await work()
      return { code, out: log.mock.calls.join("\n"), err: error.mock.calls.join("\n") }
    } finally {
      log.mockRestore()
      error.mockRestore()
    }
  }

  it("analyze", async () => {
    const out = join(temp(), "r.json")
    mkdirSync(out)
    const report = { reportVersion: "smt-analyze/4", summary: { functions: 0, refuted: 0, unconfirmed: 0, bounded: 0, unknown: 0 }, functions: [], modules: [] }
    const said = await saying(() => run(["--out", out], async () => ({ report, timings: {}, stdout: "the findings" })))
    expect([said.code, said.out]).toEqual([1, "the findings"])
    expect(said.err).toMatch(/^analyze: THE REPORT WAS NOT WRITTEN to .*r\.json: EISDIR.*The lines above are all there is of this run$/)
  })

  it("drt", { timeout: 60_000 }, async () => {
    const file = join(temp(), "file")
    writeFileSync(file, "")
    const said = await saying(() => runDrtCommand(["--root", REPO, "--no-build", "--only", "v:apps/json-depth-guard.ts#exceedsJsonDepthRec", "--out", join(file, "out")]))
    expect(said.code).toBe(1)
    expect(said.out).toContain("NOTHING COMPARED")
    expect(said.err).toMatch(/^drt: THE REPORT WAS NOT WRITTEN to .*: ENOTDIR/)
    expect(readFileSync(file, "utf8")).toBe("")
  })

  it("drt, with a folder in the place of the report", { timeout: 60_000 }, async () => {
    const out = temp()
    mkdirSync(join(out, "pr.json"))
    const said = await saying(() => runDrtCommand(["--root", REPO, "--no-build", "--only", "v:apps/json-depth-guard.ts#exceedsJsonDepthRec", "--out", out]))
    expect([said.code, said.err]).toEqual([1, expect.stringMatching(/^drt: THE REPORT WAS NOT WRITTEN to .*: EISDIR/) as string])
    expect(said.out).toContain("NOTHING COMPARED")
  })

  it("drt compares nothing where the report of an earlier run cannot be removed", { timeout: 60_000 }, async () => {
    for (const name of ["pr.json", "divergences.json"]) {
      const out = temp()
      writeFileSync(join(out, name), "of an earlier run")
      chmodSync(out, 0o555)
      try {
        const said = await saying(() => runDrtCommand(["--root", REPO, "--no-build", "--only", "v:apps/json-depth-guard.ts#exceedsJsonDepthRec", "--out", out]))
        expect([said.code, said.err]).toEqual([2, expect.stringMatching(new RegExp(`^drt: what an earlier run wrote is still at .*/${name}, for it cannot be removed: EACCES`)) as string])
        expect(said.out).not.toContain("COMPARED")
        expect(readFileSync(join(out, name), "utf8")).toBe("of an earlier run")
      } finally {
        chmodSync(out, 0o755)
      }
    }
  })
})

describe("what drt writes of a case", () => {
  const doubled = (levels: number): TslValue => (levels === 0 ? { k: "rec", fields: [["v", { k: "int", digits: "0" }]] } : { k: "rec", fields: [["a", doubled(levels - 1)], ["b", doubled(levels - 1)]] })
  it("the input, and both sides, with each equal part once", () => {
    const v = doubled(12)
    const input = inputOf({ key: "f" } as DrtFunction, { args: [v] } as unknown as DrtCase)
    expect(JSON.stringify(input).length).toBeLessThan(1000)
    expect(whole(input[0])).toEqual(toJson(v))
    const sides = [describeNode({ k: "ok", value: v, post: [v], violations: [] } as never), describeNode({ k: "throw", value: v, post: [], violations: [] } as never), describeLean({ k: "ok", value: v } as never), describeLean({ k: "throw", value: v, post: [v] } as never), describeLean({ k: "success", value: v } as never)]
    for (const side of sides) expect(side.length).toBeLessThan(2000)
    expect(describeNode({ k: "error", error: { ctor: "E", message: "m".repeat(REPORTED_CHARS + 1) }, post: [], violations: [] } as never)).toMatch(/m… \(cut: 20000 of 20001 characters, sha256 [0-9a-f]{16}\)"$/)
  })
})
