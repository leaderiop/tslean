import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirFunction, TsirStmt, TsirType } from "@ts-lean/tsir"
import { UNKNOWN_TYPE } from "@ts-lean/tsir"
import { extractProgram, type ExtractResult } from "../src/extract.ts"

/** T-P6-74: `unknown`-valued records (`Record<string, unknown>`) through T-P6-46's `Object.entries:record` /
 * `Object.fromEntries:record` forms and `Array#map` / `Array#filter`, which MOVE passthrough values without inspecting
 * them (`unknown-uses.ts#PASSTHROUGH_FORMS`); a tuple literal (or a list of them) storing an `unknown` value or a record
 * widened to the carrier; `Object.fromEntries([])` in an `unknown` slot, typed as the empty plain object of the carrier
 * (`expr.ts#emptyFromEntriesUnknownType`), also inside a tuple the checker types with `any`; and an `unknown` value narrowed
 * to `object` stored in an `unknown` slot of a tuple literal or a conditional (the carrier, never the narrowed record); and
 * an `unknown` value narrowed to `Record<string, unknown>` by a user predicate read at a slot of that type (the plain
 * object, which the translator extracts by `TsLean.Unknown.asObj`).
 * What stays refused: a library call that is no passthrough form, a callback
 * that inspects an `unknown` value by truthiness or identity, a `filter` whose type predicate narrows the element (the
 * result's element must be the receiver's, or its present payload: `unknown-uses.ts#keepsElement`), `Object.fromEntries([])` with no `unknown` context, a narrowed
 * `object` in a slot typed `object`, and a `map` result that is no passthrough shape. Tested at `extractProgram`. */

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const TSCONFIG = "packages/front/test/fixtures/unknown-record-entries/tsconfig.json"

let cached: Promise<ExtractResult> | undefined
const extracted = (): Promise<ExtractResult> => (cached ??= extractProgram(TSCONFIG, { repoRoot: repositoryRoot() }))

function outcomeOf(result: ExtractResult, file: string, name: string): { readonly status: string; readonly codes: readonly string[] } {
  const found = result.outcomes.find((o) => o.decl.endsWith(`unknown-record-entries/${file}#${name}`))
  if (found === undefined) throw new Error(`no outcome for ${file}#${name}`)
  return { status: found.status, codes: found.codes.map(String) }
}

function fn(result: ExtractResult, name: string): TsirFunction {
  const found = result.program.modules.flatMap((m) => m.functions).find((f) => f.name === name)
  if (found === undefined) throw new Error(`no function ${name}`)
  return found
}

/** The error diagnostics on `line` of `file`. */
function errorsAt(result: ExtractResult, file: string, line: number): readonly { readonly code: string; readonly message: string; readonly column: number }[] {
  return result.program.diagnostics
    .filter((d) => d.category === "error" && d.span.file.endsWith(`unknown-record-entries/${file}`) && d.span.line === line)
    .map((d) => ({ code: String(d.code), message: d.message, column: d.span.column }))
}

/** Every expression of a function body, depth first. */
function exprsOf(body: readonly TsirStmt[] | TsirExpr): TsirExpr[] {
  const out: TsirExpr[] = []
  const walk = (node: unknown): void => {
    if (node === null || typeof node !== "object") return
    if (Array.isArray(node)) {
      for (const n of node) walk(n)
      return
    }
    const o = node as Record<string, unknown>
    if (typeof o.k === "string" && "span" in o && "type" in o) out.push(o as unknown as TsirExpr)
    for (const [key, value] of Object.entries(o)) if (key !== "type" && key !== "span") walk(value)
  }
  walk(body)
  return out
}

/** The single `return` value of an arrow with an expression body (or a block with one `return`). */
function returned(f: TsirFunction): TsirExpr {
  const body = f.body as readonly TsirStmt[] | TsirExpr
  if (!Array.isArray(body)) return body as TsirExpr
  const ret = (body as readonly TsirStmt[]).find((s) => s.k === "return")
  if (ret?.k !== "return" || ret.value === null) throw new Error(`${f.name}: no return value`)
  return ret.value
}

