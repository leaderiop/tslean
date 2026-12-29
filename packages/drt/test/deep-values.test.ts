import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { STACK_LIMIT, jsonText, toJson, typeTable, valueCodec, type TslValue, type TsirType, type TsirTypeDecl, type TypeId } from "@ts-lean/tsir"
import { LEAN_LEVELS, classify, compareValues, parseLeanLine, type NodeCapture } from "../src/compare.ts"
import { classifyEffect, type EffectCase } from "../src/effect-gate.ts"
import { captureNode, generateCases, runDrt, type DrtFunction } from "../src/run.ts"
import { openTsRunner, type TsOutcome } from "../src/tsrunner.ts"
import { runCommand } from "../../../tests/support/run-command.mjs"

// T-P6-598: `build(700)` ended the run with a stack overflow, `build(1500)` was "a violation of the protocol", and `build(3000)` waited a minute for each
// call, because Node cannot read in one thread what it copied in the other, and says so by an event nobody listened for.

const execPath = (process as unknown as { execPath: string }).execPath
const TREE: TsirType = { k: "ref", decl: "t:m#Tree" as TypeId }
const types = typeTable([{ k: "record", id: "t:m#Tree" as TypeId, name: "Tree", exact: true, fields: [{ name: "v", type: { k: "num" }, optional: false }, { name: "below", type: { k: "array", elem: TREE, readonly: true }, optional: false }] } as unknown as TsirTypeDecl])
const codec = valueCodec(types)
const tree = (n: number, last = 0): unknown => {
  let out: unknown = { v: last, below: [] }
  for (let i = 0; i < n; i += 1) out = { v: i, below: [out] }
  return out
}
const encoded = (x: unknown): TslValue => codec.encode(x, TREE)

const PROGRAM = `
export function build(n, last = 0) { let out = { v: last, below: [] }; for (let i = 0; i < n; i++) out = { v: i, below: [out] }; return out }
export const f700 = () => build(700)
export const f3000 = () => build(3000)
export const f10000 = () => build(10000)
export const wrong700 = () => build(700, 1)
export const depth = (x) => { let n = 0; for (; x.below.length > 0; x = x.below[0]) n++; return n }
export const kept = (n) => { setTimeout(() => {}, 5); return build(n) }
export const faulty = (n) => { setTimeout(() => { throw new Error("late") }, 5); return build(n) }
export const thrown = (n) => { throw build(n) }
let calls = 0
export const count = () => ++calls
const hostile = (thrown) => new Proxy({}, { ownKeys() { throw thrown() } })
export const saysStack = () => hostile(() => new Error("Maximum call stack size exceeded"))
export const throwsHostile = () => hostile(() => new Proxy({}, { getPrototypeOf() { throw new Error("no") }, get() { throw new Error("no") } }))
export const endless = () => { const again = () => again() + 1; return hostile(again) }
`
/** It answers as Lean does (\`TslValue.toJson\`): \`null\` for what lies more than ${LEAN_LEVELS} levels deep. */
const ORACLE = `
import { createInterface } from "node:readline"
const answer = (n) => {
  const cut = n >= ${LEAN_LEVELS / 2}
  let open = "", close = ""
  for (let i = n - 1; i >= Math.max(0, n - ${LEAN_LEVELS / 2}); i--) { open += '{"rec":[["v",{"int":"' + i + '"}],["below",{"arr":['; close += "]}]]}" }
  return '{"ok":' + open + (cut ? "null" : '{"rec":[["v",{"int":"0"}],["below",{"arr":[]}]]}') + close + "}"
}
for await (const line of createInterface({ input: process.stdin })) {
  const n = /#(?:f|wrong)(\\d+)$/.exec(JSON.parse(line).fn)?.[1]
  console.log(n === undefined ? JSON.stringify({ error: "unknown function " + JSON.parse(line).fn }) : answer(Number(n)))
}
`

let dir: string
let path: string
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "tsl-deep-"))
  path = join(dir, "m.mjs")
  writeFileSync(path, PROGRAM)
  writeFileSync(join(dir, "oracle.mjs"), ORACLE)
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const fnOf = (name: string, more: Partial<DrtFunction> = {}): DrtFunction => ({
  key: `v:m.mjs#${name}`, module: "m.mjs", name, kind: "function", exported: true, params: [], result: TREE, throws: null, refused: null, modulePath: path, mutatesParams: [], mutatesCaptures: false, async: false, ...more,
})
const drt = (name: string, mutatesCaptures: boolean) =>
  runDrt({ functions: [fnOf(name, { mutatesCaptures })], codec, oracle: { command: execPath, args: [join(dir, "oracle.mjs")], cwd: dir }, modules: [], seed: 1, casesPerFunction: 2, timeoutMs: 20_000, profile: "test" })

