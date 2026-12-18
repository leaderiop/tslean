import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { afterAll, describe, expect, it } from "vitest"

import { openTsRunner } from "../src/tsrunner.ts"
import type { EffectCall, EffectOutcome, EffectServices, PortStub } from "../src/effect.ts"

/* T-P5-03c: the DRT runner runs an Effect-returning export with `Effect.runSyncExit` of the module's own `effect`
 * runtime, binds its ports from the module's Layer exports or from generated stubs, and encodes the Exit as
 * success / failure (E) / defect (EL-COMP-011 §2). The corpus fixtures (`fixtures/apps`) are run as they are; the
 * edge cases use a module written under the OS temp dir, never the repository (T-P5-20). It must load the
 * repository's `effect`, so the scratch dir links it as `node_modules/effect` (Node resolves the link to its real
 * path, so the module, the runner's `require.resolve("effect")` from it and the corpus fixtures share one runtime),
 * as T-P5-11's effect-gate tests do. */

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..")
const fixture = (name: string): string => path.join(root, "fixtures/apps", name)
const EFFECT_PACKAGE = path.dirname(createRequire(path.join(root, "package.json")).resolve("effect/package.json"))
const dir = mkdtempSync(path.join(os.tmpdir(), "drt-effect-"))
mkdirSync(path.join(dir, "node_modules"))
symlinkSync(EFFECT_PACKAGE, path.join(dir, "node_modules", "effect"))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const edges = path.join(dir, "edges.ts")
writeFileSync(
  edges,
  `import { Cause, Context, Data, Effect, Layer } from "effect"
export class NotFound extends Data.TaggedError("NotFound")<{ readonly id: string }> {}
export class Point extends Data.TaggedClass("Point")<{ readonly x: number }> {}
export class Plain { readonly v: number; constructor(v: number) { this.v = v } }
export interface CounterShape { readonly next: (by: number) => Effect.Effect<number, string> }
export const Counter = Context.Service<CounterShape>("Counter")
export const failTagged = (id: string) => Effect.gen(function* () { return yield* Effect.fail(new NotFound({ id })) })
export const point = (x: number) => Effect.succeed(new Point({ x }))
export const plain = (v: number) => Effect.succeed(new Plain(v))
export const plainValue = (x: number) => new Point({ x })
export const throwsInGen = (n: number) => Effect.gen(function* () { if (n > 0) throw new TypeError("boom " + n); return n })
export const dies = (v: number) => Effect.die({ code: v })
export const throwsBefore = (n: number): Effect.Effect<number> => { throw new RangeError("before " + n) }
export const notAnEffect = (n: number) => n + 1
export const constant = Effect.succeed(42)
export const sleeps = Effect.sleep(5000)
export const interrupted = Effect.interrupt
export const empty = Effect.failCause(Cause.empty)
export const twoReasons = Effect.failCause(Cause.combine(Cause.fail("first"), Cause.die("second")))
const deep = (n: number): number => deep(n + 1) + 1
export const overflows = Effect.sync(() => deep(0))
export const spins = Effect.sync(() => { for (;;) {} })
export const count = (times: number) => Effect.gen(function* () {
  const c = yield* Counter
  let last = 0
  for (let i = 0; i < times; i += 1) last = yield* c.next(i)
  return last
})
export const sum = (...xs: number[]) => Effect.succeed(xs.reduce((a, b) => a + b, 0))
export const pushes = (xs: number[]) => Effect.sync(() => { xs.push(9); return xs.length })
export const CounterTen = Layer.succeed(Counter, { next: (by: number) => Effect.succeed(10 + by) })
export const notALayer = 3
export const symbolKeyed = Effect.sync(() => ({ [Symbol("s")]: 1, a: 2 }))
export interface SinkShape { readonly put: (x: unknown) => Effect.Effect<number> }
export const Sink = Context.Service<SinkShape>("Sink")
export const putsTagged = (id: string) => Effect.gen(function* () { const s = yield* Sink; return yield* s.put(new NotFound({ id })) })
export const putsPlain = (v: number) => Effect.gen(function* () { const s = yield* Sink; yield* s.put(v); return yield* s.put(new Plain(v)) })
export const leavesTagged = (box: { e?: unknown }) => Effect.sync(() => { box.e = new NotFound({ id: "left" }); return 1 })
export const leavesPlain = (n: number, box: { p?: unknown }) => Effect.sync(() => { box.p = new Plain(n); return n })
export const diesTagged = (id: string) => Effect.die({ e: new NotFound({ id }) })
export const throwsAfterPlain = (box: { p?: unknown }): Effect.Effect<number> => { box.p = new Plain(5); throw new RangeError("after plain") }
export const overflowsBefore = (n: number): Effect.Effect<number> => Effect.succeed(deep(n))
export const throwingLayer = (n: number): Layer.Layer<never> => { throw new Error("no layer " + n) }
export const taggedInArray = (id: string) => Effect.succeed([1, new NotFound({ id })])
export const taggedInMap = (id: string) => Effect.succeed(new Map<string, unknown>([["k", new NotFound({ id })]]))
export const taggedInSet = (id: string) => Effect.succeed(new Set<unknown>([new NotFound({ id })]))
`,
)

