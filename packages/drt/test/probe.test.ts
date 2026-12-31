import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirType } from "@ts-lean/tsir"
import { openDifferentialProbe } from "../src/probe.ts"
import type { ProbeEnv } from "../src/probe.ts"
import { makeCase } from "../src/run.ts"
import { ORACLE_START_FAILURE, oracleStartFailure } from "../src/report.ts"
import type { DrtFunction, OracleCommand } from "../src/run.ts"

/* T-RUN-03 (D-06 Decision 6): the differential probe, one input on both sides, against a hand-written fake
 * oracle speaking the §7.2 protocol. Every outcome of the pair is a row: agree, diverge (the oracle answers a
 * different value), outside (`{"fail":...}`), harness (a garbled answer), skipped (no oracle entry, an argument
 * with no tsl-value form with the TS side still running, no oracle), and the runner faults the probe carries. */

const ENV = (globalThis as unknown as { readonly process: { readonly execPath: string } }).process

const FIXTURE = `
export function inc(n: number): number { return n + 1 }
export function wrong(n: number): number { return n + 1 }
export function fails(n: number): number { return n }
export function garbled(n: number): number { return n }
export function slowOracle(n: number): number { return n }
export function withBig(x: number, u: bigint): number { return x }
export function boom(n: number): number { throw new TypeError("too big") }
export function leakyRejection(n: number): number { Promise.reject(new Error("rej")); return 9 }
export function leakyTimer(n: number): number { setTimeout(() => { throw new Error("tick") }, 0); return 9 }
export function lateTimer(n: number): number { setTimeout(() => { throw new Error("late tick") }, 50); return 9 }
export function lateRejection(n: number): number { setTimeout(() => { void Promise.reject(new Error("late rej")) }, 30); return 9 }
export function exitTimer(n: number): number { setTimeout(() => process.exit(3), 10); return 9 }
export function spinTimer(n: number): number { setTimeout(() => { for (;;) { /* blocks */ } }, 10); return 9 }
export function tooLateTimer(n: number): number { setTimeout(() => { throw new Error("too late") }, 600); return 9 }
export function twice(n: number): number { return n }
export function strayFirst(n: number): number { return n }
export async function leakyTimerAsync(n: number): Promise<number> { setTimeout(() => { throw new Error("tick") }, 0); await new Promise((r) => setTimeout(r, 30)); return 9 }
let calls = 0
export function counter(n: number): number { calls += 1; return calls }
`

const FAKE_ORACLE = `
const num = (v) => (v !== null && typeof v === "object" && "int" in v ? Number(v.int) : NaN)
const models = {
  inc: ([n]) => ({ ok: { int: String(num(n) + 1) } }),
  wrong: ([n]) => ({ ok: { int: String(num(n) + 2) } }),
  fails: () => ({ fail: "unsupported" }),
  garbled: () => null,
  slowOracle: () => ({ ok: { int: "0" } }),
  withBig: ([x]) => ({ ok: x }),
  boom: () => ({ ok: { int: "0" } }),
  leakyRejection: () => ({ ok: { int: "9" } }),
  leakyTimer: () => ({ ok: { int: "9" } }),
  leakyTimerAsync: () => ({ ok: { int: "9" } }),
  lateTimer: () => ({ ok: { int: "9" } }),
  lateRejection: () => ({ ok: { int: "9" } }),
  tooLateTimer: () => ({ ok: { int: "9" } }),
  exitTimer: () => ({ ok: { int: "9" } }),
  spinTimer: () => ({ ok: { int: "9" } }),
  twice: () => [{ ok: { int: "0" } }, { ok: { int: "0" } }],
  strayFirst: () => [{ ok: { int: "0" } }, { ok: { int: "1" } }],
  counter: () => ({ ok: { int: "1" } }),
}
let buf = ""
process.stdin.setEncoding("utf8")
process.stdin.on("data", (chunk) => {
  buf += chunk
  let nl
  while ((nl = buf.indexOf("\\n")) >= 0) {
    const req = JSON.parse(buf.slice(0, nl)); buf = buf.slice(nl + 1)
    const model = models[req.fn.slice(req.fn.indexOf("#") + 1)]
    const out = model === undefined ? { error: "unknown function " + req.fn } : model(req.args)
    // ONE write per request: the answer and any unsolicited line behind it reach the probe in one chunk, so the probe has
    // read the stray line before it resolves the run (two writes may split across two reads, and the stray line would then
    // be counted by the NEXT run: the load-dependent flake of T-TRK-23).
    process.stdout.write((Array.isArray(out) ? out : [out]).map((line) => (line === null ? "not json" : JSON.stringify(line)) + "\\n").join(""))
  }
})
`

