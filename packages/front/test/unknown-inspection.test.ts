import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirFunction } from "@ts-lean/tsir"
import { UNKNOWN_TYPE, isUnknownType } from "@ts-lean/tsir"
import { extractProgram, type ExtractResult } from "../src/extract.ts"

/** T-P0-45 (H-14): a value typed `unknown` is accepted when every use INSPECTS it (`typeof`, `Array.isArray`, `=== null`
 * / `=== undefined`, `Object.hasOwn` / `keys` / `values`, an element or property read after narrowing, `includes`, a
 * pass to a function that accepts it, a return); its type is the carrier `{k:"opaque", origin:{k:"lib", name:"unknown"}}`
 * (`UNKNOWN_TYPE`, no TSIR schema change). Every other use stays TSL-E101 with a message naming the use; `===` between
 * two `unknown` values is an identity comparison (R-Identity, TSL-E303); `k in v` over the carrier narrowed to an object is
 * the `Reflect.has:unknown` form (T-P0-77) and every other `in` stays TSL-E201. One positive row per
 * accepted inspection (`input.ts`), one negative row per refusal (`refused.ts`). Tested at `extractProgram`. */

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const TSCONFIG = "packages/front/test/fixtures/unknown-inspection/tsconfig.json"

let cached: Promise<ExtractResult> | undefined
const extracted = (): Promise<ExtractResult> => (cached ??= extractProgram(TSCONFIG, { repoRoot: repositoryRoot() }))

function outcomeOf(result: ExtractResult, file: string, name: string): { readonly status: string; readonly codes: readonly string[] } {
  const found = result.outcomes.find((o) => o.decl.endsWith(`${file}#${name}`))
  if (found === undefined) throw new Error(`no outcome for ${file}#${name}`)
  return { status: found.status, codes: found.codes.map(String) }
}

function fn(result: ExtractResult, name: string): TsirFunction {
  const found = result.program.modules.flatMap((m) => m.functions).find((f) => f.name === name)
  if (found === undefined) throw new Error(`no function ${name}`)
  return found
}

/** Every expression of a function body, depth first. */
function exprsOf(f: TsirFunction): TsirExpr[] {
  const out: TsirExpr[] = []
  const visit = (e: unknown): void => {
    if (e === null || typeof e !== "object") return
    if (Array.isArray(e)) return e.forEach(visit)
    const node = e as Record<string, unknown>
    if (typeof node["k"] === "string" && "type" in node && "span" in node) out.push(node as unknown as TsirExpr)
    for (const [key, value] of Object.entries(node)) if (key !== "type" && key !== "span") visit(value)
  }
  visit(f.body)
  return out
}

/** The message of the one error diagnostic on `line` of `file`. */
function messageAt(result: ExtractResult, file: string, line: number): string {
  const found = result.program.diagnostics.filter((d) => d.category === "error" && d.span.file.endsWith(file) && d.span.line === line)
  expect(found.map((d) => d.code), `${file}:${line}`).toHaveLength(1)
  return found[0]!.message
}