const NONE: EffectServices = { layers: [], stubs: [] }
const run = (exportName: string, args: readonly unknown[], services: EffectServices = NONE, extra: Partial<EffectCall> = {}): EffectCall => ({ exportName, kind: "function", args, services, ...extra })
const constant = (exportName: string, services: EffectServices = NONE): EffectCall => ({ exportName, kind: "constant", args: [], services })
const stubs = (...ports: PortStub[]): EffectServices => ({ layers: [], stubs: ports })

/** The outcome as an exit (a test failure otherwise). */
const exitOf = (o: EffectOutcome | undefined): Extract<EffectOutcome, { k: "exit" }> => {
  if (o?.k !== "exit") throw new Error(`expected an exit, got ${JSON.stringify(o)}`)
  return o
}
const messageOf = (o: EffectOutcome | undefined): string => (o?.k === "runner" ? o.message : "")
const defectMessage = (o: EffectOutcome | undefined): string => {
  const e = exitOf(o).exit
  return e.k === "defect" && e.defect.k === "error" ? e.defect.error.message : ""
}

const opened: { close(): void }[] = []
const open = (file: string, isolation: "per-call" | "per-module" = "per-module", timeoutMs = 20000) => {
  const r = openTsRunner(file, { timeoutMs, isolation, loadTimeoutMs: 120000 })
  opened.push(r)
  return r
}
afterAll(() => opened.forEach((r) => r.close()))

describe("Effect DRT: the corpus service ports, bound by generated stubs (T-P5-03c)", () => {
  const db = (active: boolean): PortStub => ({ key: "Database", ops: { findUser: [{ k: "succeed", value: { id: "u1", name: "Ada", active } }] } })
  const audit = (accepted: boolean): PortStub => ({ key: "Audit", ops: { record: [{ k: "succeed", value: accepted }] } })
  const runner = open(fixture("service-port.ts"))

  it("a success is the success value, and every port operation call is recorded in order with its arguments", async () => {
    const [o] = await runner.runEffect([run("activate", ["u1"], stubs(db(true), audit(true)))])
    expect(o).toEqual({
      k: "exit",
      exit: { k: "success", value: { id: "u1", name: "Ada", active: true } },
      others: 0,
      portCalls: [
        { key: "Database", op: "findUser", args: ["u1"] },
        { key: "Audit", op: "record", args: ["activated:Ada"] },
      ],
      argsAfter: ["u1"],
      erased: [],
    })
  })

  it("Effect.fail is the typed failure channel, never a defect, and the run stops at it", async () => {
    const [inactive, refused] = await runner.runEffect([run("activate", ["u2"], stubs(db(false), audit(true))), run("activate", ["u3"], stubs(db(true), audit(false)))])
    expect(inactive).toMatchObject({ k: "exit", exit: { k: "failure", error: "InactiveUser" }, portCalls: [{ key: "Database", op: "findUser", args: ["u2"] }] })
    expect(refused).toMatchObject({ k: "exit", exit: { k: "failure", error: "InactiveUser" } })
    expect(exitOf(refused).portCalls.map((c) => c.op)).toEqual(["findUser", "record"])
  })

  it("a port the services do not bind is the runtime's own defect (the harness must bind every port of R)", async () => {
    const [o] = await runner.runEffect([run("activate", ["u1"], stubs(audit(true)))])
    expect(o).toMatchObject({ k: "exit", exit: { k: "defect", defect: { k: "error", error: { ctor: "Error" } } }, portCalls: [] })
    expect(defectMessage(o)).toContain("Database")
  })

  it("a class-form port is bound by its KEY, and a stub's typed failure flows to the caller's failure channel", async () => {
    const r = open(fixture("class-service-port.ts"))
    const found: PortStub = { key: "qadi/Directory", ops: { findUser: [{ k: "succeed", value: { id: "a", name: "Grace" } }] } }
    const missing: PortStub = { key: "qadi/Directory", ops: { findUser: [{ k: "fail", error: "no such user" }] } }
    const [ok, failed] = await r.runEffect([run("lookupName", ["a"], stubs(found)), run("lookupName", ["b"], stubs(missing))])
    expect(ok).toMatchObject({ k: "exit", exit: { k: "success", value: "Grace" }, portCalls: [{ key: "qadi/Directory", op: "findUser", args: ["a"] }] })
    expect(failed).toMatchObject({ k: "exit", exit: { k: "failure", error: "no such user" } })
  })
})

