// T-RUN-02, T-RUN-03 (D-06 Decisions 5 to 7): the production ReplayTarget. `tsReplayOf`
// and `leanReplayOf` are the type-checked mappings between drt's TsOutcome / Verdict /
// LeanSide and smt's TsReplay / LeanReplay, so every variant is a row; a new variant makes
// the tables below fail to COMPILE. The live rows run the real module through drt's runner
// (a worker thread) and a fake oracle process, which is why this file is in SPAWNING_TESTS.

import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"

import type { Erased, LeanAnswer, LeanSide, NodeCapture, OutsideReason, ProbeRun, TsOutcome, Verdict } from "@ts-lean/drt"
import type { LeanReplay, ReplayRequest, TsReplay } from "@ts-lean/smt"
import { programTypeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirFunction, TsirModule, TsirType } from "@ts-lean/tsir"
import { drtFunctionOf, erasedReason, leanReplayOf, NO_ORACLE, openReplayTarget, replayRunOf, tsReplayOf } from "../src/replay-target.ts"

const error = (message: string): TsOutcome => ({
  k: "threw",
  thrown: { k: "error", error: { ctor: "Error", name: "Error", message } },
  argsAfter: [],
  erased: [],
})

describe("tsReplayOf: every TsOutcome variant maps to the right TsReplay", () => {
  // Record<TsOutcome["k"], ...>: a variant added to drt's union is a compile error here.
  const TABLE = {
    returned: [
      [{ k: "returned", value: 7, argsAfter: [], erased: [] }, { k: "returned", value: 7 }],
      [{ k: "returned", value: 7n, argsAfter: [1], erased: [] }, { k: "returned", value: 7n }],
      [
        { k: "returned", value: {}, argsAfter: [], erased: [{ path: "$", what: "instance", detail: "Point" }] },
        { k: "outside", reason: "the structured clone erases an instance of Point at $" },
      ],
      [
        { k: "returned", value: [1], argsAfter: [], erased: [{ path: "$[1]", what: "hole" }, { path: "$[2]", what: "hole" }] },
        { k: "outside", reason: "the structured clone erases an array hole at $[1] (and 1 more)" },
      ],
      [
        { k: "returned", value: 1, argsAfter: [{}], erased: [{ path: "$arg0.x", what: "accessor" }] },
        { k: "outside", reason: "the structured clone erases an accessor property at $arg0.x" },
      ],
      [
        { k: "returned", value: 1, argsAfter: [{}], erased: [{ path: "$arg0", what: "symbol-keys" }] },
        { k: "outside", reason: "the structured clone erases symbol keys at $arg0" },
      ],
    ],
    threw: [
      [error("boom"), { k: "threw", message: "boom" }],
      [{ k: "threw", thrown: { k: "value", value: "zero" }, argsAfter: [], erased: [] }, { k: "threw", message: "zero" }],
      [{ k: "threw", thrown: { k: "value", value: 42 }, argsAfter: [], erased: [] }, { k: "threw", message: "42" }],
      // A throw is a throw, whatever the arguments the call left behind look like.
      [
        { k: "threw", thrown: { k: "error", error: { ctor: "Error", name: "Error", message: "m" } }, argsAfter: [{}], erased: [{ path: "$arg0", what: "instance" }] },
        { k: "threw", message: "m" },
      ],
    ],
    stack: [[{ k: "stack" }, { k: "outside", reason: "call-stack RangeError: bounded recursion is a realm assumption" }]],
    timeout: [[{ k: "timeout", ms: 5000 }, { k: "timeout", reason: "timed out after 5000 ms" }]],
    runner: [
      [{ k: "runner", cause: "load", message: "cannot load module /x.ts: boom" }, { k: "failed", reason: "cannot load module /x.ts: boom" }],
      [{ k: "runner", cause: "load-timeout", message: "load timed out" }, { k: "failed", reason: "load timed out" }],
      [{ k: "runner", cause: "not-callable", message: "export is not a function" }, { k: "failed", reason: "export is not a function" }],
      [{ k: "runner", cause: "uncloneable", message: "result cannot be cloned" }, { k: "failed", reason: "result cannot be cloned" }],
      [{ k: "runner", cause: "died", message: "worker died" }, { k: "failed", reason: "worker died" }],
    ],
  } satisfies Record<TsOutcome["k"], ReadonlyArray<readonly [TsOutcome, TsReplay]>>

  for (const [kind, rows] of Object.entries(TABLE)) {
    it(`${kind}: ${rows.length} row(s)`, () => {
      for (const [outcome, expected] of rows as ReadonlyArray<readonly [TsOutcome, TsReplay]>) {
        expect(tsReplayOf(outcome)).toEqual(expected)
      }
    })
  }

  it("only a returned run with no erased facts is a value; a stack overflow never maps to threw", () => {
    const kinds = Object.values(TABLE).flat().map(([outcome, replay]) => [outcome.k, replay.k] as const)
    expect(kinds.filter(([, replayKind]) => replayKind === "threw").map(([k]) => k)).toEqual(["threw", "threw", "threw", "threw"])
    expect(kinds.filter(([k]) => k === "stack").map(([, replayKind]) => replayKind)).toEqual(["outside"])
  })

  it("names the first erased fact and counts the rest", () => {
    const facts: Erased[] = [{ path: "$.a", what: "instance" }, { path: "$.b", what: "accessor" }, { path: "$.c", what: "hole" }]
    expect(erasedReason(facts)).toBe("the structured clone erases an instance of a class at $.a (and 2 more)")
  })
})

