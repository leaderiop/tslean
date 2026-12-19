import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { beforeEach, describe, expect, it } from "vitest"
import type { TsirFunction } from "@ts-lean/tsir"
import { programFreshResults } from "../src/ownership/local.ts"
import { admittedLocalBuilders, PROVISIONAL_FRESH_RESULTS, provisionalBuilderRefusals } from "../src/lower/receiver-mutation.ts"
import { NO_FRESH_RESULTS } from "../src/value-sources.ts"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

/** T-P6-75 (spec 007 §1 *Fresh result*, §4a *A user call's fresh result*, CCR-EL-345): a local initialised by a call of
 * a user function whose every return is fresh and unshared (uniquely owned, or a local the callee owns and only returns;
 * transitively, recursion included, the greatest fixpoint) is an owned local of the caller, so §4a admits its builder
 * updates (a `Date` setter, `push`, `set`) exactly as for `const d = new Date(x)`. The fact is read by the builder rule
 * (`admittedLocalBuilders`, provisional at lowering, re-judged on the whole program in `extract.ts`), by the escape
 * analysis (`ownership/local.ts`) and by the parameter-mutation summary (`effects.ts`). Every other call result keeps its
 * refusal. */
const DIR = "packages/front/test/fixtures/call-result-provenance"
const FILE = `${DIR}/input.ts`
const TEMPO = `${DIR}/tempo-shape.ts`
const EFFECT = `${DIR}/effect.ts`

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

type Fn = (...args: unknown[]) => unknown