describe("Effect DRT: the fixture's own Layer wiring", () => {
  const runner = open(fixture("signature-history.ts"))
  const query = { subjectId: "s", resourceId: "r" }
  const five: PortStub = { key: "qadi/SignatureHistory", ops: { signaturesFor: [{ k: "succeed", value: ["a", "b", "c", "d", "e"] }] } }

  it("a Layer constant binds the port", async () => {
    const [o] = await runner.runEffect([run("signatureCount", [query], { layers: [{ exportName: "SignatureHistoryNone" }], stubs: [] })])
    expect(o).toMatchObject({ k: "exit", exit: { k: "success", value: 0 }, portCalls: [] })
  })

  it("a Layer builder is called with its arguments", async () => {
    const signatures = [{ subjectId: "s", resourceId: "r", meaning: "m1" }, { subjectId: "s", resourceId: "r", meaning: "m2" }, { subjectId: "t", meaning: "m3" }]
    const [o] = await runner.runEffect([run("signatureCount", [query], { layers: [{ exportName: "signatureHistoryFromSignatures", args: [signatures] }], stubs: [] })])
    expect(o).toMatchObject({ k: "exit", exit: { k: "success", value: 2 } })
  })

  it("a port a layer binds wins over a stub of the same key; without the layer the stub answers", async () => {
    const [layered, stubbed] = await runner.runEffect([
      run("signatureCount", [query], { layers: [{ exportName: "SignatureHistoryNone" }], stubs: [five] }),
      run("signatureCount", [query], stubs(five)),
    ])
    expect(layered).toMatchObject({ k: "exit", exit: { k: "success", value: 0 }, portCalls: [] })
    expect(stubbed).toMatchObject({ k: "exit", exit: { k: "success", value: 5 }, portCalls: [{ key: "qadi/SignatureHistory", op: "signaturesFor", args: [query] }] })
  })

  it("the first listed layer is innermost: it wins over a later one", async () => {
    const one = [{ subjectId: "s", resourceId: "r", meaning: "m1" }]
    const [o] = await runner.runEffect([run("signatureCount", [query], { layers: [{ exportName: "signatureHistoryFromSignatures", args: [one] }, { exportName: "SignatureHistoryNone" }], stubs: [] })])
    expect(o).toMatchObject({ k: "exit", exit: { k: "success", value: 1 } })
  })
})