describe("leanReplayOf: every Verdict bucket and LeanSide variant maps to the right LeanReplay (D-06 Decision 6)", () => {
  const node: NodeCapture = { k: "ok", value: { k: "int", digits: "0" }, post: [], violations: [] }
  const answer: LeanAnswer = { k: "ok", value: { k: "int", digits: "4" } }
  const answered: LeanSide = { k: "answered", answer }
  const skipped: LeanSide = { k: "skipped", reason: "no oracle entry: refused" }

  // Record<Verdict["bucket"], ...>: a bucket added to drt's union is a compile error here.
  const BUCKETS = {
    agree: [{ bucket: "agree", outcome: "ok" }, { k: "agree" }],
    divergence: [{ bucket: "divergence", kind: "ok/ok", detail: "d" }, { k: "diverge", kind: "ok/ok", ts: 'ok {"int":"0"}', lean: '{"ok":{"int":"4"}}' }],
    outside: [{ bucket: "outside", reason: "fail:unsupported" }, { k: "outside", reason: "fail:unsupported" }],
    harness: [{ bucket: "harness", detail: "oracle protocol violation" }, { k: "harness", detail: "oracle protocol violation" }],
  } satisfies Record<Verdict["bucket"], readonly [Verdict, LeanReplay]>

  for (const [bucket, [verdict, expected]] of Object.entries(BUCKETS) as ReadonlyArray<readonly [string, readonly [Verdict, LeanReplay]]>) {
    it(`an answered Lean side with a ${bucket} verdict is ${expected.k}`, () => {
      expect(leanReplayOf(answered, verdict, node)).toEqual(expected)
    })
  }

  it("a skipped Lean side keeps its reason, whatever the verdict slot holds", () => {
    expect(leanReplayOf(skipped, null, node)).toEqual({ k: "skipped", reason: "no oracle entry: refused" })
    expect(leanReplayOf(skipped, { bucket: "agree", outcome: "ok" }, node)).toEqual({ k: "skipped", reason: "no oracle entry: refused" })
  })

  it("a process that could not be started is a skip with its cause; a Lean crash mid-run stays outside (review F2)", () => {
    const never: LeanSide = { k: "answered", answer: { k: "crash", detail: "oracle could not start: spawn /x/tsl-oracle ENOENT" } }
    const verdict: Verdict = { bucket: "outside", reason: "crash" }
    expect(leanReplayOf(never, verdict, node)).toEqual({ k: "skipped", reason: "oracle unavailable: oracle could not start: spawn /x/tsl-oracle ENOENT" })
    const crashed: LeanSide = { k: "answered", answer: { k: "crash", detail: "oracle exited (code 1, signal null)" } }
    expect(leanReplayOf(crashed, verdict, node)).toEqual({ k: "outside", reason: "crash" })
  })

  it("a TS timeout against a Lean value is outside, never a divergence without a finding (review F3); every other kind stays a divergence", () => {
    for (const kind of ["timeout/ok", "timeout/throw"] as const) {
      const lean = leanReplayOf(answered, { bucket: "divergence", kind, detail: "d" }, { k: "timeout", ms: 5000 } as unknown as NodeCapture)
      expect(lean.k).toBe("outside")
      expect(lean.k === "outside" ? lean.reason : "").toContain(`${kind}: the TypeScript call timed out`)
    }
    expect(leanReplayOf(answered, { bucket: "divergence", kind: "ok/throw", detail: "d" }, node).k).toBe("diverge")
  })

  it("answers with no request pending make the Lean side a harness finding, never agreement, whatever the pair says (review gap)", () => {
    for (const verdict of [{ bucket: "agree", outcome: "ok" }, { bucket: "divergence", kind: "ok/ok", detail: "d" }, { bucket: "outside", reason: "crash" }] as const) {
      expect(leanReplayOf(answered, verdict, node, 2)).toEqual({ k: "harness", detail: "the oracle wrote 2 answer line(s) with no request pending: answers cannot be paired with requests (EL-COMP-009 §7.1)" })
    }
    expect(leanReplayOf(answered, { bucket: "agree", outcome: "ok" }, node, 0)).toEqual({ k: "agree" })
    // A skipped side ran no oracle: nothing to pair.
    expect(leanReplayOf(skipped, null, node, 3)).toEqual({ k: "skipped", reason: "no oracle entry: refused" })
  })

  it("an answered side with no verdict is a harness finding, never agreement", () => {
    expect(leanReplayOf(answered, null, node)).toEqual({ k: "harness", detail: "the oracle answered but the pair was not classified" })
  })

  it("every outside reason of the comparator (Lean fail / none / timeout / crash, a Node stack overflow) is outside", () => {
    const reasons: OutsideReason[] = ["fail:input:nonIntegral", "none:external", "none:divergence", "div?", "crash", "node-stack"]
    for (const reason of reasons) expect(leanReplayOf(answered, { bucket: "outside", reason }, node)).toEqual({ k: "outside", reason })
  })

  it("replayRunOf maps both sides, the request line and the faults of one probe run", () => {
    const run: ProbeRun = {
      ts: { k: "returned", value: 3, argsAfter: [], erased: [] },
      node: { k: "ok", value: { k: "int", digits: "3" }, post: [], violations: [] },
      lean: { k: "answered", answer: { k: "ok", value: { k: "int", digits: "3" } } },
      verdict: { bucket: "agree", outcome: "ok" },
      request: '{"fn":"v:m.ts#f","args":[]}',
      faults: [{ message: "rej", afterCall: -1 }],
      unsolicited: 0,
    }
    expect(replayRunOf(run)).toEqual({ ts: { k: "returned", value: 3 }, lean: { k: "agree" }, request: run.request, faults: [{ message: "rej", afterCall: -1 }] })
    // T-P6-281: a settle the runner gave up says nothing about the module, so it is not among its faults.
    const lost = { message: "the settle after a call returned was given up", afterCall: -1, undecided: true } as const
    expect(replayRunOf({ ...run, faults: [lost, ...run.faults] })).toEqual({
      ...replayRunOf(run), undecided: ['whether the module leaves a runner fault is undecided: "the settle after a call returned was given up" (after call -1)'],
    })
  })
})