// Well below the patience of a minute, for which each call waited.
describe.each([["one worker for the module", false], ["one worker for each call", true]])("a run over deep results, %s", { timeout: 50_000 }, (_, fresh) => {
  it("700 levels agree, and a difference at the bottom is found with its place", async () => {
    expect((await drt("f700", fresh)).totals).toMatchObject({ cases: 1, agree: 1, harness: 0, divergences: 0 })
    const report = await drt("wrong700", fresh)
    expect(report.divergences.map((d) => d.kind)).toEqual(["ok/ok"])
    expect(report.divergences[0]!.detail).toContain(".below[0].below[0]")
  })
  it("3,000 levels agree, or are outside where Node does not pass them on", async () => {
    const { totals } = await drt("f3000", fresh)
    expect(totals).toMatchObject({ cases: 1, harness: 0, divergences: 0 })
    expect(totals.agree + (totals.outside["node-stack"] ?? 0)).toBe(1)
  })
  it("10,000 records are more than Node passes and than Lean writes: outside as Node's limit, and no fault of the protocol", async () => {
    expect((await drt("f10000", fresh)).totals).toMatchObject({ cases: 1, outside: { "node-stack": 1 }, harness: 0, divergences: 0 })
  })
})

describe.each([["per-module", 0], ["per-call", 0], ["per-call", 50]] as const)("the runner, %s, settles for %i ms", { timeout: 50_000 }, (isolation, settleMs) => {
  it.each([4000, 100_000])("a value of %i levels that does not arrive ends its own call as a stack overflow, and the next call is answered", async (levels) => {
    const runner = openTsRunner(path, { timeoutMs: 20_000, isolation, settleMs })
    const call = (exportName: string, ...args: unknown[]): Promise<TsOutcome[]> => runner.run([{ exportName, kind: "function", async: false, args }])
    try {
      for (const name of ["build", "kept", "thrown"]) {
        expect(await call(name, levels), name).toEqual([{ k: "stack" }])
        expect(await call("depth", tree(3)), name).toMatchObject([{ k: "returned", value: 3 }])
      }
      expect(await call("depth", tree(levels)), "an argument").toEqual([{ k: "stack" }])
      expect(await call("count")).toMatchObject([{ k: "returned", value: 1 }])
      expect(await call("count")).toMatchObject([{ k: "returned", value: isolation === "per-call" ? 1 : 2 }])
      expect(runner.restarts).toBe(0)
      expect(runner.faults()).toEqual([])
    } finally {
      await runner.close()
    }
  })
})

it("a fault that a timer raises after a lost answer is recorded, as after one that arrives", async () => {
  const faultsOf = async (levels: number): Promise<readonly [string, readonly string[]]> => {
    const runner = openTsRunner(path, { timeoutMs: 20_000, isolation: "per-call", settleMs: 200 })
    try {
      const [outcome] = await runner.run([{ exportName: "faulty", kind: "function", async: false, args: [levels] }])
      return [outcome!.k, runner.faults().map((f) => f.message)]
    } finally {
      await runner.close()
    }
  }
  const [arrived, lost] = [await faultsOf(1), await faultsOf(4000)]
  expect(arrived).toEqual(["returned", expect.arrayContaining(["late"])])
  expect(lost).toEqual(["stack", arrived[1]])
})

it("arguments that a caller with more stack can send, and the worker cannot read, end the call", () => {
  const script = `
    import { openTsRunner } from ${JSON.stringify(new URL("../src/tsrunner.ts", import.meta.url).href)}
    let x = {}
    for (let i = 0; i < 12_000; i++) x = { a: x }
    const runner = openTsRunner(${JSON.stringify(path)}, { timeoutMs: 20_000, isolation: "per-module" })
    const call = (exportName, ...args) => runner.run([{ exportName, kind: "function", async: false, args }])
    const lost = await call("count", x)
    console.log(JSON.stringify([lost, (await call("count")).map((r) => r.value), runner.restarts]))
    await runner.close()`
  const file = join(dir, "caller.mjs")
  writeFileSync(file, script)
  expect(runCommand(execPath, ["--stack-size=3900", "--experimental-strip-types", "--no-warnings", file], { limitMs: 40_000 })).toMatchObject({ code: 0, stdout: '[[{"k":"stack"}],[1],0]\n' })
}, 50_000)