describe("Effect DRT: the three channels and what stays out of them", () => {
  const runner = open(edges)

  it("a JavaScript exception raised while the effect runs is a defect carrying the Error's constructor, name and message", async () => {
    const [ok, boom] = await runner.runEffect([run("throwsInGen", [0]), run("throwsInGen", [3])])
    expect(ok).toMatchObject({ k: "exit", exit: { k: "success", value: 0 } })
    expect(boom).toMatchObject({ k: "exit", exit: { k: "defect", defect: { k: "error", error: { ctor: "TypeError", name: "TypeError", message: "boom 3" } } } })
  })

  it("Effect.die of a value is a defect carrying the value", async () => {
    const [o] = await runner.runEffect([run("dies", [7])])
    expect(o).toMatchObject({ k: "exit", exit: { k: "defect", defect: { k: "value", value: { code: 7 } } }, erased: [] })
  })

  it("a throw of the call itself, before any Effect exists, is `threw`, not a defect", async () => {
    const [o] = await runner.runEffect([run("throwsBefore", [1])])
    expect(o).toMatchObject({ k: "threw", thrown: { k: "error", error: { ctor: "RangeError", message: "before 1" } }, argsAfter: [1] })
  })

  it("a tagged error is the RECORD of its fields plus _tag (the clone would keep only its message), and not an erased instance", async () => {
    const [o] = await runner.runEffect([run("failTagged", ["k1"])])
    expect(o).toEqual({ k: "exit", exit: { k: "failure", error: { id: "k1", _tag: "NotFound" } }, others: 0, portCalls: [], argsAfter: ["k1"], erased: [] })
  })

  it("a tagged data class is a record; any other class instance is still an erased instance fact", async () => {
    const [p, q] = await runner.runEffect([run("point", [2]), run("plain", [3])])
    expect(p).toMatchObject({ k: "exit", exit: { k: "success", value: { x: 2, _tag: "Point" } }, erased: [] })
    expect(q).toMatchObject({ k: "exit", exit: { k: "success" }, erased: [{ path: "$", what: "instance", detail: "Plain" }] })
  })

  it("an Effect run still reports the facts the clone erases outside data classes (symbol keys)", async () => {
    const [o] = await runner.runEffect([constant("symbolKeyed")])
    expect(o).toMatchObject({ k: "exit", exit: { k: "success", value: { a: 2 } }, erased: [{ path: "$", what: "symbol-keys" }] })
  })

  it("the data-class reading belongs to Effect runs only: an ordinary call returning a data instance keeps its instance fact", async () => {
    const [o] = await runner.run([{ exportName: "plainValue", kind: "function", async: false, args: [1] }])
    expect(o).toMatchObject({ k: "returned", erased: [{ path: "$", what: "instance", detail: "Point" }] })
  })

  it("an exported Effect constant is run as it is", async () => {
    const [o] = await runner.runEffect([constant("constant")])
    expect(o).toMatchObject({ k: "exit", exit: { k: "success", value: 42 } })
  })

  it("an export that does not produce an Effect, a missing function and a reference that is not a Layer are runner verdicts", async () => {
    const [value, missing, layer, notLayer] = await runner.runEffect([
      run("notAnEffect", [1]),
      run("nope", []),
      run("count", [1], { layers: [{ exportName: "notALayer" }], stubs: [] }),
      constant("notAnEffect"),
    ])
    expect(value).toMatchObject({ k: "runner", cause: "not-effect" })
    expect(missing).toMatchObject({ k: "runner", cause: "not-callable" })
    expect(layer).toMatchObject({ k: "runner", cause: "not-effect" })
    expect(messageOf(layer)).toContain("notALayer")
    expect(notLayer).toMatchObject({ k: "runner", cause: "not-effect" })
  })

  it("an effect that needs an asynchronous boundary is a runner verdict, its fiber is interrupted, and the worker serves the next run", async () => {
    const [sleeps, next] = await runner.runEffect([constant("sleeps"), constant("constant")])
    expect(sleeps).toMatchObject({ k: "runner", cause: "async-effect" })
    expect(next).toMatchObject({ k: "exit", exit: { k: "success", value: 42 } })
    // The sleeping fiber's timer is gone: the settle ends with nothing pending.
    await runner.settle()
    expect(runner.pendingAtBound()).toBe(0)
  })

  it("interruption and an empty cause are their own encodings, never one of the three channels", async () => {
    const [i, e] = await runner.runEffect([constant("interrupted"), constant("empty")])
    expect(i).toMatchObject({ k: "exit", exit: { k: "interrupt" } })
    expect(e).toMatchObject({ k: "exit", exit: { k: "empty" } })
  })

  it("the first reason of the cause decides the channel and the others are counted", async () => {
    const [o] = await runner.runEffect([constant("twoReasons")])
    expect(o).toMatchObject({ k: "exit", exit: { k: "failure", error: "first" }, others: 1 })
  })

  it("the engine's call-stack limit while the effect runs is `stack`, not a defect", async () => {
    const [o] = await runner.runEffect([constant("overflows")])
    expect(o).toEqual({ k: "stack" })
  })

  it("a stub answers its replies in order and repeats the last; a die reply is a defect", async () => {
    const counter: PortStub = { key: "Counter", ops: { next: [{ k: "succeed", value: 1 }, { k: "succeed", value: 2 }] } }
    const dying: PortStub = { key: "Counter", ops: { next: [{ k: "succeed", value: 1 }, { k: "die", defect: "gone" }] } }
    const [four, died] = await runner.runEffect([run("count", [4], stubs(counter)), run("count", [3], stubs(dying))])
    expect(four).toMatchObject({ k: "exit", exit: { k: "success", value: 2 } })
    expect(exitOf(four).portCalls.map((c) => c.args)).toEqual([[0], [1], [2], [3]])
    expect(died).toMatchObject({ k: "exit", exit: { k: "defect", defect: { k: "value", value: "gone" } } })
    expect(exitOf(died).portCalls.length).toBe(2)
  })

  it("the reply to a call past the script is the LAST reply, not the script cycled from its start (T-P5-03c review F1)", async () => {
    const counter: PortStub = { key: "Counter", ops: { next: [{ k: "succeed", value: 1 }, { k: "succeed", value: 2 }] } }
    // count(3) returns the reply to the 3rd call: repeat-last gives 2, cycling would give 1.
    const [three] = await runner.runEffect([run("count", [3], stubs(counter))])
    expect(three).toMatchObject({ k: "exit", exit: { k: "success", value: 2 } })
    expect(exitOf(three).portCalls.length).toBe(3)
  })

  it("a script of three replies answers the 3rd call with the 3rd reply (T-P5-03c review F5)", async () => {
    const counter: PortStub = { key: "Counter", ops: { next: [{ k: "succeed", value: 1 }, { k: "succeed", value: 2 }, { k: "succeed", value: 3 }] } }
    // count(n) returns the reply to the n-th call: 1, 2, 3, then 3 again past the script.
    const outs = await runner.runEffect([1, 2, 3, 4].map((n) => run("count", [n], stubs(counter))))
    expect(outs.map((o) => { const e = exitOf(o).exit; return e.k === "success" ? e.value : e })).toEqual([1, 2, 3, 3])
  })

  it("a module Layer binds a port declared in the same module, and stubs never leak from one run into the next", async () => {
    const [layered, unbound] = await runner.runEffect([run("count", [2], { layers: [{ exportName: "CounterTen" }], stubs: [] }), run("count", [1])])
    expect(layered).toMatchObject({ k: "exit", exit: { k: "success", value: 11 } })
    expect(unbound).toMatchObject({ k: "exit", exit: { k: "defect" } })
  })

  it("a rest call spreads its list; the arguments after the run are read back", async () => {
    const [s, p] = await runner.runEffect([run("sum", [[1, 2, 3]], NONE, { rest: true }), run("pushes", [[1]])])
    expect(s).toMatchObject({ k: "exit", exit: { k: "success", value: 6 }, argsAfter: [[1, 2, 3]] })
    expect(p).toMatchObject({ k: "exit", exit: { k: "success", value: 2 }, argsAfter: [[1, 9]] })
  })
})