const CARRIER_RECORD: TsirType = { k: "map", key: { k: "str" }, value: UNKNOWN_TYPE, plain: true }

describe("`unknown`-valued records through the passthrough forms and tuple literals are extracted (T-P6-74)", () => {
  it.each(["entriesOf", "projectedPairs", "indexedPairs", "present", "withoutA", "fromPairs", "emptyRecord", "pairOf", "pairOfRecord", "emptyUnknown", "emptyInPair", "emptyInOptionalPair", "objectInPair", "roundTrip", "pairList", "nonNullInPair", "strInPair", "typedEmpty", "sizeIfPlain", "sizeIfPlainParen", "keysIfPlain"])("%s is extracted", async (name) => {
    expect(outcomeOf(await extracted(), "input.ts", name)).toEqual({ status: "extracted", codes: [] })
  })

  it("the `:record` forms and the array callbacks are selected over the carrier (no opaque external)", async () => {
    const result = await extracted()
    const forms = (name: string): (string | null)[] => exprsOf(fn(result, name).body as readonly TsirStmt[]).flatMap((e) => (e.k === "libCall" ? [e.form] : e.k === "extCall" ? ["ext"] : []))
    expect(forms("entriesOf")).toEqual(["Object.entries:record"])
    expect(forms("projectedPairs")).toEqual(["Array.map", "Object.entries:record"])
    expect(forms("present")).toEqual(["Array.filter"])
    expect(forms("withoutA")).toEqual(["Array.filter"])
    expect(forms("fromPairs")).toEqual(["Object.fromEntries:record"])
    expect(forms("roundTrip")).toEqual(["Object.fromEntries:record", "Object.entries:record"])
  })

  it("`Object.fromEntries([])` in an `unknown` slot is the empty plain object of the carrier; its literal the empty list of `[string, unknown]` pairs", async () => {
    const result = await extracted()
    for (const name of ["emptyUnknown", "emptyRecord"]) {
      const call = returned(fn(result, name))
      expect(call).toMatchObject({ k: "libCall", form: "Object.fromEntries:record", type: CARRIER_RECORD })
      expect((call as Extract<TsirExpr, { k: "libCall" }>).args[0]).toMatchObject({ k: "array", items: [], type: { k: "array", elem: { k: "tuple", elems: [{ k: "str" }, UNKNOWN_TYPE] } } })
    }
    expect(fn(result, "emptyUnknown").result).toEqual(UNKNOWN_TYPE)
    // A call the checker types keeps the checker's `T` (`Object.fromEntries<number>([])`): no carrier typing.
    expect(returned(fn(result, "typedEmpty"))).toMatchObject({ k: "libCall", form: "Object.fromEntries:record", type: { k: "map", key: { k: "str" }, value: { k: "num" }, plain: true } })
  })

  it("a tuple holding `Object.fromEntries([])` (checker type `any`) is typed by its items; a narrowed `object` in a carrier slot is the carrier", async () => {
    const result = await extracted()
    const optional = returned(fn(result, "emptyInOptionalPair"))
    expect(optional.k).toBe("cond")
    const literal = (optional as Extract<TsirExpr, { k: "cond" }>).then
    expect(literal).toMatchObject({ k: "array", type: { k: "tuple", elems: [{ k: "str" }, CARRIER_RECORD] } })
    const object = returned(fn(result, "objectInPair")) as Extract<TsirExpr, { k: "cond" }>
    expect(object.then).toMatchObject({ k: "array", type: { k: "tuple", elems: [{ k: "str" }, UNKNOWN_TYPE] } })
    // The conditional holds the carrier too, never the checker's narrowed `object` record.
    expect(object.type).toMatchObject({ k: "option", some: { k: "tuple", elems: [{ k: "str" }, UNKNOWN_TYPE] } })
  })
})