describe("an inspected `unknown` value is accepted (T-P0-45)", () => {
  it.each([
    "isPlainObject", "isObject", "lengthOf", "containsValue", "isPlainRecord", "getByPathAt", "getByPath", "exceedsJsonDepthRec",
    "exceedsJsonDepth", "isMissing", "numberOr", "flagOf", "keysOf", "hasKey", "kindOf", "nullBack", "undefBack", "litBack",
    "oneBack", "tBack", "strOrNumLen", "strOrNull", "isStrOrNum", "snKind", "snParen", "snUndef", "snIsArray", "snPlain", "snFound", "snOrNull",
    "isNumList", "numListKind", "isDateList", "dateListKind", "snNotNull", "snNotUndef", "nullParam", "nullParamFirst", "undefParam",
    "nullConst", "nullVarPlain", "optCmp", "nullVar", "optUndefParam", "optUndefParamFirst", "nilPair",
    "hasA", "hasKeyIn", "keysIfA", "hasAParen", "localHasA", "isObjOrList", "unionIn",
  ])("%s is extracted", async (name) => {
    expect(outcomeOf(await extracted(), "input.ts", name)).toEqual({ status: "extracted", codes: [] })
  })

  it("an `unknown` parameter is the carrier type", async () => {
    const result = await extracted()
    expect(fn(result, "isPlainObject").params.map((p) => p.type)).toEqual([UNKNOWN_TYPE])
    expect(fn(result, "getByPath").result).toEqual(UNKNOWN_TYPE)
  })

  it("the inspections are type tests and nil comparisons on the carrier", async () => {
    const exprs = exprsOf(fn(await extracted(), "isPlainObject"))
    const tests = exprs.filter((e) => e.k === "typeTest") as Extract<TsirExpr, { k: "typeTest" }>[]
    expect(tests.map((t) => [t.op, t.value, isUnknownType(t.arg.type)])).toEqual([["typeof", "object", true], ["isArray", null, true]])
    const nil = exprs.find((e) => e.k === "eq") as Extract<TsirExpr, { k: "eq" }>
    expect([isUnknownType(nil.l.type), nil.r.type.k, nil.negate]).toEqual([true, "null", true])
  })

  it("a narrowed read is typed at the narrowed kind: a list of `unknown` after `Array.isArray`, a string after `typeof`", async () => {
    const vars = exprsOf(fn(await extracted(), "lengthOf")).filter((e) => e.k === "var")
    expect(vars.map((v) => v.type)).toEqual([
      UNKNOWN_TYPE,
      { k: "array", elem: UNKNOWN_TYPE, readonly: false },
      UNKNOWN_TYPE,
      { k: "str" },
    ])
  })

  it("a read narrowed to `null`, `undefined` or a literal kind is typed at that kind", async () => {
    const result = await extracted()
    const reads = (name: string): unknown[] => exprsOf(fn(result, name)).filter((e) => e.k === "var").map((v) => v.type)
    expect(reads("nullBack")).toEqual([UNKNOWN_TYPE, { k: "null" }])
    expect(reads("undefBack")).toEqual([UNKNOWN_TYPE, { k: "undef" }])
    expect(reads("litBack")).toContainEqual({ k: "lit", value: "a" })
    expect(reads("oneBack")).toContainEqual({ k: "lit", value: 1 })
    expect(reads("tBack")).toContainEqual({ k: "lit", value: true })
  })

  it("an inspection of a read narrowed to a union of kinds or a typed array reads the carrier; a value read at one kind is that kind (review F8)", async () => {
    const result = await extracted()
    // The reads of the parameter `v`, in source order.
    const reads = (name: string): unknown[] => {
      const f = fn(result, name)
      const v = f.params.find((p) => p.name === "v")!.id
      return exprsOf(f).flatMap((e) => (e.k === "var" && e.ref === v ? [e.type] : []))
    }
    // `typeof v === "string" || typeof v === "number"`, then `typeof v` (the carrier), `v.length` (a string), `v` (a number).
    expect(reads("strOrNumLen")).toEqual([UNKNOWN_TYPE, UNKNOWN_TYPE, UNKNOWN_TYPE, { k: "str" }, { k: "num" }])
    // `v === null` inside `string | null` is a nil test on the carrier.
    expect(reads("strOrNull")).toEqual([UNKNOWN_TYPE, UNKNOWN_TYPE, UNKNOWN_TYPE, { k: "str" }])
    for (const name of ["snKind", "snParen", "snUndef", "snIsArray", "snPlain", "snOrNull", "numListKind", "dateListKind", "snNotNull", "snNotUndef", "nullVar"]) {
      expect(reads(name).every((t) => isUnknownType(t as never)), name).toBe(true)
    }
  })

  it("an `Array.isArray` narrowing (`any[]`) is the carrier's list; a predicate's typed array is not", async () => {
    const result = await extracted()
    expect(exprsOf(fn(result, "isNums")).filter((e) => e.k === "var").map((v) => v.type)).toContainEqual({ k: "array", elem: UNKNOWN_TYPE, readonly: false })
    expect(outcomeOf(result, "refused.ts", "firstPlus")).toEqual({ status: "refused", codes: ["TSL-E101"] })
  })

  it("`Object.hasOwn` / `keys` / `values` and `includes` of the carrier select their `:unknown` forms", async () => {
    const result = await extracted()
    const forms = (name: string): string[] => exprsOf(fn(result, name)).flatMap((e) => (e.k === "libCall" ? [String(e.form)] : []))
    expect(forms("getByPathAt")).toContain("Object.hasOwn:unknown")
    expect(forms("keysOf")).toEqual(["Object.keys:unknown"])
    expect([...forms("exceedsJsonDepthRec")].sort()).toEqual(["Array.some", "Array.some", "Object.values:unknown"])
    expect(forms("containsValue")).toContain("Array.includes:unknown")
  })

  it("a property read of the narrowed object is an element read of the carrier at a string key", async () => {
    const reads = exprsOf(fn(await extracted(), "getByPathAt")).filter((e) => e.k === "index") as Extract<TsirExpr, { k: "index" }>[]
    // `parts[i]`, then `current[part]`.
    expect(reads.map((r) => [isUnknownType(r.arr.type), r.index.type, r.type])).toEqual([
      [false, { k: "num" }, { k: "option", some: { k: "str" }, none: "undef" }],
      [true, { k: "str" }, UNKNOWN_TYPE],
    ])
  })

  it("`k in v` over the carrier narrowed to an object is the `Reflect.has:unknown` form, object first, key second (T-P0-77)", async () => {
    const result = await extracted()
    for (const name of ["hasA", "hasKeyIn", "keysIfA", "hasAParen", "localHasA", "unionIn"]) {
      const calls = exprsOf(fn(result, name)).filter((e) => e.k === "libCall") as Extract<TsirExpr, { k: "libCall" }>[]
      const has = calls.filter((c) => c.form === "Reflect.has:unknown")
      expect(has.map((c) => [c.model, c.receiver, isUnknownType(c.args[0]!.type), c.args[1]!.type.k, c.type]), name).toEqual([["lib:es/Reflect#has", null, true, name === "hasKeyIn" ? "str" : "lit", { k: "bool" }]])
    }
    // The branch the `in` narrows reads `v` as the carrier (`Object.keys(v)`, the `:unknown` form).
    expect(exprsOf(fn(result, "keysIfA")).some((e) => e.k === "libCall" && e.form === "Object.keys:unknown" && isUnknownType(e.args[0]!.type))).toBe(true)
  })

  it("a callback over the elements of an `unknown` list takes a carrier parameter", async () => {
    const lambda = exprsOf(fn(await extracted(), "exceedsJsonDepthRec")).find((e) => e.k === "lambda") as Extract<TsirExpr, { k: "lambda" }>
    expect(lambda.params.map((p) => p.type)).toEqual([UNKNOWN_TYPE])
  })
})