describe("the comparison", () => {
  it("20,000 levels: equal, or different at the bottom", () => {
    expect(compareValues(encoded(tree(20_000)), encoded(tree(20_000)), TREE, types)).toBeNull()
    expect(compareValues(encoded(tree(20_000)), encoded(tree(20_000, 1)), TREE, types)).toMatch(/^\$(\.below\[0\]){20000}\.v: number /)
    expect(compareValues(encoded(tree(20_000)), encoded(tree(20_000, 1)), null, types)).toMatch(/\.v: number /)
    // The message shows the beginning of a value, however deep it is.
    expect(compareValues({ k: "undef" }, encoded(tree(20_000)), TREE, types)).toMatch(/^\$: undef vs rec .{100}/)
  })

  it.each<[string, (inner: TslValue) => TslValue]>([
    ["lists", (x) => ({ k: "arr", items: [x] })],
    ["sets", (x) => ({ k: "set", values: [x] })],
    ["keys of maps", (x) => ({ k: "map", entries: [[x, { k: "undef" }]] })],
    ["values of maps", (x) => ({ k: "map", entries: [[{ k: "undef" }, x]] })],
    ["variants", (x) => ({ k: "variant", tag: "a", value: x })],
    ["records", (x) => ({ k: "rec", fields: [["a", x]] })],
  ])("20,000 levels of %s, without a type", (_, around) => {
    const deep = (value: boolean): TslValue => {
      let out: TslValue = { k: "bool", value }
      for (let i = 0; i < 20_000; i += 1) out = around(out)
      return out
    }
    expect(compareValues(deep(true), deep(true), null, types)).toBeNull()
    expect(compareValues(deep(true), deep(false), null, types)).toMatch(/: true vs false$/)
  })

  it("20,000 optional records", () => {
    const next: TsirType = { k: "option", some: { k: "ref", decl: "t:m#Opt" as TypeId }, none: "undef" }
    const optional = typeTable([{ k: "record", id: "t:m#Opt" as TypeId, name: "Opt", exact: true, fields: [{ name: "next", type: next, optional: false }] } as unknown as TsirTypeDecl])
    const deep = (): TslValue => {
      let out: TslValue = { k: "undef" }
      for (let i = 0; i < 20_000; i += 1) out = { k: "rec", fields: [["next", out]] }
      return out
    }
    expect(compareValues(deep(), deep(), next, optional)).toBeNull()
    expect(compareValues(deep(), { k: "rec", fields: [["next", deep()]] }, next, optional)).toMatch(/\.next: undef vs rec /)
  })

  it("only the null that Lean writes at its last level is its limit", () => {
    const at = (levels: number, last: string): string => `${'{"arr":['.repeat(levels)}${last}${"]}".repeat(levels)}`
    expect(parseLeanLine(`{"ok":${at(LEAN_LEVELS, "null")}}`)).toMatchObject({ k: "ok", cut: true })
    expect(parseLeanLine(`{"failure":${at(LEAN_LEVELS, "null")}}`)).toMatchObject({ k: "failure", cut: true })
    expect(parseLeanLine(`{"okPost":[true,[${at(LEAN_LEVELS, "null")}]]}`)).toMatchObject({ k: "ok", value: { k: "bool", value: true }, cut: true })
    for (const levels of [0, 1, LEAN_LEVELS - 1, LEAN_LEVELS + 1]) expect(parseLeanLine(`{"ok":${at(levels, "null")}}`), String(levels)).toMatchObject({ k: "garbled" })
    for (const last of ["1", "[]", '{"int":"01"}']) expect(parseLeanLine(`{"ok":${at(LEAN_LEVELS, last)}}`), last).toMatchObject({ k: "garbled" })
    expect(parseLeanLine(`{"ok":${at(LEAN_LEVELS, "true")}}`)).not.toHaveProperty("cut")
  })
})

