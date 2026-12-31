import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirFunction } from "@ts-lean/tsir"
import { walkStmts } from "@ts-lean/tsir"
import { extractProgram, type ExtractResult } from "../src/extract.ts"

/** T-P5-05 (ADR-EL-016, EL-COMP-011 §11): the Promise/async adapter. An `async` function is extracted with sequential
 * semantics — `await` is bind, so the awaited call lowers to the call itself and the function's result is the awaited
 * type — and marks `effects.async` (the DRT runner awaits it and captures its rejection). A Promise value exists only as
 * the operand of `await`, or as an element of an awaited `Promise.all` whose elements are independent: everything else
 * is `TSL-E406`; a scheduling operation the model does not run (`Promise.race`, `then`, `new Promise`, timers) is
 * `TSL-E407`; a module-level mutable binding read or written by a function that awaits is `TSL-E308`. Every async
 * function states the assumption that no concurrent interleaving is modelled. Tested at `extractProgram`. */

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const TSCONFIG = "packages/front/test/fixtures/adapter-async/tsconfig.json"

let cached: Promise<ExtractResult> | undefined
const extracted = (): Promise<ExtractResult> => (cached ??= extractProgram(TSCONFIG, { repoRoot: repositoryRoot() }))

function outcomeOf(result: ExtractResult, name: string): { readonly status: string; readonly codes: readonly string[] } {
  const found = result.outcomes.find((o) => o.decl.endsWith(`#${name}`))
  if (found === undefined) throw new Error(`no outcome for ${name}`)
  return { status: found.status, codes: found.codes.map(String) }
}

function fn(result: ExtractResult, name: string): TsirFunction {
  const found = result.program.modules.flatMap((m) => m.functions).find((f) => f.name === name)
  if (found === undefined) throw new Error(`no function ${name}`)
  return found
}

function exprsOf(f: TsirFunction): TsirExpr[] {
  const out: TsirExpr[] = []
  walkStmts(f.body, { expr: (e) => void out.push(e) })
  return out
}

function diagnosticsAt(result: ExtractResult, code: string): readonly { readonly line: number; readonly message: string }[] {
  return result.program.diagnostics.filter((d) => d.code === code).map((d) => ({ line: d.span.line, message: d.message }))
}

const ADMITTED = ["addOne", "double", "chain", "arrowChain", "unannotated", "both", "rejecting", "awaitsRejection", "localState", "fee", "bigFee", "noFees", "catches", "bothArgs", "boomA", "boomB", "tick", "pair", "saidPromise", "awaitsSaid"]