const NUM: TsirType = { k: "num" }
const BIGINT = { k: "bigint" } as unknown as TsirType
const codec = valueCodec(typeTable([]))

describe("the differential probe (T-RUN-03, D-06 Decision 6)", () => {
  let dir: string
  let modulePath: string
  let oracle: OracleCommand
  const fn = (name: string, params: TsirType[] = [NUM], extra: Partial<DrtFunction> = {}): DrtFunction => ({
    key: `v:fx.ts#${name}`, module: "fx.ts", name, kind: "function", exported: true, params, paramNames: params.map((_, i) => ["x", "u", "z"][i]!),
    result: NUM, throws: null, refused: null, modulePath, mutatesParams: [], mutatesCaptures: false, async: false, ...extra,
  })
  const env = (over: Partial<ProbeEnv> = {}): ProbeEnv => ({ codec, timeoutMs: 5000, oracle, ...over })

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "tsl-probe-"))
    modulePath = join(dir, "fx.ts")
    writeFileSync(modulePath, FIXTURE)
    writeFileSync(join(dir, "fake-oracle.mjs"), FAKE_ORACLE)
    oracle = { command: ENV.execPath, args: [join(dir, "fake-oracle.mjs")], cwd: dir }
  })
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  it("agree: both sides answer the same value; the request line is the probe's own encoding", async () => {
    const probe = openDifferentialProbe(env(), "per-call")
    try {
      const run = await probe.run(fn("inc"), [41])
      expect(run.ts).toMatchObject({ k: "returned", value: 42 })
      expect(run.lean).toEqual({ k: "answered", answer: { k: "ok", value: { k: "int", digits: "42" } } })
      expect(run.verdict).toEqual({ bucket: "agree", outcome: "ok" })
      expect(run.request).toBe('{"fn":"v:fx.ts#inc","args":[{"int":"41"}]}')
      expect(run.faults).toEqual([])
    } finally {
      probe.close()
    }
  }, 60000)

  it("diverge: the oracle answers a different value, the TS side is untouched", async () => {
    const probe = openDifferentialProbe(env(), "per-call")
    try {
      const run = await probe.run(fn("wrong"), [1])
      expect(run.ts).toMatchObject({ k: "returned", value: 2 })
      expect(run.verdict).toMatchObject({ bucket: "divergence", kind: "ok/ok" })
      expect(run.lean.k).toBe("answered")
    } finally {
      probe.close()
    }
  }, 60000)

  it("a throw of a real Error against an ok answer is its own divergence kind", async () => {
    const probe = openDifferentialProbe(env(), "per-call")
    try {
      const run = await probe.run(fn("boom"), [1])
      expect(run.ts.k).toBe("threw")
      expect(run.verdict).toMatchObject({ bucket: "divergence", kind: "error/ok" })
    } finally {
      probe.close()
    }
  }, 60000)

  it("outside: the oracle answers {fail}; the verdict is outside, never a pass or a failure", async () => {
    const probe = openDifferentialProbe(env(), "per-call")
    try {
      const run = await probe.run(fn("fails"), [1])
      expect(run.verdict).toEqual({ bucket: "outside", reason: "fail:unsupported" })
      expect(run.ts).toMatchObject({ k: "returned", value: 1 })
    } finally {
      probe.close()
    }
  }, 60000)

  it("harness: a garbled answer, and an unknown function, are harness verdicts, never agreement", async () => {
    const probe = openDifferentialProbe(env(), "per-call")
    try {
      const garbled = await probe.run(fn("garbled"), [1])
      expect(garbled.verdict).toMatchObject({ bucket: "harness", detail: expect.stringContaining("oracle protocol violation") })
      const unknown = await probe.run(fn("nope"), [1])
      expect(unknown.verdict).toMatchObject({ bucket: "harness", detail: expect.stringContaining("oracle request error") })
    } finally {
      probe.close()
    }
  }, 60000)

  it("skipped: a function with no oracle entry names the refusal; the TS side still runs and the oracle is never asked", async () => {
    let asked = 0
    const probe = openDifferentialProbe(env({ oracle: () => { asked += 1; return oracle } }), "per-call")
    try {
      const run = await probe.run(fn("inc", [NUM], { refused: "TSL-E500: unsupported call" }), [1])
      expect(run.lean).toEqual({ k: "skipped", reason: "no oracle entry: TSL-E500: unsupported call" })
      expect(run.verdict).toBeNull()
      expect(run.ts).toMatchObject({ k: "returned", value: 2 })
      expect(asked).toBe(0)
    } finally {
      probe.close()
    }
  }, 60000)

  it("skipped: an argument with no tsl-value form (a bigint) names it and the reason; the TS side still runs and returns", async () => {
    let asked = 0
    const probe = openDifferentialProbe(env({ oracle: () => { asked += 1; return oracle } }), "per-call")
    try {
      const run = await probe.run(fn("withBig", [NUM, BIGINT]), [3, 0n])
      expect(run.ts).toMatchObject({ k: "returned", value: 3 })
      expect(run.lean.k).toBe("skipped")
      const reason = run.lean.k === "skipped" ? run.lean.reason : ""
      expect(reason).toMatch(/^argument u \(.*\): .*bigint/)
      expect(run.request).toBeNull()
      expect(run.verdict).toBeNull()
      // The call that could not be encoded has no TS capture to compare: its node is a harness note naming the argument,
      // never the value the real call returned (the placeholder case is ill-typed by construction).
      expect(run.node).toEqual({ k: "harness", message: reason })
      expect(asked).toBe(0)
      // A caller's skip of a well-typed call keeps the real capture.
      const kept = await probe.run(fn("inc"), [1], "caller")
      expect(kept.node).toMatchObject({ k: "ok" })
      // The argument's position is named when the declaration carries no names.
      const { paramNames: _names, ...nameless } = fn("withBig", [NUM, BIGINT])
      const unnamed = await probe.run(nameless, [3, 0n])
      expect(unnamed.lean.k === "skipped" ? unnamed.lean.reason : "").toMatch(/^argument #1 /)
    } finally {
      probe.close()
    }
  }, 60000)

  it("skipped: no oracle (the reason is the caller's, verbatim), resolved at most once, and a refusal outranks it", async () => {
    let calls = 0
    const probe = openDifferentialProbe(env({ oracle: () => { calls += 1; return { unavailable: "oracle unavailable: no lake" } } }), "per-call")
    try {
      for (const n of [1, 2]) {
        const run = await probe.run(fn("inc"), [n])
        expect(run.lean).toEqual({ k: "skipped", reason: "oracle unavailable: no lake" })
        expect(run.ts).toMatchObject({ k: "returned", value: n + 1 })
      }
      expect(calls).toBe(1)
      expect((await probe.run(fn("inc", [NUM], { refused: "r" }), [1])).lean).toEqual({ k: "skipped", reason: "no oracle entry: r" })
      // The order is: refusal, unencodable argument, the caller's reason, the oracle.
      expect((await probe.run(fn("inc", [NUM], { refused: "r" }), [1], "caller")).lean).toEqual({ k: "skipped", reason: "no oracle entry: r" })
      const big = await probe.run(fn("withBig", [NUM, BIGINT]), [3, 0n], "caller")
      expect(big.lean.k === "skipped" ? big.lean.reason : "").toMatch(/^argument u /)
      // The caller's skip reason is verbatim, and ranks below a refusal and an unencodable argument but above the oracle.
      expect((await probe.run(fn("inc"), [1], "project/bench oracle build: T-RUN-04")).lean).toEqual({ k: "skipped", reason: "project/bench oracle build: T-RUN-04" })
    } finally {
      probe.close()
    }
    const direct = openDifferentialProbe(env({ oracle: { unavailable: "x" } }), "per-call")
    try {
      expect((await direct.run(fn("inc"), [1])).lean).toEqual({ k: "skipped", reason: "x" })
    } finally {
      direct.close()
    }
  }, 60000)

  it("an asynchronous oracle thunk is awaited and called at most once, however many calls wait for it; one that rejects is an unavailable oracle (T-RUN-09)", async () => {
    let calls = 0
    let release: () => void = () => undefined
    const gate = new Promise<void>((resolveGate) => (release = resolveGate))
    const slow = openDifferentialProbe(env({ oracle: async () => { calls += 1; await gate; return oracle } }), "per-call")
    try {
      const pending = [slow.run(fn("inc"), [1]), slow.run(fn("inc"), [2])]
      // Both calls reached the Lean side while the build is still pending: nothing answered, one build asked for.
      await new Promise((r) => setTimeout(r, 200))
      expect(calls).toBe(1)
      release()
      const [a, b] = await Promise.all(pending)
      for (const run of [a!, b!]) {
        expect(run.lean.k).toBe("answered")
        expect(run.verdict).toMatchObject({ bucket: "agree" })
      }
      expect(calls).toBe(1)
    } finally {
      slow.close()
    }
    const rejecting = openDifferentialProbe(env({ oracle: async () => { throw new Error("build interrupted") } }), "per-call")
    try {
      expect((await rejecting.run(fn("inc"), [1])).lean).toEqual({ k: "skipped", reason: "build interrupted" })
    } finally {
      rejecting.close()
    }
    // A probe closed while the build is pending starts no oracle process.
    let started = false
    const lateGate = new Promise<void>((resolveGate) => setTimeout(resolveGate, 300))
    const closing = openDifferentialProbe(env({ oracle: async () => { await lateGate; started = true; return oracle } }), "per-call")
    const run = closing.run(fn("inc"), [1])
    closing.close()
    expect((await run).lean.k).toBe("skipped")
    expect(started).toBe(true)
  }, 60000)

  it("never rejects: an oracle that cannot start is a crash (outside), a thunk that throws is an unavailable oracle, a closed probe answers data", async () => {
    const dead = openDifferentialProbe(env({ oracle: { command: join(dir, "does-not-exist"), args: [], cwd: dir } }), "per-call")
    try {
      const run = await dead.run(fn("inc"), [1])
      expect(run.ts).toMatchObject({ k: "returned", value: 2 })
      expect(run.verdict).toEqual({ bucket: "outside", reason: "crash" })
      // The probe keeps the comparator's word (DRT counts it as a crash); the cause is carried, so the replay adapter can
      // tell a process that never started from a Lean crash mid-run (T-RUN-03 review F2).
      const cause = run.lean.k === "answered" ? oracleStartFailure(run.lean.answer) : null
      expect(cause).not.toBeNull()
      expect(cause!.startsWith(ORACLE_START_FAILURE)).toBe(true)
    } finally {
      dead.close()
    }
    const throwing = openDifferentialProbe(env({ oracle: () => { throw new Error("build exploded") } }), "per-call")
    try {
      expect((await throwing.run(fn("inc"), [1])).lean).toEqual({ k: "skipped", reason: "build exploded" })
    } finally {
      throwing.close()
    }
    const closed = openDifferentialProbe(env(), "per-call")
    closed.close()
    const after = await closed.run(fn("inc"), [1])
    expect(after.ts).toMatchObject({ k: "runner", cause: "died" })
    expect(after.lean.k).toBe("skipped")
  }, 60000)

  it("runCase: the case's own encoding is what both sides get; an ill-typed sample is sent anyway and is a harness verdict", async () => {
    const probe = openDifferentialProbe(env(), "per-call")
    try {
      const good = await probe.runCase(fn("inc"), makeCase(fn("inc"), [6], 0, codec))
      expect(good.verdict).toEqual({ bucket: "agree", outcome: "ok" })
      expect(good.request).toBe('{"fn":"v:fx.ts#inc","args":[{"int":"6"}]}')
      const ill = await probe.runCase(fn("inc"), makeCase(fn("inc"), ["not a number"], 0, codec))
      expect(ill.verdict).toMatchObject({ bucket: "harness", detail: expect.stringContaining("generator defect") })
    } finally {
      probe.close()
    }
  }, 60000)

  describe("isolation governs the TypeScript module state only", () => {
    it("per-call: a fresh module for every call; per-module: calls share it", async () => {
      const perCall = openDifferentialProbe(env({ oracle: { unavailable: "none" } }), "per-call")
      const perModule = openDifferentialProbe(env({ oracle: { unavailable: "none" } }), "per-module")
      try {
        const seen = async (p: ReturnType<typeof openDifferentialProbe>) => {
          const out: unknown[] = []
          for (let i = 0; i < 3; i += 1) {
            const r = await p.run(fn("counter"), [i])
            out.push(r.ts.k === "returned" ? r.ts.value : r.ts)
          }
          return out
        }
        expect(await seen(perCall)).toEqual([1, 1, 1])
        expect(await seen(perModule)).toEqual([1, 2, 3])
      } finally {
        perCall.close()
        perModule.close()
      }
    }, 60000)
  })

  describe("runner faults (D-06 A1): carried by the run, never part of the verdict", () => {
    for (const isolation of ["per-call", "per-module"] as const) {
      it(`${isolation}: an unhandled rejection of the call is ProbeRun.faults; the call's outcome and verdict are untouched`, async () => {
        const probe = openDifferentialProbe(env(), isolation)
        try {
          const run = await probe.run(fn("leakyRejection"), [1])
          expect(run.ts).toMatchObject({ k: "returned", value: 9 })
          expect(run.verdict).toEqual({ bucket: "agree", outcome: "ok" })
          expect(run.faults).toEqual([{ message: "rej", afterCall: -1, call: 0 }])
          // The next call of the same probe reports only its own faults.
          const clean = await probe.run(fn("inc"), [1])
          expect(clean.faults).toEqual([])
        } finally {
          probe.close()
        }
      }, 60000)

      it(`${isolation}: a timer exception raised while the call is still running is a fault too, after no reply`, async () => {
        const probe = openDifferentialProbe(env(), isolation)
        try {
          const run = await probe.run(fn("leakyTimerAsync", [NUM], { async: true }), [1])
          expect(run.ts).toMatchObject({ k: "returned", value: 9 })
          expect(run.verdict).toEqual({ bucket: "agree", outcome: "ok" })
          expect(run.faults.map((f) => f.message)).toEqual(["tick"])
          expect(run.faults[0]!.afterCall).toBe(-1)
        } finally {
          probe.close()
        }
      }, 60000)
    }

    // T-RUN-03 review F1: the settle. Real timers firing well after the old 10 ms window, per-call (what `analyze` uses)
    // and per-module; the results and the verdict never move.
    for (const isolation of ["per-call", "per-module"] as const) {
      for (const [name, message] of [["leakyTimer", "tick"], ["lateRejection", "late rej"], ["lateTimer", "late tick"]] as const) {
        it(`${isolation}: ${name} (a timer that fires after the reply) is observed in ProbeRun.faults; the call's outcome and verdict are untouched`, async () => {
          const probe = openDifferentialProbe(env(), isolation)
          try {
            const run = await probe.run(fn(name), [1])
            expect(run.ts).toMatchObject({ k: "returned", value: 9 })
            expect(run.verdict).toEqual({ bucket: "agree", outcome: "ok" })
            // A per-call worker settles before its reply (placed before call 0's reply); a per-module worker is settled after it (placed after call 0).
            expect(run.faults).toEqual([{ message, afterCall: isolation === "per-call" ? -1 : 0, call: 0 }])
            expect((await probe.run(fn("inc"), [1])).faults).toEqual([])
          } finally {
            probe.close()
          }
        }, 60000)
      }
    }

    // T-RUN-03 review F6: a timer that exits or blocks the worker after the call returned cannot change the call's outcome or the verdict.
    for (const name of ["exitTimer", "spinTimer"]) {
      it(`per-call: ${name} (the module's own timer kills or blocks the worker during the settle): ts is \`returned 9\`, the verdict agrees, the death is a fault`, async () => {
        const probe = openDifferentialProbe(env(), "per-call")
        try {
          const run = await probe.run(fn(name), [1])
          expect(run.ts).toMatchObject({ k: "returned", value: 9 })
          expect(run.verdict).toEqual({ bucket: "agree", outcome: "ok" })
          expect(run.faults).toHaveLength(1)
          expect(run.faults[0]!.message).toMatch(/killed the worker|blocked the worker/)
          expect((await probe.run(fn("inc"), [1])).faults).toEqual([])
        } finally {
          probe.close()
        }
      }, 60000)
    }

    it("LIMIT: a timer later than the settle bound (100 ms) is not observed; the run is clean and the fault is never invented", async () => {
      for (const isolation of ["per-call", "per-module"] as const) {
        const probe = openDifferentialProbe(env(), isolation)
        try {
          const run = await probe.run(fn("tooLateTimer"), [1])
          expect(run.ts).toMatchObject({ k: "returned", value: 9 })
          expect(run.verdict).toEqual({ bucket: "agree", outcome: "ok" })
          expect(run.faults, isolation).toEqual([])
        } finally {
          probe.close()
        }
      }
    }, 60000)
  })

  describe("answers that cannot be paired with requests (EL-COMP-009 section 7.1)", () => {
    it("an oracle line with no request pending is counted on the run that read it, once, and that run is no verdict", async () => {
      const probe = openDifferentialProbe(env(), "per-call")
      try {
        const run = await probe.run(fn("twice"), [0])
        expect(run.unsolicited).toBe(1)
        expect(run.verdict).toMatchObject({ bucket: "harness", detail: expect.stringContaining("1 answer line(s) with no request pending") })
        // Reported once: the next call, whose answer is clean, carries none (the stray line of THAT call is its own).
        const next = await probe.run(fn("inc"), [1])
        expect(next).toMatchObject({ unsolicited: 0, verdict: { bucket: "agree", outcome: "ok" } })
        // The line too many comes first, and the case gets it: 0 is what the TypeScript returns, the answer of the model is 1.
        const before = await probe.run(fn("strayFirst"), [0])
        expect(before).toMatchObject({ unsolicited: 1, verdict: { bucket: "harness", detail: expect.stringContaining("1 answer line(s) with no request pending") } })
        const skipped = await probe.run(fn("inc", [NUM], { refused: "r" }), [1])
        expect(skipped.unsolicited).toBe(0)
      } finally {
        probe.close()
      }
    }, 60000)

    it.each([
      ["the answer to the runner's own first request comes twice", "answer"],
      ["a line comes before the first answer", '\'{"ok":{"int":"2"}}\''],
    ])("no case gets the answer to another request, and none is judged by it: %s (T-P6-527)", async (_, first) => {
      const file = join(dir, "shifted.mjs")
      // From then on each answer comes one request late, when the next case is waiting for its own.
      writeFileSync(file, `let late = null
;(await import("node:readline")).createInterface({ input: process.stdin }).on("line", (line) => {
  const { fn, args } = JSON.parse(line)
  const answer = JSON.stringify(fn.endsWith("#inc") ? { ok: { int: String(Number(args[0].int) + 1) } } : { error: "unknown function " + fn })
  console.log(late ?? ${first})
  late = answer
})
`)
      const probe = openDifferentialProbe(env({ oracle: { command: ENV.execPath, args: [file], cwd: dir } }), "per-call")
      try {
        for (const n of [1, 1, 5]) {
          const { verdict, unsolicited } = await probe.run(fn("inc"), [n])
          expect(verdict, `inc(${n}), ${unsolicited} line(s) too many`).toMatchObject({ bucket: "harness", detail: expect.stringContaining("out of step") })
        }
      } finally {
        probe.close()
      }
    }, 60000)
  })
})