describe("Effect DRT: tagged data is a record wherever it leaves an Effect run (T-P5-03c review F2)", () => {
  const runner = open(edges)
  const sink: PortStub = { key: "Sink", ops: { put: [{ k: "succeed", value: 7 }] } }
  const isRecord = (v: unknown): void => {
    expect(v).not.toBeInstanceOf(Error)
    expect(Object.getPrototypeOf(v)).toBe(Object.prototype)
  }

  it("a tagged error passed to a stub operation is recorded as its record", async () => {
    const [o] = await runner.runEffect([run("putsTagged", ["p1"], stubs(sink))])
    expect(o).toEqual({ k: "exit", exit: { k: "success", value: 7 }, others: 0, portCalls: [{ key: "Sink", op: "put", args: [{ id: "p1", _tag: "NotFound" }] }], argsAfter: ["p1"], erased: [] })
    isRecord(exitOf(o).portCalls[0]?.args[0])
  })

  it("a tagged error the effect leaves in an argument is read back as its record", async () => {
    const [o] = await runner.runEffect([run("leavesTagged", [{}])])
    expect(o).toEqual({ k: "exit", exit: { k: "success", value: 1 }, others: 0, portCalls: [], argsAfter: [{ e: { id: "left", _tag: "NotFound" } }], erased: [] })
    isRecord((exitOf(o).argsAfter[0] as { e: unknown }).e)
  })

  it("a tagged error inside a die value is its record", async () => {
    const [o] = await runner.runEffect([run("diesTagged", ["d1"])])
    expect(o).toEqual({ k: "exit", exit: { k: "defect", defect: { k: "value", value: { e: { id: "d1", _tag: "NotFound" } } } }, others: 0, portCalls: [], argsAfter: ["d1"], erased: [] })
    const e = exitOf(o).exit
    isRecord(e.k === "defect" && e.defect.k === "value" ? (e.defect.value as { e: unknown }).e : undefined)
  })

  const successOf = (o: EffectOutcome | undefined): unknown => { const e = exitOf(o).exit; return e.k === "success" ? e.value : undefined }

  it("a tagged error inside an array is its record (T-P5-03c review F6)", async () => {
    const [o] = await runner.runEffect([run("taggedInArray", ["a1"])])
    const v = successOf(o) as unknown[]
    expect(Array.isArray(v)).toBe(true)
    expect(v).toEqual([1, { id: "a1", _tag: "NotFound" }])
    isRecord(v[1])
  })

  it("a tagged error as a Map value is its record (T-P5-03c review F6)", async () => {
    const [o] = await runner.runEffect([run("taggedInMap", ["m1"])])
    const v = successOf(o) as Map<string, unknown>
    expect(v).toBeInstanceOf(Map)
    expect([...v.keys()]).toEqual(["k"])
    expect(v.get("k")).toEqual({ id: "m1", _tag: "NotFound" })
    isRecord(v.get("k"))
  })

  it("a tagged error as a Set member is its record (T-P5-03c review F6)", async () => {
    const [o] = await runner.runEffect([run("taggedInSet", ["s1"])])
    const v = successOf(o) as Set<unknown>
    expect(v).toBeInstanceOf(Set)
    const members = [...v]
    expect(members).toEqual([{ id: "s1", _tag: "NotFound" }])
    isRecord(members[0])
  })
})