describe("async functions are extracted with sequential semantics (await = bind)", () => {
  it.each(ADMITTED)("%s is extracted, marked async, with no diagnostic", async (name) => {
    const result = await extracted()
    expect(outcomeOf(result, name)).toEqual({ status: "extracted", codes: [] })
    expect(fn(result, name).effects.async).toBe(true)
  })

  it("the result type is the awaited type, never a Promise", async () => {
    const result = await extracted()
    const others: Readonly<Record<string, unknown>> = { bigFee: { k: "bigint" }, noFees: { k: "map", key: { k: "str" }, value: { k: "num" } } }
    for (const name of ADMITTED) expect(fn(result, name).result, name).toEqual(others[name] ?? { k: "num" })
  })

  it("an awaited call lowers to the call itself, typed by the awaited type", async () => {
    const result = await extracted()
    const calls = exprsOf(fn(result, "chain")).filter((e) => e.k === "call")
    expect(calls.map((c) => (c.k === "call" ? String(c.callee).replace(/^.*#/, "") : ""))).toEqual(["addOne", "double"])
    for (const call of calls) expect(call.type).toEqual({ k: "num" })
  })

  it("an awaited Promise.all of independent calls lowers to the tuple of the calls, in order", async () => {
    const result = await extracted()
    const tuples = exprsOf(fn(result, "both")).filter((e) => e.k === "array")
    expect(tuples).toHaveLength(1)
    const tuple = tuples[0]!
    expect(tuple.type).toEqual({ k: "tuple", elems: [{ k: "num" }, { k: "num" }], readonly: false })
    if (tuple.k !== "array") throw new Error("unreachable")
    expect(tuple.items.map((i) => (i.value.k === "call" ? String(i.value.callee).replace(/^.*#/, "") : i.value.k))).toEqual(["addOne", "double"])
  })

  it("only the arguments of a later Promise.all element are restricted: the first element's may call", async () => {
    const result = await extracted()
    const tuple = exprsOf(fn(result, "bothArgs")).find((e) => e.k === "array")
    if (tuple === undefined || tuple.k !== "array") throw new Error("no tuple in bothArgs")
    expect(tuple.items.map((i) => (i.value.k === "call" ? String(i.value.callee).replace(/^.*#/, "") : i.value.k))).toEqual(["addOne", "double", "addOne"])
  })

  it("a rejecting async function throws on the model's channel", async () => {
    const result = await extracted()
    expect(fn(result, "rejecting").effects.throws).toBe(true)
    expect(fn(result, "awaitsRejection").effects.throws).toBe(true)
  })

  it("a returned value is typed by the awaited type its context demands (a literal conditional is a number)", async () => {
    const result = await extracted()
    const returned = fn(result, "fee").body.flatMap((s) => (s.k === "return" && s.value !== null ? [s.value] : []))
    expect(returned.map((e) => e.type)).toEqual([{ k: "num" }])
  })

  it("a synchronous function stays unmarked", async () => {
    const result = await extracted()
    const sync = result.program.modules.flatMap((m) => m.functions).filter((f) => !ADMITTED.includes(f.name))
    for (const f of sync) expect(f.effects.async).toBe(false)
  })

  it("each async function states, located at it, that no concurrent interleaving is modelled", async () => {
    const result = await extracted()
    const assumptions = result.program.modules.flatMap((m) => m.assumptions).filter((a) => a.id.startsWith("a:realm.4."))
    expect(assumptions.map((a) => a.id).sort()).toEqual(ADMITTED.map((n) => `a:realm.4.${n}`).sort())
    for (const a of assumptions) {
      expect(a.k).toBe("realm")
      expect(a.note).toContain("no concurrent interleaving is modelled")
      expect(a.span.line).toBe(fn(result, a.id.slice("a:realm.4.".length)).span.line)
    }
  })
})

describe("a Promise outside await is refused (TSL-E406)", () => {
  it.each([
    ["floating", "is not awaited"],
    ["stored", "is not awaited"],
    ["returnsPromise", "is not awaited"],
    ["syncReturnsPromise", "is not awaited"],
    ["awaitPlain", "only a call of an async function"],
    ["awaitSync", "this call does not return the promise of one"],
    ["allOfAwaiting", "chain awaits"],
    ["allNotAwaited", "Promise.all is not awaited"],
    ["allOfPlain", "element of Promise.all is not a call"],
    ["allOfAlias", "not a call of a declared async function of the program (chainAlias)"],
    // F1 (review): a later element's argument that throws or awaits escapes before an earlier element's rejection.
    ["allSyncThrow", "argument of a later element of Promise.all must be a local, a parameter or a literal: every element is called before Promise.all runs, so a throw or an await in tick's arguments"],
    ["allArgAwaitThrow", "argument of a later element of Promise.all must be a local, a parameter or a literal: every element is called before Promise.all runs, so a throw or an await in tick's arguments"],
    // F3 (review): the second argument of a later element, and a negated call, are checked too.
    ["allSecondArgThrow", "argument of a later element of Promise.all must be a local, a parameter or a literal: every element is called before Promise.all runs, so a throw or an await in pair's arguments"],
    ["allNegatedThrow", "argument of a later element of Promise.all must be a local, a parameter or a literal: every element is called before Promise.all runs, so a throw or an await in tick's arguments"],
    ["allOfArray", "Promise.all takes one array literal of calls of async functions"],
    ["Svc.get", "Svc.get is an async method: its receiver is shared state"],
    ["generated", "generated is an async generator"],
    ["pending", "is not awaited"],
    ["asyncLambda", "async lambda"],
    ["forAwait", "for await"],
    // T-P6-262: the promise is no `undefined`, and no caller awaits it.
    ["hiddenVoid", "whose declared type does not say that it gives a promise"],
    ["hiddenUnknown", "whose declared type does not say that it gives a promise"],
    ["hiddenOptional", "whose declared type does not say that it gives a promise"],
    ["hiddenOverload", "whose declared type does not say that it gives a promise"],
    ["hiddenParenthesised", "async"],
  ])("%s is refused with a located TSL-E406 (%s)", async (name, detail) => {
    const result = await extracted()
    expect(outcomeOf(result, name)).toEqual({ status: "refused", codes: ["TSL-E406"] })
    const fnLine = result.program.diagnostics.find((d) => d.code === "TSL-E406" && d.message.includes(detail))
    expect(fnLine, `${name}: a TSL-E406 that says "${detail}"`).toBeDefined()
    expect(fnLine!.span.line).toBeGreaterThan(1)
  })
})

describe("scheduling the model does not run is refused (TSL-E407)", () => {
  it.each([
    ["raced", "Promise.race"],
    ["thenChain", "then"],
    ["constructed", "new Promise"],
    ["resolved", "Promise.resolve"],
    ["timer", "setTimeout"],
    ["microtask", "queueMicrotask"],
    ["listens", "addEventListener"],
    ["unlistens", "removeEventListener"],
    ["dispatches", "dispatchEvent"],
  ])("%s is refused with a located TSL-E407 naming %s", async (name, operation) => {
    const result = await extracted()
    expect(outcomeOf(result, name)).toEqual({ status: "refused", codes: ["TSL-E407"] })
    expect(diagnosticsAt(result, "TSL-E407").some((d) => d.message.includes(`\`${operation}`))).toBe(true)
  })
})

describe("shared mutable state across an await is refused (TSL-E308)", () => {
  it("a module-level `let` read after an await refuses the function, located at the read", async () => {
    const result = await extracted()
    expect(outcomeOf(result, "readsAcrossAwait")).toEqual({ status: "refused", codes: ["TSL-E308"] })
    const located = diagnosticsAt(result, "TSL-E308")
    const source = readFileSync(join(repositoryRoot(), "packages/front/test/fixtures/adapter-async/input.ts"), "utf8").split("\n")
    const readLine = source.findIndex((text) => text.includes("return x + counter")) + 1
    const read = located.filter((d) => d.line === readLine)
    expect(read).toHaveLength(1)
    expect(read[0]!.message).toContain("`counter`")
  })

  it("a module-level `let` written after an await refuses the function, located at the write", async () => {
    const result = await extracted()
    expect(outcomeOf(result, "writesAcrossAwait")).toEqual({ status: "refused", codes: ["TSL-E308"] })
    const source = readFileSync(join(repositoryRoot(), "packages/front/test/fixtures/adapter-async/input.ts"), "utf8").split("\n")
    const writeLine = source.findIndex((text) => text.includes("counter = x")) + 1
    expect(diagnosticsAt(result, "TSL-E308").filter((d) => d.line === writeLine)).toHaveLength(1)
  })

  it("no refused body is left in the program", async () => {
    const result = await extracted()
    const names = new Set(result.program.modules.flatMap((m) => m.functions.map((f) => f.name)))
    for (const refused of ["floating", "stored", "returnsPromise", "syncReturnsPromise", "awaitPlain", "allOfAwaiting", "allNotAwaited", "asyncLambda", "forAwait", "raced", "thenChain", "constructed", "resolved", "timer", "microtask", "readsAcrossAwait", "writesAcrossAwait", "allOfPlain", "allOfAlias", "awaitSync", "allSyncThrow", "allArgAwaitThrow", "allSecondArgThrow", "allNegatedThrow", "allOfArray", "get", "generated", "listens", "unlistens", "dispatches"]) {
      expect(names.has(refused), refused).toBe(false)
    }
  })
})