describe("a list literal that stores or copies `unknown` values is extracted since T-P6-218 (it was TSL-E101)", () => {
  it("wrapped is extracted", async () => {
    expect(outcomeOf(await extracted(), "refused.ts", "wrapped")).toEqual({ status: "extracted", codes: [] })
  })
})

describe("every other use of an `unknown` value is refused, naming the use (T-P0-45)", () => {
  it.each([
    ["refused.ts", "stored", "TSL-E101", 3, "the module constant `stored` holds an `unknown` value"],
    ["refused.ts", "truthy", "TSL-E101", 9, "an `unknown` value used as a condition (truthiness)"],
    ["refused.ts", "negated", "TSL-E101", 11, "an `unknown` value used as the operand of `!` (truthiness)"],
    ["refused.ts", "same", "TSL-E303", 13, "identity comparison on non-primitive operand(s)"],
    ["refused.ts", "shown", "TSL-E101", 15, "an `unknown` value used as the operand of an implicit ToString"],
    ["refused.ts", "asString", "TSL-E101", 17, "an `unknown` value used as the argument of `String(…)`"],
    ["refused.ts", "cast", "TSL-E101", 21, "an `unknown` value used as the operand of a cast or a non-null assertion"],
    ["refused.ts", "caught", "TSL-E101", 28, "the handler uses the value that it caught, and nothing in the model says what that value is"],
    ["refused.ts", "recordHasA", "TSL-E201", 34, "`in` operator"],
    ["refused.ts", "firstPlus", "TSL-E101", 41, "narrowed it to an array of typed elements (`v is number[]`)"],
    ["refused.ts", "numKey", "TSL-E101", 50, "an `unknown` value used as the object of an element read"],
    ["refused.ts", "thrown", "TSL-E101", 54, "an `unknown` value used as a thrown value"],
    ["refused.ts", "either", "TSL-E101", 58, "an `unknown` value used as an operand of `||`"],
    ["refused.ts", "orOne", "TSL-E101", 60, "an `unknown` value used as an operand of `??`"],
    ["refused.ts", "mixedLength", "TSL-E101", 66, "narrowed it to an array of typed elements (`v is number[]`)"],
    ["refused.ts", "datesLength", "TSL-E101", 71, "narrowed it to an array of typed elements (`v is number[]`)"],
    ["refused.ts", "snBack", "TSL-E101", 77, "read as a value where it is narrowed to a union of kinds"],
    ["refused.ts", "abBack", "TSL-E101", 81, "read as a value where it is narrowed to a union of kinds"],
    ["refused.ts", "optStrBack", "TSL-E101", 85, "read as a value where it is narrowed to a union of kinds"],
    ["refused.ts", "snPass", "TSL-E101", 91, "read as a value where it is narrowed to a union of kinds"],
    ["refused.ts", "snRet", "TSL-E101", 94, "read as a value where it is narrowed to a union of kinds"],
    ["refused.ts", "snIsA", "TSL-E101", 98, "read as a value where it is narrowed to a union of kinds"],
    ["refused.ts", "snCond", "TSL-E101", 102, "read as a value where it is narrowed to a union of kinds"],
    ["refused.ts", "snNullish", "TSL-E101", 104, "read as a value where it is narrowed to a union of kinds"],
    ["refused.ts", "snInferred", "TSL-E101", 107, "read as a value where it is narrowed to a union of kinds"],
    ["refused.ts", "zeroIn", "TSL-E201", 113, "`in` operator"],
    ["refused.ts", "lengthIn", "TSL-E201", 115, "`in` operator"],
    ["refused.ts", "reflectHasA", "TSL-E310", 118, "`Reflect.has` is refused"],
    ["refused.ts", "boxedHasA", "TSL-E201", 125, "`in` operator"],
    ["refused.ts", "objectKeyIn", "TSL-E201", 128, "`in` operator"],
    ["refused.ts", "refusedKeyIn", "TSL-E219", 132, "`String(…)` of a record"],
    ["refused.ts", "globalIn", "TSL-E201", 134, "`in` operator"],
  ] as const)("%s#%s is refused %s: %s", async (file, name, code, line, reason) => {
    const result = await extracted()
    expect(outcomeOf(result, file, name)).toEqual({ status: "refused", codes: [code] })
    expect(messageAt(result, file, line)).toContain(reason)
  })

  it("an E101 for a use names the admitted inspections in its message", async () => {
    expect(messageAt(await extracted(), "refused.ts", 9)).toContain("only an inspected `unknown` is admitted (`typeof`, `Array.isArray`, `=== null` / `=== undefined`")
  })

  it("a record that stores an `unknown` value maps and a function returning one is extracted: its passthrough (T-P0-46; were TSL-E101 and TSL-E123)", async () => {
    const result = await extracted()
    expect(outcomeOf(result, "input.ts", "Tagged")).toEqual({ status: "typeOnly", codes: [] })
    expect(outcomeOf(result, "refused.ts", "Holder")).toEqual({ status: "typeOnly", codes: [] })
    expect(outcomeOf(result, "input.ts", "withParams")).toEqual({ status: "extracted", codes: [] })
  })
})