describe("what Lean wrote of a value that is too deep for it is compared (T-P6-598)", () => {
  /** Records that Lean writes whole: each takes two levels, its own and that of its list. */
  const WHOLE = LEAN_LEVELS / 2
  /** The text of `build(n)` as Lean writes it, where the record \`at\` has another number. */
  const wire = (n: number, at = -1): string => {
    const v = (i: number): string => `{"rec":[["v",{"int":"${i === at ? 77_777 : n - 1 - i}"}],["below",{"arr":[`
    return `${Array.from({ length: WHOLE }, (_, i) => v(i)).join("")}null${"]}]]}".repeat(WHOLE)}`
  }
  const deep = tree(WHOLE + 500)
  const [node, small] = [encoded(deep), encoded(tree(1))]
  const text = (at?: number): string => wire(WHOLE + 500, at)
  const ran = (value: TslValue, post: readonly TslValue[] = []): NodeCapture => ({ k: "ok", value, post, violations: [] })
  const sig = { result: TREE, throws: TREE, mutated: [] }
  const verdict = (side: NodeCapture, line: string, more: Partial<Parameters<typeof classify>[2]> = {}) => classify(side, parseLeanLine(line), { ...sig, ...more }, types)
  const OUTSIDE = { bucket: "outside", reason: "lean-depth" }

  it("nothing differs before the cut: outside; a difference at the top or in the last record before it: a divergence, with its place", () => {
    expect(verdict(ran(node), `{"ok":${text()}}`)).toEqual(OUTSIDE)
    expect(verdict(ran(node), `{"ok":${text(0)}}`)).toEqual({ bucket: "divergence", kind: "ok/ok", detail: expect.stringMatching(/^\$\.v: number /) })
    expect(verdict(ran(node), `{"ok":${text(WHOLE - 1)}}`)).toEqual({ bucket: "divergence", kind: "ok/ok", detail: `$${".below[0]".repeat(WHOLE - 1)}.v: number {"k":"int","digits":"500"} vs {"k":"int","digits":"77777"}` })
    // Node's value ends where Lean's goes on.
    expect(verdict(ran(encoded(tree(WHOLE - 1))), `{"ok":${text()}}`)).toMatchObject({ bucket: "divergence", kind: "ok/ok" })
    expect(verdict(ran(small), `{"ok":${text()}}`)).toMatchObject({ bucket: "divergence", kind: "ok/ok" })
  })

  it("the other channel is a divergence, whatever lies below the cut", () => {
    expect(verdict({ k: "throw", value: node, post: [], violations: [] }, `{"ok":${text()}}`)).toMatchObject({ bucket: "divergence", kind: "throw/ok" })
    expect(verdict(ran(node), `{"throw":${text()}}`)).toMatchObject({ bucket: "divergence", kind: "ok/throw" })
    expect(verdict({ k: "throw", value: node, post: [], violations: [] }, `{"throw":${text()}}`)).toEqual(OUTSIDE)
  })

  it("what Node had no answer for stays what it is", () => {
    expect(verdict({ k: "stack" }, `{"ok":${text()}}`)).toEqual({ bucket: "outside", reason: "node-stack" })
    expect(verdict({ k: "clock" }, `{"ok":${text()}}`)).toEqual({ bucket: "outside", reason: "clock-read" })
    expect(verdict({ k: "timeout", ms: 5 }, `{"ok":${text()}}`)).toMatchObject({ bucket: "divergence", kind: "timeout/ok" })
    expect(verdict({ ...(ran(node) as Extract<NodeCapture, { k: "ok" }>), violations: ["an instance"] }, `{"ok":${text()}}`)).toMatchObject({ bucket: "divergence", kind: "shape" })
  })

  it("a cut in the value or in the post-state: the other one is still compared", () => {
    const mutated = { mutated: [{ index: 0, type: TREE }] }
    const one = JSON.stringify(toJson(small))
    const other = JSON.stringify(toJson(encoded(tree(1, 5))))
    expect(verdict(ran(small, [node]), `{"okPost":[${one},[${text()}]]}`, mutated)).toEqual(OUTSIDE)
    expect(verdict(ran(small, [node]), `{"okPost":[${other},[${text()}]]}`, mutated)).toMatchObject({ bucket: "divergence", kind: "ok/ok" })
    expect(verdict(ran(small, [node]), `{"okPost":[${one},[${text(0)}]]}`, mutated)).toMatchObject({ bucket: "divergence", kind: "post/ok", detail: expect.stringMatching(/^post-state \$arg0\.v: /) })
    expect(verdict(ran(node, [small]), `{"okPost":[${text()},[${one}]]}`, mutated)).toEqual(OUTSIDE)
    expect(verdict(ran(node, [small]), `{"okPost":[${text()},[${other}]]}`, mutated)).toMatchObject({ bucket: "divergence", kind: "post/ok" })
  })

  it("an optional field that Node does not have, where Lean's value is cut, is not known; a field that must be there is a difference", () => {
    const L = "t:m#L" as TypeId
    const table = (optional: boolean) => typeTable([{ k: "record", id: L, name: "L", exact: true, fields: [{ name: "n", type: { k: "option", some: { k: "ref", decl: L }, none: "undef" }, optional }] } as unknown as TsirTypeDecl])
    const cut: TslValue = { k: "rec", fields: [["n", { k: "unwritten" }]] }
    const compared = (optional: boolean) => compareValues({ k: "rec", fields: [] }, cut, { k: "ref", decl: L }, table(optional))
    expect(compared(true)).toBeNull()
    expect(compared(false)).toMatch(/field present on the Lean side only/)
  })

  it("an Effect's run: each channel is compared up to the cut, and another channel is a divergence", () => {
    const fn = fnOf("run", { throws: null, effect: { success: TREE, failure: TREE, ports: [] } as unknown as NonNullable<DrtFunction["effect"]> }) as DrtFunction & { effect: NonNullable<DrtFunction["effect"]> }
    const c = { index: 0, args: [], request: "", illTyped: false, illTypedReason: null, outside: null, replies: [], data: [] } as unknown as EffectCase
    const verdictOf = (channel: "success" | "failure" | "defect", line: string) =>
      classifyEffect(fn, c, null, { k: "ran", channel, node: { k: channel === "success" ? "ok" : "throw", value: node, post: [], violations: [] }, calls: [] }, parseLeanLine(line), codec)
    for (const channel of ["success", "failure", "defect"] as const) {
      expect(verdictOf(channel, `{"${channel}":${text()}}`), channel).toEqual(OUTSIDE)
      expect(verdictOf(channel, `{"${channel}":${text(0)}}`), channel).toMatchObject({ bucket: "divergence", kind: `${channel}/${channel}` })
    }
    expect(verdictOf("success", `{"failure":${text()}}`)).toMatchObject({ bucket: "divergence", kind: "success/failure" })
    expect(verdictOf("failure", `{"success":${text()}}`)).toMatchObject({ bucket: "divergence", kind: "failure/success" })
  })
})

