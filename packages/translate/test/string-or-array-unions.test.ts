import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { codecView, leanDecoder, leanEncoder } from "../src/codec.ts"
import { DEFAULT_LEAN_ROOT, leanNames, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, canonicalText, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-22: a union of a string and arrays of strings (`string | string[]`, the census's `string | string[] |
 * RegExpMatchArray`) is a Lean sum with a `.string` and an `.object` constructor (`tsir/0.16`); the reads both members
 * have (`x.length`, `x[i]`) are a match over it, `typeof x === "string"`, `typeof x === "object"` and `Array.isArray(x)`
 * narrow it, and a string, an array of strings and a match array cross into it at a call. Each row runs the fixture
 * function in Node (this process imports the fixture) and becomes a `#guard` on the emitted Lean, through the real
 * compiler: string, array and mixed arguments of the compare-versions `compareSegments` shape among them. */

const REL = "packages/front/test/fixtures/string-or-array-unions/input.ts"
const TSCONFIG = "packages/front/test/fixtures/string-or-array-unions/tsconfig.json"

type Kind = "num" | "bool" | "str" | "optStr" | "SA" | "SM" | "NA" | "optSA"

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
}

const SIGNATURES: Readonly<Record<string, { readonly params: readonly Kind[]; readonly result: Kind }>> = {
  compareSegments: { params: ["SA", "SA"], result: "num" },
  compareMatched: { params: ["SM", "SM"], result: "num" },
  segLength: { params: ["SA"], result: "num" },
  segAt: { params: ["SA", "num"], result: "optStr" },
  matchedAt: { params: ["SM", "num"], result: "optStr" },
  kindOf: { params: ["SA"], result: "str" },
  isList: { params: ["SA"], result: "bool" },
  optionalIsList: { params: ["optSA"], result: "bool" },
  chainedLength: { params: ["SA"], result: "num" },
  chainedAt: { params: ["SA", "num"], result: "optStr" },
  listFirst: { params: ["SA"], result: "str" },
  isObject: { params: ["SA"], result: "bool" },
  truthy: { params: ["SA"], result: "bool" },
  optionalLength: { params: ["optSA"], result: "num" },
  splitAgainst: { params: ["str", "str"], result: "num" },
  splitIntoMatched: { params: ["str", "str"], result: "num" },
  matchAgainst: { params: ["str", "str"], result: "num" },
  numberOrList: { params: ["NA"], result: "num" },
}

/** Refused with their codes: a read the members do not share, an identity, a kind-dependent ToString, a receiver that
 * is not a variable, an optional chain on the optional union. */
const REFUSED: Readonly<Record<string, string>> = {
  sliced: "TSL-E214",
  sameSegments: "TSL-E303",
  shown: "TSL-E219",
  picked: "TSL-E214",
  optionalChain: "TSL-E214",
  optionalChainAt: "TSL-E214",
  constructorOf: "TSL-E214",
}

/** String, array and mixed arguments; a surrogate pair and a lone surrogate half, so a string's read is a UTF-16 code
 * unit (ADR-EL-009). */
const SA: readonly (string | string[])[] = ["", "1.2", "😀", "\uD83D", [], ["1"], ["1", "2", "3"], ["", "b"]]
/** The match-array member also holds an absent capture (`undefined`), which only a match array has. */
const SM: readonly (string | (string | undefined)[])[] = [...SA, ["1.2", "1", undefined], [undefined]]

const ROWS: Row[] = [
  ...SA.flatMap((a) => SA.map((b) => ({ fn: "compareSegments", args: [a, b] }))),
  ...SM.flatMap((a) => SM.map((b) => ({ fn: "compareMatched", args: [a, b] }))),
  ...SA.map((a) => ({ fn: "segLength", args: [a] })),
  ...SA.flatMap((a) => [0, 1, 2, 5, -1].map((i) => ({ fn: "segAt", args: [a, i] }))),
  ...SM.flatMap((a) => [0, 2, 3].map((i) => ({ fn: "matchedAt", args: [a, i] }))),
  ...SA.map((a) => ({ fn: "kindOf", args: [a] })),
  ...SA.map((a) => ({ fn: "isList", args: [a] })),
  ...[undefined, ...SA].map((a) => ({ fn: "optionalIsList", args: [a] })),
  ...SA.map((a) => ({ fn: "chainedLength", args: [a] })),
  ...SA.flatMap((a) => [0, 3].map((i) => ({ fn: "chainedAt", args: [a, i] }))),
  ...SA.map((a) => ({ fn: "listFirst", args: [a] })),
  ...SA.map((a) => ({ fn: "isObject", args: [a] })),
  ...SA.map((a) => ({ fn: "truthy", args: [a] })),
  ...[undefined, ...SA].map((a) => ({ fn: "optionalLength", args: [a] })),
  ...[["1.2", "1.2.0"], ["1.10", "1.9"], ["", "0"], ["2", "10"]].flatMap(([v, w]) => [
    { fn: "splitAgainst", args: [v, w] },
    { fn: "splitIntoMatched", args: [v, w] },
  ]),
  ...[["1.2", "1.2"], ["1.2.3", "1.2"], ["10.2", "9"], ["x", "1"]].map(([v, w]) => ({ fn: "matchAgainst", args: [v, w] })),
  ...[3, -1, [], ["a", "b"]].map((a) => ({ fn: "numberOrList", args: [a] })),
]

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

const num = (v: number): string => (Number.isNaN(v) ? "TsLean.JsNum.nan" : `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`)
/** Code units, so a lone surrogate half is exact. */
const str = (v: string): string => `(TsLean.JsString.ofUnits #[${Array.from({ length: v.length }, (_, k) => v.charCodeAt(k)).join(", ")}])`

interface Sums {
  /** `string | string[]` */
  readonly SA: string
  /** `string | string[] | RegExpMatchArray`: the array member is the match array's `(string | undefined)[]` */
  readonly SM: string
  /** `number | string[]` */
  readonly NA: string
}

function term(kind: Kind, v: unknown, sums: Sums): string {
  switch (kind) {
    case "num":
      return num(v as number)
    case "bool":
      return String(v as boolean)
    case "str":
      return str(v as string)
    case "optStr":
      return v === undefined ? "(none : Option TsLean.JsString)" : `(some ${str(v as string)})`
    case "SA":
      return typeof v === "string" ? `(${sums.SA}.string ${str(v)})` : `(${sums.SA}.object ([${(v as string[]).map(str).join(", ")}] : List TsLean.JsString))`
    case "SM":
      return typeof v === "string"
        ? `(${sums.SM}.string ${str(v)})`
        : `(${sums.SM}.object ([${(v as (string | undefined)[]).map((x) => (x === undefined ? "none" : `(some ${str(x)})`)).join(", ")}] : List (Option TsLean.JsString)))`
    case "NA":
      return typeof v === "number" ? `(${sums.NA}.number ${num(v)})` : `(${sums.NA}.object ([${(v as string[]).map(str).join(", ")}] : List TsLean.JsString))`
    case "optSA":
      return v === undefined ? "none" : `(some ${term("SA", v, sums)})`
  }
}

const shown = (v: unknown): string => JSON.stringify(v) ?? "undefined"

function guardFor(row: Row, node: unknown, sums: Sums): string {
  const signature = SIGNATURES[row.fn]!
  const call = `(${row.fn} (ε := Empty) ${row.args.map((arg, k) => term(signature.params[k]!, arg, sums)).join(" ")})`
  return `-- ${row.fn}(${row.args.map(shown).join(", ")}) — Node: ${shown(node)}\n#guard (match ${call}.run with | some (.ok v) => v == ${term(signature.result, node, sums)} | _ => false)`
}

/** The Lean names of the three sums, read off their canonical inductives by their constructors' carriers. */
function sumsOf(mod: TsirModule): Sums {
  const named = (first: string, second: string): string => {
    const shape = new RegExp(`inductive \\S+ where\\n {2}\\| ${first}\\n {2}\\| ${second}\\n`)
    const name = [...moduleText(mod).join("\n").matchAll(/^abbrev (Sum_\S+) := /gm)].map((m) => m[1]!).find((sum) => shape.test(canonicalText(mod, sum)))
    if (name === undefined) throw new Error(`no inductive | ${first} | ${second}`)
    return name
  }
  return {
    SA: named("string \\(v : TsLean\\.JsString\\)", "object \\(v : \\(List TsLean\\.JsString\\)\\)"),
    SM: named("string \\(v : TsLean\\.JsString\\)", "object \\(v : \\(List \\(Option TsLean\\.JsString\\)\\)\\)"),
    NA: named("number \\(v : TsLean\\.JsNum\\)", "object \\(v : \\(List TsLean\\.JsString\\)\\)"),
  }
}

async function extracted(): Promise<{ readonly mod: TsirModule; readonly codes: ReadonlyMap<string, readonly string[]> }> {
  const { program, outcomes } = await recorded(TSCONFIG)
  const codes = new Map<string, readonly string[]>()
  for (const outcome of outcomes) {
    if (!outcome.decl.startsWith(`v:${REL}#`)) continue
    codes.set(outcome.decl.slice(`v:${REL}#`.length), outcome.status === "extracted" ? [] : (JSON.stringify(outcome).match(/TSL-E\d{3}/g) ?? ["?"]))
  }
  return { mod: program.modules.find((m) => m.path === REL) as TsirModule, codes }
}

type Fn = (...args: unknown[]) => unknown

describe("unions of a string and arrays of strings agree with Node in the real Lean compiler (T-P6-22)", () => {
  it("the rows' declarations are extracted; the uses the members do not share are refused with their codes", async () => {
    const { codes } = await extracted()
    for (const fn of Object.keys(SIGNATURES)) expect(codes.get(fn), fn).toEqual([])
    for (const [fn, code] of Object.entries(REFUSED)) expect(codes.get(fn), fn).toEqual([code])
  })

  it("every row agrees with Node", { timeout: 600000 }, async () => {
    const { mod } = await extracted()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const emitted = moduleText(mod).join("\n")
    const sums = sumsOf(mod)
    const guards = ROWS.map((row) => guardFor(row, (exports[row.fn] as Fn)(...row.args), sums))
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(REL)}\n${guards.join("\n")}\n`, { name: "StringOrArrayUnionsProbe" })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    // `typeof` of the array member is "object"; `Array.isArray` is the test of that constructor, never decided statically.
    for (const sum of Object.values(sums)) expect(canonicalText(mod, sum as string)).toContain(`| .object _ => (TsLean.JsString.ofUtf16 "object")`)
    expect(emitted).toMatch(/\.tsTypeof a == \(TsLean\.JsString\.ofUtf16 "object"\)\)/)
  })

  it("the value codec of each union decodes a string and a list `{arr}` to their constructors and encodes them back, in Lean", { timeout: 600000 }, async () => {
    const { mod } = await extracted()
    const emitted = moduleText(mod).join("\n")
    const sums = sumsOf(mod)
    const program = indexProgram([mod])
    const view = codecView(program, leanNames(program, DEFAULT_LEAN_ROOT))
    const codec = valueCodec(typeTable(mod.types))
    const typeOf = (fn: string): TsirType => mod.functions.find((f) => f.name === fn)!.params[0]!.type
    const guards: string[] = []
    for (const [fn, kind, values] of [["segLength", "SA", SA], ["matchedAt", "SM", SM], ["numberOrList", "NA", [3, [], ["a", "b"]]]] as const) {
      const formed = codec.form(typeOf(fn))
      if (!("form" in formed)) throw new Error(`${fn}: ${formed.refused}`)
      const dec = leanDecoder(formed.form, view)
      const enc = leanEncoder(formed.form, view)
      expect(dec).toContain("TsLean.TslValue.arr _ =>")
      for (const v of values) {
        const x = term(kind, v, sums)
        guards.push(`-- ${kind} ${shown(v)}\n#guard (match (${dec}) ((${enc}) ${x}) with | .ok y => y == ${x} | _ => false)`)
      }
      // A list never decodes to the other member, and a value of no member kind is malformed.
      guards.push(`#guard (match (${dec}) (TsLean.TslValue.bool true) with | .ok _ => false | _ => true)`)
    }
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(REL)}\n${guards.join("\n")}\n`, { name: "StringOrArrayUnionsCodec" })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("`Array.isArray` of the option of both nils of such a union is refused by the translator (TSL-E500), not emitted", async () => {
    const { mod, codes } = await extracted()
    expect(codes.get("nilIsList")).toEqual([])
    const id = mod.functions.find((f) => f.name === "nilIsList")!.id
    expect(translate([mod]).declarations.get(id)).toMatchObject({ status: "refused", code: "TSL-E500" })
  })

  it("`===` of two arrays of such unions is refused by the translator too (object identity), whatever the front end admits", async () => {
    const { mod } = await extracted()
    const fn = mod.functions.find((f) => f.name === "compareSegments")!
    const [a, b] = fn.params.map((p): TsirExpr => ({ k: "var", ref: p.id, type: p.type, span: fn.span }))
    const eq: TsirExpr = { k: "eq", strict: true, negate: false, l: a!, r: b!, type: { k: "bool" }, span: fn.span }
    const same = { ...fn, id: `${fn.id}Same` as typeof fn.id, name: "compareSegmentsSame", result: { k: "bool" } as TsirType, body: [{ k: "return" as const, value: eq, span: fn.span }] }
    const outcome = translate([{ ...mod, functions: [same] }]).declarations.get(same.id)
    expect(outcome).toMatchObject({ status: "refused", code: "TSL-E500" })
    expect(outcome?.status === "refused" ? outcome.detail : "").toContain("object identity")
  })

  it("control: a guard asserting the other member's read is rejected by the same probe", { timeout: 600000 }, async () => {
    const { mod } = await extracted()
    const emitted = moduleText(mod).join("\n")
    const sums = sumsOf(mod)
    // `segLength(["ab"])` is 1 in Node (the array's length); claiming the string's length 2 must fail.
    const wrong = `#guard (match (segLength (ε := Empty) ${term("SA", ["ab"], sums)}).run with | some (.ok v) => v == ${num(2)} | _ => false)`
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(REL)}\n${wrong}\n`, { name: "StringOrArrayUnionsControl" })
    expectRejected(result, FALSE_GUARD)
  })
})