describe("Effect DRT: the erased facts of arguments and port calls (T-P5-03c review F3)", () => {
  const runner = open(edges)
  const sink: PortStub = { key: "Sink", ops: { put: [{ k: "succeed", value: 0 }] } }

  it("a class instance the effect leaves in an argument is erased at $arg<i>", async () => {
    const [o] = await runner.runEffect([run("leavesPlain", [4, {}])])
    expect(o).toMatchObject({ k: "exit", exit: { k: "success", value: 4 } })
    expect(exitOf(o).erased).toEqual([{ path: "$arg1.p", what: "instance", detail: "Plain" }])
  })

  it("a class instance passed to a stub operation is erased at $port<i>.arg<j> (i the recorded call)", async () => {
    const [o] = await runner.runEffect([run("putsPlain", [3], stubs(sink))])
    expect(exitOf(o).portCalls.map((c) => c.op)).toEqual(["put", "put"])
    expect(exitOf(o).erased).toEqual([{ path: "$port1.arg0", what: "instance", detail: "Plain" }])
  })

  it("a throw before an Effect exists still reports the class instance it left in its argument at $arg<i>", async () => {
    const [o] = await runner.runEffect([run("throwsAfterPlain", [{}])])
    expect(o).toMatchObject({ k: "threw", thrown: { k: "error", error: { ctor: "RangeError", message: "after plain" } } })
    expect(o?.k === "threw" ? o.erased : null).toEqual([{ path: "$arg0.p", what: "instance", detail: "Plain" }])
  })
})