describe("openReplayTarget: the real module through drt's probe", () => {
  const dirs: string[] = []
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
  })
  const moduleFile = (source: string, name = "index.ts"): string => {
    const dir = mkdtempSync(join(tmpdir(), "tslean-replay-target-"))
    dirs.push(dir)
    writeFileSync(join(dir, name), source)
    return join(dir, name)
  }
  const NUM: TsirType = { k: "num" }
  const BIG = { k: "bigint" } as unknown as TsirType
  const fn = (name: string, params: readonly TsirType[] = []): TsirFunction =>
    ({
      id: `v:index.ts#${name}`,
      name,
      exported: true,
      typeParams: [],
      params: params.map((type, i) => ({ id: `l:p${i}`, name: `p${i}`, type })),
      result: NUM,
      throws: null,
      effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] },
    }) as unknown as TsirFunction
  const mod = { path: "index.ts", types: [], functions: [], constants: [], externals: [], assumptions: [] } as unknown as TsirModule
  const request = (modulePath: string, name: string, args: readonly unknown[], params: readonly TsirType[] = args.map(() => NUM)): ReplayRequest => ({ module: mod, fn: fn(name, params), modulePath, args })

  /** A fake oracle: `inc` is n + 1, `wrong` is n + 2, `fails` is outside the model, `garbled` is not JSON. Any other id, as that of the
   * request behind each case, which has no arguments, is unknown. */
  const oracleScript = (): { command: string; args: string[]; cwd: string } => {
    const path = moduleFile(
      [
        'let buf = ""',
        'process.stdin.setEncoding("utf8")',
        'process.stdin.on("data", (c) => { buf += c; let nl; while ((nl = buf.indexOf("\\n")) >= 0) { const r = JSON.parse(buf.slice(0, nl)); buf = buf.slice(nl + 1); answer(r) } })',
        'function answer(r) {',
        '  const name = r.fn.slice(r.fn.indexOf("#") + 1); const n = Number(r.args[0]?.int)',
        '  const out = name === "inc" ? { ok: { int: String(n + 1) } } : name === "wrong" ? { ok: { int: String(n + 2) } } : name === "fails" ? { fail: "unsupported" } : name === "garbled" ? null : { error: "unknown " + r.fn }',
        '  process.stdout.write((out === null ? "not json" : JSON.stringify(out)) + "\\n")',
        '}',
      ].join("\n"),
      "oracle.mjs",
    )
    return { command: process.execPath, args: [path], cwd: dirs[0]! }
  }
  const SOURCE = [
    "export function inc(n: number): number { return n + 1 }",
    "export function wrong(n: number): number { return n + 1 }",
    "export function fails(n: number): number { return n }",
    "export function garbled(n: number): number { return n }",
    "export function big(n: number, u: bigint): number { return n }",
    "export function leak(n: number): number { Promise.reject(new Error('rej')); return n }",
    "export function exitT(n: number): number { setTimeout(() => process.exit(3), 10); return n }",
    "export function spinT(n: number): number { setTimeout(() => { for (;;) { /* blocks */ } }, 10); return n }",
    "export function boom(): number { throw new RangeError('x must be positive') }",
    "export function deep(n: number): number { return deep(n + 1) + 1 }",
    "export class K { x = 1 }",
    "export function inst(): K { return new K() }",
    "export function hang(): number { for (;;) { /* never */ } }",
  ].join("\n")

  it("asks both sides: agree, diverge (a different value), outside (a Lean fail) and harness (a garbled answer), each as the table says", async () => {
    const path = moduleFile(SOURCE)
    const target = openReplayTarget({ timeoutMs: 5000, oracle: () => oracleScript() })
    try {
      const run = async (name: string) => target.replay(request(path, name, [1]))
      const agree = await run("inc")
      expect(agree).toMatchObject({ ts: { k: "returned", value: 2 }, lean: { k: "agree" }, faults: [] })
      expect(agree.request).toBe('{"fn":"v:index.ts#inc","args":[{"int":"1"}]}')
      expect((await run("wrong")).lean).toEqual({ k: "diverge", kind: "ok/ok", ts: 'ok {"int":"2"}', lean: '{"ok":{"int":"3"}}' })
      expect((await run("fails")).lean).toEqual({ k: "outside", reason: "fail:unsupported" })
      expect((await run("garbled")).lean.k).toBe("harness")
    } finally {
      target.close()
    }
  }, 60_000)

  it("skips the Lean side with its reason: no entry (the refusal), an argument without a tsl-value form (the TS side still runs), no oracle, disabled", async () => {
    const path = moduleFile(SOURCE)
    const refused = openReplayTarget({ timeoutMs: 5000, functions: (_id, r) => ({ ...drtFunctionOf(r), refused: "TSL-E500: unsupported call" }), oracle: () => oracleScript() })
    const none = openReplayTarget({ timeoutMs: 5000 })
    const off = openReplayTarget({ timeoutMs: 5000, leanReplay: "off", oracle: () => oracleScript() })
    try {
      expect((await refused.replay(request(path, "inc", [1]))).lean).toEqual({ k: "skipped", reason: "no oracle entry: TSL-E500: unsupported call" })
      const big = await none.replay(request(path, "big", [1, 0n], [NUM, BIG]))
      expect(big.ts).toEqual({ k: "returned", value: 1 })
      expect(big.lean.k).toBe("skipped")
      expect(big.lean.k === "skipped" ? big.lean.reason : "").toMatch(/^argument p1 \(.*\): .*bigint/)
      expect(big.request).toBeNull()
      // An argument with no tsl-value form is named before the refusal (the more specific reason for this attempt); a refusal
      // is still the reason when every argument encodes, and the oracle is asked in neither case.
      const refusedBig = await refused.replay(request(path, "big", [1, 0n], [NUM, BIG]))
      expect(refusedBig.lean.k === "skipped" ? refusedBig.lean.reason : "").toMatch(/^argument p1 \(.*\): .*bigint/)
      expect(refusedBig.request).toBeNull()
      expect((await none.replay(request(path, "inc", [1]))).lean).toEqual({ k: "skipped", reason: NO_ORACLE })
      const disabled = await off.replay(request(path, "inc", [1]))
      expect(disabled.lean).toEqual({ k: "skipped", reason: "disabled" })
      expect(disabled.ts).toEqual({ k: "returned", value: 2 })
      // `off` is the reason whatever else would have skipped the Lean side (a bigint argument, a refusal).
      expect((await off.replay(request(path, "big", [1, 0n], [NUM, BIG]))).lean).toEqual({ k: "skipped", reason: "disabled" })
      const offRefused = openReplayTarget({ timeoutMs: 5000, leanReplay: "off", functions: (_id, r) => ({ ...drtFunctionOf(r), refused: "x" }) })
      try {
        expect((await offRefused.replay(request(path, "inc", [1]))).lean).toEqual({ k: "skipped", reason: "disabled" })
      } finally {
        offRefused.close()
      }
    } finally {
      refused.close()
      none.close()
      off.close()
    }
  }, 60_000)

  it("a scope gives each group of requests its own oracle, resolved lazily and once per scope (the program's and the bench's)", async () => {
    const path = moduleFile(SOURCE)
    const asked: string[] = []
    const target = openReplayTarget({
      timeoutMs: 5000,
      codec: valueCodec(programTypeTable([mod])),
      scope: (r) => (r.fn.name === "inc" ? "program" : "bench"),
      oracle: (scope) => {
        asked.push(scope)
        return { unavailable: `oracle unavailable: ${scope}` }
      },
    })
    try {
      expect(asked).toEqual([])
      const reason = async (name: string): Promise<string> => {
        const lean = (await target.replay(request(path, name, [1]))).lean
        return lean.k === "skipped" ? lean.reason : lean.k
      }
      expect(await reason("inc")).toBe("oracle unavailable: program")
      expect(await reason("inc")).toBe("oracle unavailable: program")
      expect(await reason("wrong")).toBe("oracle unavailable: bench")
      expect(await reason("wrong")).toBe("oracle unavailable: bench")
      expect(asked).toEqual(["program", "bench"])
    } finally {
      target.close()
    }
  }, 60_000)

  it("resolves the oracle lazily: at most once, only when an attempt can reach the Lean side, and an unavailable one is the reason", async () => {
    const path = moduleFile(SOURCE)
    let calls = 0
    const target = openReplayTarget({ timeoutMs: 5000, oracle: () => { calls += 1; return { unavailable: "oracle unavailable: lake missing" } } })
    try {
      // An argument with no tsl-value form never reaches the Lean side: nothing is built.
      await target.replay(request(path, "big", [1, 0n], [NUM, BIG]))
      expect(calls).toBe(0)
      expect((await target.replay(request(path, "inc", [1]))).lean).toEqual({ k: "skipped", reason: "oracle unavailable: lake missing" })
      expect((await target.replay(request(path, "inc", [2]))).lean).toEqual({ k: "skipped", reason: "oracle unavailable: lake missing" })
      expect(calls).toBe(1)
    } finally {
      target.close()
    }
    let never = 0
    const off = openReplayTarget({ timeoutMs: 5000, leanReplay: "off", oracle: () => { never += 1; return { unavailable: "x" } } })
    try {
      await off.replay(request(path, "inc", [1]))
      expect(never).toBe(0)
    } finally {
      off.close()
    }
  }, 60_000)

  it("copies the runner faults of the attempt into the run, without touching the TS side", async () => {
    const path = moduleFile(SOURCE)
    const target = openReplayTarget({ timeoutMs: 5000 })
    try {
      const run = await target.replay(request(path, "leak", [4]))
      expect(run.ts).toEqual({ k: "returned", value: 4 })
      expect(run.faults).toEqual([{ message: "rej", afterCall: -1 }])
      // Per-call isolation: the next attempt is a fresh module, with its own fault, not the earlier one again.
      expect((await target.replay(request(path, "inc", [4]))).faults).toEqual([])
    } finally {
      target.close()
    }
  }, 60_000)

  // T-RUN-03 review F6: the replay (always per-call) is the TS side's own outcome, whatever its timers do after it returned.
  for (const name of ["exitT", "spinT"]) {
    it(`${name}: a timer the module armed kills or blocks the worker after the call returned; the TS side is still \`returned\` (so replayStatus stays ok), the death is a fault, the Lean side is untouched`, async () => {
      const path = moduleFile(SOURCE)
      const target = openReplayTarget({ timeoutMs: 5000 })
      try {
        const run = await target.replay(request(path, name, [4]))
        expect(run.ts).toEqual({ k: "returned", value: 4 })
        expect(run.lean).toEqual({ k: "skipped", reason: NO_ORACLE })
        expect(run.faults).toHaveLength(1)
        expect(run.faults[0]!.message).toMatch(/killed the worker|blocked the worker/)
      } finally {
        target.close()
      }
    }, 60_000)
  }

  it("a throw, a stack overflow, a class instance, a hang and a missing module each map as the table says", async () => {
    const target = openReplayTarget({ timeoutMs: 1000 })
    try {
      const path = moduleFile(SOURCE)
      expect((await target.replay(request(path, "boom", []))).ts).toEqual({ k: "threw", message: "x must be positive" })
      expect((await target.replay(request(path, "deep", [0]))).ts).toEqual({ k: "outside", reason: "call-stack RangeError: bounded recursion is a realm assumption" })
      expect((await target.replay(request(path, "inst", []))).ts).toEqual({ k: "outside", reason: "the structured clone erases an instance of K at $" })
      expect((await target.replay(request(path, "hang", []))).ts).toEqual({ k: "timeout", reason: "timed out after 1000 ms" })
      const missing = (await target.replay(request(join(dirs[0]!, "missing.ts"), "f", []))).ts
      expect(missing.k).toBe("failed")
      if (missing.k === "failed") expect(missing.reason).toContain("cannot load module")
      // The hang restarted the worker; the next call is served.
      expect((await target.replay(request(path, "boom", []))).ts.k).toBe("threw")
    } finally {
      target.close()
    }
  }, 60_000)

  it("module state never carries over between replays of one module (per-call isolation)", async () => {
    const target = openReplayTarget({ timeoutMs: 5000 })
    try {
      const path = moduleFile("let calls = 0\nexport function next(): number { calls += 1; return calls }\n")
      const seen: unknown[] = []
      for (let i = 0; i < 3; i += 1) {
        const ts = (await target.replay(request(path, "next", []))).ts
        seen.push(ts.k === "returned" ? ts.value : ts)
      }
      expect(seen).toEqual([1, 1, 1])
    } finally {
      target.close()
    }
  }, 60_000)

  it("close() while a call is in flight ends it as failed: the target leaves no worker behind", async () => {
    const target = openReplayTarget({ timeoutMs: 30_000 })
    const path = moduleFile("export function hang(): number { for (;;) { /* never */ } }\n")
    const pending = target.replay(request(path, "hang", []))
    await new Promise((done) => setTimeout(done, 500))
    target.close()
    const run = await pending
    expect(run.ts.k).toBe("failed")
    expect(run.ts.k === "failed" ? run.ts.reason : "").toMatch(/closed/)
  }, 60_000)

  it("serves two modules from one target; after close() a replay is failed and starts nothing", async () => {
    const target = openReplayTarget({ timeoutMs: 5000 })
    const a = moduleFile("export function f(): number { return 1 }\n")
    const b = moduleFile("export function f(): number { return 2 }\n")
    expect((await target.replay(request(a, "f", []))).ts).toEqual({ k: "returned", value: 1 })
    expect((await target.replay(request(b, "f", []))).ts).toEqual({ k: "returned", value: 2 })
    target.close()
    const after = await target.replay(request(a, "f", []))
    expect(after.ts).toEqual({ k: "failed", reason: "the replay target was closed" })
    expect(after.lean).toEqual({ k: "skipped", reason: "the replay target was closed" })
    target.close()
  }, 60_000)
})