it("a value that cannot be looked at: a text of the program is not taken for the engine's stack, and the worker lives on", async () => {
  const runner = openTsRunner(path, { timeoutMs: 20_000, isolation: "per-module" })
  try {
    const call = (exportName: string) => ({ exportName, kind: "function" as const, async: false, args: [] })
    const [says, hostile, endless, after] = await runner.run(["saysStack", "throwsHostile", "endless", "count"].map(call))
    expect(says).toMatchObject({ k: "runner", cause: "uncloneable", message: expect.stringMatching(/Maximum call stack size exceeded$/) })
    expect(captureNode(fnOf("saysStack"), { args: [] } as never, says!, codec)).toMatchObject({ k: "unencodable" })
    expect(hostile).toMatchObject({ k: "runner", cause: "uncloneable" })
    expect(endless).toEqual({ k: "stack" })
    expect(after).toMatchObject({ k: "returned", value: 1 })
  } finally {
    await runner.close()
  }
})

describe("what Node's side says of a deep value", () => {
  const fn = fnOf("f", { params: [TREE] })
  const c = { ...generateCases({ ...fn, params: [] }, 1, 1, codec, undefined)[0]!, args: [encoded(tree(20_000))] }
  const returned = (value: unknown, after: unknown): TsOutcome => ({ k: "returned", value, argsAfter: [after], erased: [] })

  it("an argument that the call left alone is unchanged, and one that it changed at the bottom is named", () => {
    expect(captureNode(fn, c, returned(tree(20_000), tree(20_000)), codec)).toMatchObject({ k: "ok", violations: [] })
    expect(captureNode(fn, c, returned(tree(1), tree(20_000, 1)), codec)).toMatchObject({ k: "ok", violations: [expect.stringContaining("argument mutated by the call (its encoding changed)")] })
  })

  it("a stack that is too short to look at a value is no divergence, and a value of another type is one", () => {
    const why = (reason: string): NodeCapture => captureNode(fn, c, returned(tree(1), tree(20_000)), codec, () => ({ ok: false, path: "$", reason }))
    const verdict = (node: NodeCapture) => classify(node, { k: "ok", value: encoded(tree(1)) }, { result: TREE, throws: null, mutated: [] }, types)
    expect(verdict(why(STACK_LIMIT))).toEqual({ bucket: "outside", reason: "node-stack" })
    expect(verdict(why("expected a number, got a string"))).toMatchObject({ bucket: "divergence", kind: "unencodable/ok" })
  })

  it("the text of a value of 20,000 levels is the request's", () => {
    expect(jsonText(toJson(encoded(tree(20_000)))).length).toBeGreaterThan(20_000 * 40)
  })
})