describe("an `unknown` value narrowed to `Record<string, unknown>` by a user predicate (T-P6-74)", () => {
  it("is read at the plain object where a `Record<string, unknown>` slot takes it, and as the carrier by an inspection", async () => {
    const result = await extracted()
    for (const name of ["sizeIfPlain", "sizeIfPlainParen"]) {
      const size = returned(fn(result, name)) as Extract<TsirExpr, { k: "cond" }>
      expect(size.then, name).toMatchObject({ k: "call", args: [{ k: "var", type: CARRIER_RECORD }] })
    }
    const keys = exprsOf(fn(result, "keysIfPlain").body as readonly TsirStmt[]).find((e) => e.k === "libCall" && e.form === "Object.keys:unknown")
    expect(keys).toMatchObject({ args: [{ k: "var", type: UNKNOWN_TYPE }] })
  })
})

describe("a list literal that stores or copies `unknown` values is extracted since T-P6-218 (it was TSL-E101)", () => {
  it.each(["listed", "copied"])("%s is extracted", async (name) => {
    expect(outcomeOf(await extracted(), "refused.ts", name)).toEqual({ status: "extracted", codes: [] })
  })
})

describe("every other use stays refused (T-P6-74)", () => {
  it.each([
    ["firstPair", "TSL-E101", 8, "an argument of the library call `lib:es/ReadonlyArray#prototype.find`"],
    ["truthyKeys", "TSL-E101", 11, "a condition (truthiness)"],
    ["sameAs", "TSL-E303", 14, "identity comparison on non-primitive operand(s)"],
    ["bare", "TSL-E116", 18, "`never` is unresolvable in v0"],
    ["objectSlot", "TSL-E305", 23, "structural flow of l:c into"],
    ["toSets", "TSL-E101", 26, "the result holds an `unknown` value inside a array type"],
    ["keysOfEmpty", "TSL-E116", 32, "`never` is unresolvable in v0"],
    // A type predicate that narrows the element (`filterM` keeps the receiver's elements): TSL-E101 at the call.
    ["onlyStrings", "TSL-E101", 35, "an argument of the library call `lib:es/Array#prototype.filter`"],
    ["onlyObjects", "TSL-E101", 38, "an argument of the library call `lib:es/Array#prototype.filter`"],
    ["stringPairs", "TSL-E101", 41, "an argument of the library call `lib:es/ReadonlyArray#prototype.filter`"],
    ["numbersOf", "TSL-E101", 44, "an argument of the library call `lib:es/Array#prototype.filter`"],
    ["taggedOnly", "TSL-E101", 49, "an argument of the library call `lib:es/ReadonlyArray#prototype.filter`"],
    ["emptyLists", "TSL-E101", 52, "an argument of the library call `lib:es/ReadonlyArray#prototype.filter`"],
    // Review F3: an optional element narrowed past its payload (S1), a record's values narrowed (S2), an optional
    // element narrowed to another optional (S3).
    ["presentStringPairs", "TSL-E101", 56, "an argument of the library call `lib:es/ReadonlyArray#prototype.filter`"],
    ["stringRecords", "TSL-E101", 60, "an argument of the library call `lib:es/ReadonlyArray#prototype.filter`"],
    ["optionalStringPairs", "TSL-E101", 64, "an argument of the library call `lib:es/ReadonlyArray#prototype.filter`"],
  ] as const)("%s is refused %s at line %i", async (name, code, line, message) => {
    const result = await extracted()
    expect(outcomeOf(result, "refused.ts", name)).toEqual({ status: "refused", codes: [code] })
    const at = errorsAt(result, "refused.ts", line)
    expect(at.map((d) => d.code)).toEqual([code])
    expect(at[0]!.message).toContain(message)
  })
})