describe("Effect DRT: the runner verdicts outside the three channels (T-P5-03c review F4)", () => {
  it("a Layer builder that throws is runner: not-effect naming the builder", async () => {
    const runner = open(edges)
    const [o] = await runner.runEffect([constant("constant", { layers: [{ exportName: "throwingLayer", args: [1] }], stubs: [] })])
    expect(o).toMatchObject({ k: "runner", cause: "not-effect" })
    expect(messageOf(o)).toContain("throwingLayer")
    expect(messageOf(o)).toContain("no layer 1")
  })

  it("a module whose effect package cannot be loaded is runner: effect-runtime", async () => {
    // Outside the repository, so no `effect` of the repository is in reach; a shadowing package that throws on load
    // keeps the case deterministic wherever the temporary directory is (TMPDIR may point inside the repository).
    const outside = mkdtempSync(path.join(os.tmpdir(), "drt-effect-noeffect-"))
    try {
      mkdirSync(path.join(outside, "node_modules", "effect"), { recursive: true })
      writeFileSync(path.join(outside, "node_modules", "effect", "package.json"), JSON.stringify({ name: "effect", version: "0.0.0", type: "module", exports: "./index.js" }))
      writeFileSync(path.join(outside, "node_modules", "effect", "index.js"), `throw new Error("this effect cannot load")\n`)
      const file = path.join(outside, "no-effect.ts")
      writeFileSync(file, "export const one = 1\nexport const inc = (n: number) => n + 1\n")
      const runner = open(file)
      const [a, b] = await runner.runEffect([constant("one"), run("inc", [1])])
      expect(a).toMatchObject({ k: "runner", cause: "effect-runtime" })
      expect(messageOf(a)).toContain("effect runtime")
      expect(b).toMatchObject({ k: "runner", cause: "effect-runtime" })
      runner.close()
    } finally {
      rmSync(outside, { recursive: true, force: true })
    }
  })

  it("a call-stack overflow in the call itself, before any Effect exists, is `stack`", async () => {
    const runner = open(edges)
    const [o, next] = await runner.runEffect([run("overflowsBefore", [0]), constant("constant")])
    expect(o).toEqual({ k: "stack" })
    expect(next).toMatchObject({ k: "exit", exit: { k: "success", value: 42 } })
  })
})

describe("Effect DRT: the runner's discipline holds for Effect runs", () => {
  it("an effect that never ends is a timeout, and the replaced worker serves the next run", async () => {
    const runner = open(edges, "per-module", 1500)
    const [spin, next] = await runner.runEffect([constant("spins"), constant("constant")])
    expect(spin).toEqual({ k: "timeout", ms: 1500 })
    expect(next).toMatchObject({ k: "exit", exit: { k: "success", value: 42 } })
    expect(runner.restarts).toBeGreaterThanOrEqual(1)
  })

  it("per-call isolation runs every Effect in a fresh worker, interleaved in order with ordinary calls", async () => {
    const runner = open(edges, "per-call")
    const [a, b, c] = await Promise.all([
      runner.runEffect([constant("constant")]),
      runner.run([{ exportName: "notAnEffect", kind: "function", async: false, args: [1] }]),
      runner.runEffect([run("failTagged", ["z"])]),
    ])
    expect(a[0]).toMatchObject({ k: "exit", exit: { k: "success", value: 42 } })
    expect(b[0]).toMatchObject({ k: "returned", value: 2 })
    expect(c[0]).toMatchObject({ k: "exit", exit: { k: "failure", error: { _tag: "NotFound", id: "z" } } })
  })

  it("a module that cannot load is a load verdict for every run, and a closed runner answers died", async () => {
    const runner = open(path.join(dir, "missing.ts"))
    const [o] = await runner.runEffect([constant("constant")])
    expect(o).toMatchObject({ k: "runner", cause: "load" })
    runner.close()
    const [closed] = await runner.runEffect([constant("constant")])
    expect(closed).toMatchObject({ k: "runner", cause: "died" })
  })
})
