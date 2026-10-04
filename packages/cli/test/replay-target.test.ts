// T-RUN-02 (D-06 Decision 5): the production ReplayTarget. `tsReplayOf` is the
// one type-checked mapping between drt's TsOutcome and smt's TsReplay, so every
// variant is a row; a new variant makes the table below fail to COMPILE.
// The live rows run the real module through drt's runner (a worker thread),
// which is why this file is in SPAWNING_TESTS.

import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"

import type { Erased, TsOutcome } from "@ts-lean/drt"
import type { TsReplay } from "@ts-lean/smt"
import type { TsirFunction, TsirModule } from "@ts-lean/tsir"
import { erasedReason, LEAN_NOT_YET, openReplayTarget, tsReplayOf } from "../src/replay-target.ts"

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
    timeout: [[{ k: "timeout", ms: 5000 }, { k: "failed", reason: "timed out after 5000 ms" }]],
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

describe("openReplayTarget: the real module through drt's runner", () => {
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
  const fn = (name: string): TsirFunction => ({ id: `v:index.ts#${name}`, name }) as unknown as TsirFunction
  const mod = { path: "index.ts" } as unknown as TsirModule
  const request = (modulePath: string, name: string, args: readonly unknown[]) => ({ module: mod, fn: fn(name), modulePath, args })

  it("runs the export on the arguments; the Lean side is skipped until T-RUN-03; the oracle line is absent", async () => {
    const target = openReplayTarget({ timeoutMs: 5000 })
    try {
      const path = moduleFile("export function add(a: number, b: bigint): unknown { return [a + 1, b + 1n] }\n")
      const run = await target.replay(request(path, "add", [1, 2n]))
      expect(run).toEqual({ ts: { k: "returned", value: [2, 3n] }, lean: LEAN_NOT_YET, request: null })
      expect(LEAN_NOT_YET).toEqual({ k: "skipped", reason: "lean replay lands in T-RUN-03" })
    } finally {
      target.close()
    }
  }, 60_000)

  it("a throw, a stack overflow, a class instance, a hang and a missing module each map as the table says", async () => {
    const target = openReplayTarget({ timeoutMs: 1000 })
    try {
      const path = moduleFile(
        [
          "export function boom(): number { throw new RangeError('x must be positive') }",
          "export function deep(n: number): number { return deep(n + 1) + 1 }",
          "export class K { x = 1 }",
          "export function inst(): K { return new K() }",
          "export function hang(): number { for (;;) { /* never */ } }",
        ].join("\n"),
      )
      expect((await target.replay(request(path, "boom", []))).ts).toEqual({ k: "threw", message: "x must be positive" })
      expect((await target.replay(request(path, "deep", [0]))).ts).toEqual({ k: "outside", reason: "call-stack RangeError: bounded recursion is a realm assumption" })
      expect((await target.replay(request(path, "inst", []))).ts).toEqual({ k: "outside", reason: "the structured clone erases an instance of K at $" })
      expect((await target.replay(request(path, "hang", []))).ts).toEqual({ k: "failed", reason: "timed out after 1000 ms" })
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
    expect(run.ts).toEqual({ k: "failed", reason: "the runner was closed" })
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
    expect(after.lean).toEqual(LEAN_NOT_YET)
    target.close()
  }, 60_000)
})