describe("the result of a user call as an owned local (T-P6-75)", () => {
  let extraction!: Extraction
  beforeEach(async () => {
    extraction = await extractCached(`${DIR}/tsconfig.json`, repositoryRoot())
  })
  const outcome = (file: string, name: string) => extraction.outcomes.find((o) => o.decl === `v:${file}#${name}`)
  const diagnostic = (file: string, name: string) => {
    const span = outcome(file, name)?.span
    return extraction.program.diagnostics.find((d) => d.span.file === file && span !== undefined && d.span.start >= span.start && d.span.end <= span.end)
  }
  const fn = (file: string, name: string): TsirFunction | undefined => extraction.program.modules.find((m) => m.path === file)?.functions.find((f) => f.name === name)
  const writers = (file: string, name: string): string[] => {
    const found: string[] = []
    const walk = (value: unknown): void => {
      if (value === null || typeof value !== "object") return
      if (Array.isArray(value)) return value.forEach(walk)
      const node = value as Record<string, unknown>
      if ((node["k"] === "libCall" || node["k"] === "extCall") && /#prototype\.(set|push)/.test(String(node["model"] ?? node["ext"]))) found.push(String(node["model"] ?? node["ext"]).replace(/^.*#prototype\./, ""))
      for (const key of Object.keys(node)) walk(node[key])
    }
    walk(fn(file, name)?.body)
    return found
  }

  it("the fresh-result fact: exactly the functions whose every return is uniquely owned or an owned local only returned", () => {
    const fresh = [...programFreshResults(extraction.program)].map((id) => id.replace(/^.*#/, "")).sort()
    expect(fresh).toEqual([
      // tempo: `date()` returns `new Date(input)` or `fromTime(…)`, whose local `d` is built, set and returned; `addDay` and
      // `monthEnd` set it in local time (realm.8, T-P6-54) and return it
      "addDay",
      "addDayUtc",
      "built",
      "copyOf",
      "date",
      "emptyIndex",
      // recursion: the greatest fixpoint (`evenOdd`/`oddEven` mutual, `range` through its own result, `forever` never returns)
      "evenOdd",
      "forever",
      "fromTime",
      // the lambda's `return d` is the lambda's, not the function's
      "lambdaReturnsShared",
      "make",
      // `return;` hands back `undefined`, which holds nothing
      "maybe",
      "mkRecord",
      "monthEnd",
      "monthEndUtc",
      "oddEven",
      "onRecursive",
      "owningArray",
      "range",
      // a module-level arrow is a function of the program, judged like any other
      "viaArrow",
      "viaOther",
    ])
    // never: a parameter returned (on some path, in a nested block too), a module constant, a captured, aliased, thrown,
    // stored or parameter-holding local, an async function (a promise), a generator block's owner (an `Effect`)
    for (const name of ["pick", "pickSome", "nestedShared", "epoch", "peeked", "aliasReturned", "thrown", "wrapped", "holding", "later", "genDate"]) {
      expect(fresh, name).not.toContain(name)
    }
  })

  it("a builder initialised by a fresh result extracts: the update is the local's own (a rebinding), and the local is owned", () => {
    for (const name of ["onMake", "onCopy", "onBuilt", "onViaOther", "onMap", "onRecursive", "onMutual", "inLambda", "onArrow", "onLambdaReturnsShared", "onOwningArray"]) {
      expect(outcome(FILE, name), name).toMatchObject({ status: "extracted", codes: [] })
    }
    expect(writers(FILE, "onMake")).toEqual(["setUTCDate"])
    expect(writers(FILE, "onMap")).toEqual(["set", "set"])
    expect(writers(FILE, "onRecursive")).toEqual(["push"])
    // the escape analysis reads the fact: the local is locally allocated and owned (spec 007 §2)
    for (const [name, local] of [["onMake", "l:d"], ["onRecursive", "l:xs"], ["onMap", "l:m"]] as const) {
      expect(fn(FILE, name)!.ownership?.ownedLocals, name).toContain(local)
    }
    // the parameter-mutation summary reads it: `copyOf(x)` is a new `Date`, so writing it writes no parameter
    expect(fn(FILE, "onCopy")!.effects.mutatesParams).toEqual([])
    expect(fn(TEMPO, "addDayUtc")!.effects.mutatesParams).toEqual([])
  })

  it("tempo's addDay and monthEnd over a fresh-returning date(): extracted, the UTC twins and (realm.8, T-P6-54) tempo's own local-time setters", () => {
    for (const name of ["date", "fromTime", "addDayUtc", "monthEndUtc", "addDay", "monthEnd"]) expect(outcome(TEMPO, name), name).toMatchObject({ status: "extracted" })
    expect(writers(TEMPO, "monthEndUtc")).toEqual(["setUTCDate", "setUTCMonth", "setUTCDate"])
    expect(writers(TEMPO, "addDayUtc")).toEqual(["setUTCDate"])
    expect(writers(TEMPO, "monthEnd")).toEqual(["setDate", "setMonth", "setDate"])
    expect(writers(TEMPO, "addDay")).toEqual(["setDate"])
    expect(diagnostic(TEMPO, "monthEnd")).toBeUndefined()
  })

  it("every other call result keeps its refusal, with its code and freshness witness; no row is modelled as a copy", () => {
    const refused: Record<string, { readonly code: string; readonly text?: string }> = {
      // the callee returns its parameter (always, on some path, in a nested block)
      onPick: { code: "TSL-E313", text: "`Date#setUTCDate` mutates its receiver, the local `d`" },
      onPickSome: { code: "TSL-E313", text: "`Date#setUTCDate` mutates its receiver, the local `d`" },
      onNestedShared: { code: "TSL-E313", text: "`Date#setUTCDate` mutates its receiver, the local `d`" },
      // the callee returns a module constant (refused itself, module state: the caller's verdict is its own)
      onEpoch: { code: "TSL-E313", text: "`Date#setUTCDate` mutates its receiver, the local `d`" },
      // the callee keeps what it returns: a capture, an alias, a thrown value
      onPeeked: { code: "TSL-E313", text: "`Date#setUTCDate` mutates its receiver, the local `d`" },
      onAliasReturned: { code: "TSL-E313", text: "`Date#setUTCDate` mutates its receiver, the local `d`" },
      onThrown: { code: "TSL-E313", text: "`Date#setUTCDate` mutates its receiver, the local `d`" },
      // the callee's fresh storage holds its argument
      onWrapped: { code: "TSL-E313", text: "`Array#push` mutates its receiver, the local `xs`" },
      onHolding: { code: "TSL-E313", text: "`Array#push` mutates its receiver, the local `xs`" },
      // an async callee: its result is a promise
      onLater: { code: "TSL-E313", text: "`Date#setUTCDate` mutates its receiver, the local `d`" },
      // a function value: never across a lambda
      onLocalLambda: { code: "TSL-E313", text: "`Date#setUTCDate` mutates its receiver, the local `d`" },
      // the callee stores the value into a module array or a parameter's field: refused itself, the caller with it
      onKept: { code: "TSL-E217" },
      onStashed: { code: "TSL-E217" },
      // caller shapes the builder rule refuses whatever the callee
      aliasOfResult: { code: "TSL-E313", text: "`Date#setUTCDate` mutates its receiver, the local `a`" },
      resultStored: { code: "TSL-E313", text: "`Date#setUTCDate` mutates its receiver, the local `d`" },
      directTemporary: { code: "TSL-E313", text: "`Date#setUTCDate` mutates its receiver, the result of a call" },
      // a record's field write stays R-InteriorAssignment's: a call result is never a plain record allocation
      recordField: { code: "TSL-E314", text: "`o.n` is assigned in place" },
    }
    for (const [name, row] of Object.entries(refused)) {
      expect(outcome(FILE, name), name).toMatchObject({ status: "refused", codes: [row.code] })
      if (row.text !== undefined) expect(diagnostic(FILE, name)?.message, name).toContain(row.text)
      // refused: no function reaches the translator, so nothing is modelled (as a copy or otherwise)
      expect(fn(FILE, name), name).toBeUndefined()
    }
    expect(outcome(FILE, "kept")).toMatchObject({ status: "refused", codes: ["TSL-E313"] })
    expect(outcome(FILE, "stashed")).toMatchObject({ status: "refused", codes: ["TSL-E314"] })
    expect(outcome(EFFECT, "genDate")).toMatchObject({ status: "extracted" })
  })

  it("Node: each keeping callee hands the caller an object a second name holds, so a copy model would be wrong", async () => {
    const x = (await import(pathToFileURL(join(repositoryRoot(), FILE)).href)) as Record<string, Fn>
    // the caller's argument IS the object written (a copy would leave its day at 1)
    expect(x.onPick!(new Date(0))).toBe(5)
    expect(x.onPickSome!(new Date(0))).toBe(5)
    expect(x.onNestedShared!(new Date(0))).toBe(5)
    expect(x.onStashed!(0)).toBe(5)
    // the fresh rows write a Date only the caller holds
    expect(x.onMake!(0)).toBe(5)
    expect(x.onCopy!(new Date(0))).toBe(105)
    expect(x.onRecursive!(3)).toEqual([1, 2, 3, 99])
  })

  it("the lowering admits a user-call builder provisionally; the whole program's fact re-judges it", () => {
    // `onPick`'s body as lowered: admitted on the provisional reading, refused under the program's fact
    const body = [
      { k: "let", id: "l:d", name: "d", mutable: false, type: { k: "ref", name: "Date" }, init: { k: "call", callee: "v:m.ts#pick", args: [], type: { k: "ref", name: "Date" }, span: SPAN }, span: SPAN },
      { k: "expr", expr: { k: "libCall", model: "lib:es/Date#prototype.setUTCDate", form: "Date.setUTC", receiver: { k: "var", ref: "l:d", type: { k: "ref", name: "Date" }, span: SPAN }, args: [{ k: "num", value: 5, type: { k: "num" }, span: SPAN }], type: { k: "num" }, span: SPAN } },
    ] as unknown as Parameters<typeof admittedLocalBuilders>[0]
    expect(admittedLocalBuilders(body, PROVISIONAL_FRESH_RESULTS).size).toBe(1)
    expect(admittedLocalBuilders(body).size).toBe(1)
    expect(admittedLocalBuilders(body, NO_FRESH_RESULTS).size).toBe(0)
    expect(admittedLocalBuilders(body, new Set(["v:m.ts#pick"])).size).toBe(1)
    expect(provisionalBuilderRefusals(body, new Set(), new Set(["v:m.ts#pick"]))).toBeUndefined()
    const refusal = provisionalBuilderRefusals(body, new Set(), NO_FRESH_RESULTS)
    expect(refusal?.message).toContain("`Date#setUTCDate` mutates its receiver, the local `d`")
    expect(refusal?.message).not.toContain("more in this declaration")
    // only the calls the provisional reading admitted count: a write the lowering refuses anyway (a parameter's) is its
    const onParam = [
      { k: "expr", expr: { k: "extCall", ext: "x:es/Array#prototype.push", receiver: { k: "var", ref: "l:p", type: { k: "array", elem: { k: "num" } }, span: SPAN }, args: [{ k: "num", value: 1, type: { k: "num" }, span: SPAN }], type: { k: "num" }, span: SPAN } },
    ] as unknown as Parameters<typeof admittedLocalBuilders>[0]
    expect(provisionalBuilderRefusals(onParam, new Set(["l:p"]), NO_FRESH_RESULTS)).toBeUndefined()
  })
})

const SPAN = { file: "m.ts", start: 0, end: 1, line: 1, column: 1 }
