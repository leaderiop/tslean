import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirFunction } from "@ts-lean/tsir"
import { UNKNOWN_TYPE, isUnknownType } from "@ts-lean/tsir"
import { extractProgram, type ExtractResult } from "../src/extract.ts"

/** T-P0-45 (H-14): a value typed `unknown` is accepted when every use INSPECTS it (`typeof`, `Array.isArray`, `=== null`
 * / `=== undefined`, `Object.hasOwn` / `keys` / `values`, an element or property read after narrowing, `includes`, a
 * pass to a function that accepts it, a return); its type is the carrier `{k:"opaque", origin:{k:"lib", name:"unknown"}}`
 * (`UNKNOWN_TYPE`, no TSIR schema change). Every other use stays TSL-E101 with a message naming the use; `===` between
 * two `unknown` values is an identity comparison (R-Identity, TSL-E303) and `in` stays TSL-E201. One positive row per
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
    "exceedsJsonDepth", "isMissing", "numberOr", "flagOf", "keysOf", "hasKey", "kindOf",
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

  it("a callback over the elements of an `unknown` list takes a carrier parameter", async () => {
    const lambda = exprsOf(fn(await extracted(), "exceedsJsonDepthRec")).find((e) => e.k === "lambda") as Extract<TsirExpr, { k: "lambda" }>
    expect(lambda.params.map((p) => p.type)).toEqual([UNKNOWN_TYPE])
  })
})

describe("every other use of an `unknown` value is refused, naming the use (T-P0-45)", () => {
  it.each([
    ["input.ts", "Tagged", "TSL-E101", 63, "`unknown` in field `params`: a record that stores an `unknown` value passes it through"],
    ["refused.ts", "stored", "TSL-E101", 3, "the module constant `stored` holds an `unknown` value"],
    ["refused.ts", "Holder", "TSL-E101", 5, "`unknown` in field `value`"],
    ["refused.ts", "truthy", "TSL-E101", 9, "an `unknown` value used as a condition (truthiness)"],
    ["refused.ts", "negated", "TSL-E101", 11, "an `unknown` value used as the operand of `!` (truthiness)"],
    ["refused.ts", "same", "TSL-E303", 13, "identity comparison on non-primitive operand(s)"],
    ["refused.ts", "shown", "TSL-E101", 15, "an `unknown` value used as the operand of an implicit ToString"],
    ["refused.ts", "asString", "TSL-E101", 17, "an `unknown` value used as the argument of `String(…)`"],
    ["refused.ts", "wrapped", "TSL-E101", 19, "an `unknown` value used as an element of an array literal (a stored `unknown` value)"],
    ["refused.ts", "cast", "TSL-E101", 21, "an `unknown` value used as the operand of a cast or a non-null assertion"],
    ["refused.ts", "caught", "TSL-E101", 28, "a caught value is `unknown`: the thrown-value boundary is not an inspected `unknown`"],
    ["refused.ts", "hasA", "TSL-E201", 34, "`in` operator"],
  ] as const)("%s#%s is refused %s: %s", async (file, name, code, line, reason) => {
    const result = await extracted()
    expect(outcomeOf(result, file, name)).toEqual({ status: "refused", codes: [code] })
    expect(messageAt(result, file, line)).toContain(reason)
  })

  it("an E101 for a use names the admitted inspections in its message", async () => {
    expect(messageAt(await extracted(), "refused.ts", 9)).toContain("only an inspected `unknown` is admitted (`typeof`, `Array.isArray`, `=== null` / `=== undefined`")
  })

  it("a function returning a record that stores an `unknown` is refused (here at its null-and-undefined field, TSL-E123)", async () => {
    expect(outcomeOf(await extracted(), "input.ts", "withParams")).toEqual({ status: "refused", codes: ["TSL-E123"] })
  })
})
