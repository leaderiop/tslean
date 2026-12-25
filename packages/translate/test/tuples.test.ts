import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirStmt, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { toJson, typeTable, valueCodec } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { translate } from "../src/translation.ts"
import { isMonadic } from "../src/expr.ts"
import { declaredIndexKeepsOption } from "../src/convert.ts"
import { FIELD_BUILDERS, fieldPositions, span } from "../../tsir/test/support/positions.ts"
import { REPO, lean, moduleText } from "./support/lean-probe.ts"
import { functionOf, moduleOf, translateOne } from "./support/translate-one.ts"
import * as js from "./fixtures/tuples/input.ts"

/** T-CHK-06 / T-P0-67: a fixed tuple is the right-nested product `A × B × C` in Lean and an array in JavaScript, so
 * every position where a tuple-typed value reaches the translator is either MODELLED (the emitted Lean elaborates and
 * agrees with Node on sample rows) or REFUSED with a located code. The audit table (task Instruction 4) is the
 * structure of this file:
 *
 *  - rows 1, 3, 4, 5, 8 (modelled), 13: `input.ts`, run in Node here and `#guard`-checked in the real Lean compiler;
 *  - rows 2, 6, 7, 9, 10, 12 (refused): `refused.ts`, one assertion per function (code and message); row 11
 *    (`const [a, b] = t`) is lowered since T-P6-19 and stays in `refused.ts` as an emitted position;
 *  - the position sweep: a tuple placed in every position of `packages/tsir/test/support/positions.ts`'s
 *    field table, over synthetic TSIR.
 *
 * Every distinct member value is chosen so that a projection with the wrong index is a failing row (the pitfall:
 * a wrong projection elaborates). Numeric members include `-0` (the model's `int 0`), `NaN` and the infinities, string
 * members the empty string, an astral character and a lone surrogate. */

const codec = valueCodec(typeTable([]))

const DIR = "packages/translate/test/fixtures/tuples"
const INPUT = `${DIR}/input.ts`
const REFUSED = `${DIR}/refused.ts`

// ---------------------------------------------------------------------------
// Lean values of the JavaScript ones
// ---------------------------------------------------------------------------

function num(v: number): string {
  if (Number.isNaN(v)) return ".nan"
  if (v === Infinity) return ".posInf"
  if (v === -Infinity) return ".negInf"
  expect(Number.isSafeInteger(v)).toBe(true)
  return `(.int (${Object.is(v, -0) ? 0 : v}))`
}
function str(s: string): string {
  const units: number[] = []
  for (let i = 0; i < s.length; i += 1) units.push(s.charCodeAt(i))
  return `(JsString.ofUnits #[${units.join(", ")}])`
}
const bool = (b: boolean): string => (b ? "true" : "false")

type Enc = (v: never) => string
const N = num as Enc
const S = str as Enc
const B = bool as Enc
/** A tuple: the right-nested product; a one-member tuple is its member (`leanType`). */
const T = (...members: readonly Enc[]): Enc => ((v: readonly never[]) => (members.length === 1 ? members[0]!(v[0]!) : `(${members.map((m, i) => m(v[i]!)).join(", ")})`)) as unknown as Enc
const L = (member: Enc, type: string): Enc => ((v: readonly never[]) => `([${v.map((x) => member(x)).join(", ")}] : List ${type})`) as unknown as Enc
const O = (member: Enc, type: string): Enc => ((v: unknown) => (v === undefined ? `(none : Option ${type})` : `(some ${member(v as never)})`)) as unknown as Enc
const R = (fields: readonly (readonly [string, Enc])[], type: string): Enc =>
  ((v: Record<string, never>) => `({ ${fields.map(([name, e]) => `${name} := ${e(v[name]!)}`).join(", ")} } : ${type})`) as unknown as Enc

const PAIR = T(N, S)
const TRIPLE = T(N, S, B)
const QUAD = T(N, S, B, N)
const POINT = R([["x", N], ["y", N]], "Record_Point")
const BOX = R([["pair", PAIR], ["label", S]], "Record_Box")

const NUMS: readonly number[] = [0, -0, 1, -1, 7, NaN, Infinity, -Infinity]
const STRS: readonly string[] = ["", "a", "😀", "\ud800", "x\u0000y"]

const PAIRS: readonly (readonly [number, string])[] = [[0, ""], [1, "a"], [-0, "\ud800"], [NaN, "😀"], [Infinity, "x"], [-1, "b"], [7, "x\u0000y"]]
const TRIPLES: readonly (readonly [number, string, boolean])[] = [[0, "", false], [1, "a", true], [NaN, "\ud800", true], [-0, "😀", false]]
const QUADS: readonly (readonly [number, string, boolean, number])[] = [[1, "a", true, 2], [0, "", false, NaN], [-0, "\ud800", true, -0], [7, "😀", false, -1]]
const NESTED: readonly (readonly [readonly [number, string], boolean])[] = [[[1, "a"], true], [[NaN, "\ud800"], false], [[0, ""], true], [[-0, "😀"], false]]
const SINGLES: readonly (readonly [number])[] = [[0], [5], [NaN], [-0]]
const LISTS_OF_PAIRS: readonly (readonly (readonly [number, string])[])[] = [[], [[1, "a"]], [[0, ""], [2, "b"], [NaN, "\ud800"]], [[Infinity, "😀"], [-0, "x"], [3, "y"], [4, "z"]]]
const LISTS_OF_NUM_PAIRS: readonly (readonly (readonly [number, number])[])[] = [[], [[1, 2]], [[0, 0], [3, 4], [5, 6]]]
const NUM_LISTS: readonly (readonly number[])[] = [[], [0], [1, 2, 3], [NaN, 1], [-0, 5, Infinity]]

interface Row {
  readonly fn: string
  /** The argument encoders and the result encoder (`undefined`: the function throws for some rows). */
  readonly args: readonly Enc[]
  readonly result: Enc
  readonly inputs: readonly (readonly unknown[])[]
}

const ROWS: readonly Row[] = [
  // 1. reads with a literal in-range index: the projections `.1`, `.2.1`, `.2.2`, ...
  { fn: "first", args: [PAIR], result: N, inputs: PAIRS.map((p) => [p]) },
  { fn: "second", args: [PAIR], result: S, inputs: PAIRS.map((p) => [p]) },
  { fn: "firstMutable", args: [PAIR], result: N, inputs: PAIRS.map((p) => [p]) },
  { fn: "third", args: [TRIPLE], result: B, inputs: TRIPLES.map((p) => [p]) },
  { fn: "middle", args: [QUAD], result: S, inputs: QUADS.map((p) => [p]) },
  { fn: "last", args: [QUAD], result: N, inputs: QUADS.map((p) => [p]) },
  { fn: "nestedInner", args: [T(PAIR, B)], result: S, inputs: NESTED.map((p) => [p]) },
  { fn: "nestedOuter", args: [T(PAIR, B)], result: B, inputs: NESTED.map((p) => [p]) },
  { fn: "aliasFirst", args: [PAIR], result: N, inputs: PAIRS.map((p) => [p]) },
  // 3. `.length` is the constant arity
  { fn: "arity1", args: [T(N)], result: N, inputs: SINGLES.map((p) => [p]) },
  { fn: "arity2", args: [PAIR], result: N, inputs: PAIRS.map((p) => [p]) },
  { fn: "arity3", args: [TRIPLE], result: N, inputs: TRIPLES.map((p) => [p]) },
  { fn: "aliasLength", args: [PAIR], result: N, inputs: PAIRS.map((p) => [p]) },
  // 4. tuple literals under a tuple contextual type
  { fn: "mkPair", args: [N, S], result: PAIR, inputs: NUMS.flatMap((n) => STRS.map((s) => [n, s])) },
  { fn: "mkAlias", args: [N, S], result: PAIR, inputs: NUMS.flatMap((n) => STRS.map((s) => [n, s])) },
  { fn: "mkTriple", args: [N, S, B], result: TRIPLE, inputs: NUMS.flatMap((n) => [[n, "a", true], [n, "\ud800", false]]) },
  { fn: "mkNested", args: [N, S], result: T(PAIR, B), inputs: NUMS.flatMap((n) => STRS.map((s) => [n, s])) },
  { fn: "mkSingle", args: [N], result: T(N), inputs: NUMS.map((n) => [n]) },
  // 5. a tuple parameter, result, local, record field, list member, option member, loop-carried local
  { fn: "swap", args: [PAIR], result: T(S, N), inputs: PAIRS.map((p) => [p]) },
  { fn: "identityPair", args: [PAIR], result: PAIR, inputs: PAIRS.map((p) => [p]) },
  { fn: "boxFirst", args: [BOX], result: N, inputs: PAIRS.map((p) => [{ pair: p, label: "L" }]) },
  { fn: "boxSecond", args: [BOX], result: S, inputs: PAIRS.map((p) => [{ pair: p, label: "L" }]) },
  { fn: "mkBox", args: [N, S, S], result: BOX, inputs: PAIRS.map((p) => [p[0], p[1], "\ud800"]) },
  { fn: "withBoxPair", args: [BOX, PAIR], result: BOX, inputs: PAIRS.map((p, i) => [{ pair: PAIRS[(i + 1) % PAIRS.length], label: "keep" }, p]) },
  { fn: "listOfPairs", args: [L(PAIR, "(JsNum × JsString)")], result: N, inputs: LISTS_OF_PAIRS.map((p) => [p]) },
  { fn: "pairsToLabels", args: [L(PAIR, "(JsNum × JsString)")], result: L(S, "JsString"), inputs: LISTS_OF_PAIRS.map((p) => [p]) },
  { fn: "pairsMake", args: [L(N, "JsNum")], result: L(T(N, N), "(JsNum × JsNum)"), inputs: NUM_LISTS.map((p) => [p]) },
  { fn: "sliceOfPairs", args: [L(T(N, N), "(JsNum × JsNum)")], result: N, inputs: LISTS_OF_NUM_PAIRS.map((p) => [p]) },
  { fn: "lengthOfPairs", args: [L(T(N, N), "(JsNum × JsNum)")], result: N, inputs: LISTS_OF_NUM_PAIRS.map((p) => [p]) },
  { fn: "optionalPair", args: [O(PAIR, "(JsNum × JsString)")], result: N, inputs: [[undefined], ...PAIRS.map((p) => [p])] },
  { fn: "tupleOrDefault", args: [O(PAIR, "(JsNum × JsString)")], result: PAIR, inputs: [[undefined], ...PAIRS.map((p) => [p])] },
  { fn: "optElem", args: [N, B], result: T(O(N, "JsNum"), S), inputs: NUMS.flatMap((n) => [[n, true], [n, false]]) },
  { fn: "readOptElem", args: [T(O(N, "JsNum"), S)], result: N, inputs: [[[undefined, "a"]], [[1, "b"]], [[NaN, "\ud800"]], [[-0, ""]]] },
  { fn: "readOptElemDirect", args: [T(O(N, "JsNum"), S)], result: O(N, "JsNum"), inputs: [[[undefined, "a"]], [[1, "b"]], [[NaN, "\ud800"]], [[-0, ""]]] },
  { fn: "recordMember", args: [T(POINT, S)], result: N, inputs: [[[{ x: 1, y: 2 }, "a"]], [[{ x: 0, y: -0 }, ""]], [[{ x: NaN, y: 1 }, "\ud800"]], [[{ x: 5, y: 6 }, "😀"]]] },
  { fn: "mkRecordMember", args: [N, N], result: T(POINT, S), inputs: [[1, 2], [0, -0], [NaN, 1], [7, Infinity]] },
  { fn: "foldPairs", args: [L(N, "JsNum")], result: T(N, N), inputs: NUM_LISTS.map((p) => [p]) },
  { fn: "letRead", args: [PAIR], result: S, inputs: PAIRS.map((p) => [p]) },
  { fn: "condRead", args: [T(N, N), B], result: N, inputs: [[[1, 2], true], [[1, 2], false], [[NaN, -0], false], [[0, 9], true], [[-1, Infinity], false]] },
  { fn: "logicRead", args: [T(N, N)], result: B, inputs: [[[1, 2]], [[0, 2]], [[2, 0]], [[-1, -1]], [[1, 1]]] },
  { fn: "tupleTruthy", args: [PAIR], result: N, inputs: PAIRS.map((p) => [p]) },
  { fn: "pairInLambda", args: [N], result: N, inputs: NUMS.map((n) => [n]) },
  // F1: a NARROWED read of an optional member unwraps the projection (`undefined`, `NaN`, `-0` and `""` members agree with Node)
  { fn: "narrowOptFirst", args: [T(O(N, "JsNum"), S)], result: N, inputs: [[[undefined, "a"]], [[1, "b"]], [[NaN, "\ud800"]], [[-0, ""]], [[Infinity, "x"]]] },
  { fn: "narrowOptSecond", args: [T(S, O(N, "JsNum"))], result: N, inputs: [[["a", undefined]], [["", 5]], [["x", NaN]], [["y", -0]], [["z", -Infinity]]] },
  { fn: "narrowOptString", args: [T(N, O(S, "JsString"))], result: N, inputs: [[[1, undefined]], [[2, ""]], [[3, "abc"]], [[4, "😀"]], [[5, "\ud800"]]] },
  { fn: "narrowOptRecord", args: [T(N, O(POINT, "Record_Point"))], result: N, inputs: [[[1, undefined]], [[2, { x: 3, y: 4 }]], [[3, { x: 0, y: -0 }]], [[4, { x: NaN, y: 1 }]]] },
  { fn: "narrowOptTuple", args: [T(N, O(PAIR, "(JsNum × JsString)"))], result: N, inputs: [[[1, undefined]], [[2, [3, "a"]]], [[3, [-0, ""]]], [[4, [NaN, "x"]]]] },
  { fn: "narrowOptSingle", args: [T(O(N, "JsNum"))], result: N, inputs: [[[undefined]], [[1]], [[NaN]], [[-0]], [[Infinity]]] },
  { fn: "narrowOptConst", args: [T(N, O(N, "JsNum"))], result: N, inputs: [[[1, undefined]], [[2, 5]], [[3, NaN]], [[4, -0]]] },
  { fn: "narrowOptNested", args: [T(N, T(O(N, "JsNum"), S))], result: N, inputs: [[[1, [undefined, "a"]]], [[2, [3, "b"]]], [[3, [NaN, ""]]], [[4, [-0, "x"]]]] },
  { fn: "narrowOptKept", args: [T(O(N, "JsNum"), S)], result: O(N, "JsNum"), inputs: [[[undefined, "a"]], [[1, "b"]], [[NaN, ""]], [[-0, "x"]]] },
  { fn: "narrowOptNilRead", args: [T(O(N, "JsNum"), S)], result: N, inputs: [[[undefined, "a"]], [[1, "b"]], [[NaN, ""]], [[-0, "x"]]] },
  { fn: "narrowOptNilResult", args: [T(O(N, "JsNum"), S)], result: O(N, "JsNum"), inputs: [[[undefined, "a"]], [[1, "b"]], [[NaN, ""]], [[-0, "x"]]] },
  { fn: "narrowOptEq", args: [T(O(N, "JsNum"), O(N, "JsNum"))], result: B, inputs: [[[undefined, undefined]], [[1, undefined]], [[undefined, 2]], [[NaN, -0]], [[0, 0]]] },
]

/** Rows that THROW (row 13 and the member evaluation order of a tuple literal): the thrown value is compared as JSON text. */
const THROWING: readonly { readonly fn: string; readonly args: readonly Enc[]; readonly inputs: readonly (readonly unknown[])[] }[] = [
  { fn: "orderBoth", args: [N, N], inputs: [[1, 2], [2, 1], [0, 5], [-3, 4]] },
  { fn: "orderCond", args: [B, N, N], inputs: [[true, 1, 2], [false, 1, 2], [true, 7, 8], [false, 7, 8]] },
  { fn: "orderLater", args: [B, N, N], inputs: [[true, 1, 2], [false, 1, 2], [true, 7, 8], [false, 7, 8]] },
  { fn: "orderTriple", args: [N, N, N], inputs: [[1, 2, 3], [3, 2, 1], [0, 9, 4]] },
]

/** The Lean rows of the modelled positions. */
function guards(generic: ReadonlySet<string>): string[] {
  const out: string[] = []
  for (const row of ROWS) {
    const fn = (js as unknown as Record<string, (...xs: unknown[]) => unknown>)[row.fn]
    expect(fn, row.fn).toBeTypeOf("function")
    expect(row.inputs.length, `${row.fn} has at least three rows`).toBeGreaterThanOrEqual(3)
    for (const input of row.inputs) {
      const call = `${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""} ${row.args.map((enc, i) => enc(input[i] as never)).join(" ")}`
      out.push(`#guard match (${call}).run with | some (.ok r) => r == ${row.result(fn!(...input) as never)} | _ => false`)
    }
  }
  return out
}

/** Thrown tuples (row 13): the thrown value is its array encoding, compared as JSON text. */
function thrownGuards(): string[] {
  const out: string[] = []
  for (const i of [101, 1000, 100, 0, -5, NaN]) {
    let json: string | undefined
    let value: unknown
    try {
      value = js.pairThrower(i)
    } catch (error) {
      json = JSON.stringify(toJson(codec.encodeUntyped(error)))
    }
    const call = `(pairThrower ${num(i)}).run`
    out.push(
      json === undefined
        ? `#guard match ${call} with | some (.ok r) => r == ${num(value as number)} | _ => false`
        : `#guard match ${call} with | some (.error (.thrown v)) => (TsLean.TslValue.toJson v).compress == ${JSON.stringify(json)} | _ => false`,
    )
  }
  return out
}

/** Thrown values of `THROWING`: Node must throw, and the thrown value's JSON must be the Lean `.thrown` payload's. */
function throwingGuards(): string[] {
  const out: string[] = []
  for (const row of THROWING) {
    const fn = (js as unknown as Record<string, (...xs: unknown[]) => unknown>)[row.fn]
    expect(fn, row.fn).toBeTypeOf("function")
    expect(row.inputs.length, `${row.fn} has at least three rows`).toBeGreaterThanOrEqual(3)
    const seen = new Set<string>()
    for (const input of row.inputs) {
      let json: string | undefined
      try {
        fn!(...input)
      } catch (error) {
        json = JSON.stringify(toJson(codec.encodeUntyped(error)))
      }
      expect(json, `${row.fn}(${JSON.stringify(input)}) throws in Node`).toBeDefined()
      seen.add(json!)
      out.push(`#guard match (${row.fn} ${row.args.map((enc, i) => enc(input[i] as never)).join(" ")}).run with | some (.error (.thrown v)) => (TsLean.TslValue.toJson v).compress == ${JSON.stringify(json)} | _ => false`)
    }
    // the rows must tell the members apart: more than one distinct thrown value per function
    expect(seen.size, `${row.fn} throws at least two distinct values`).toBeGreaterThanOrEqual(2)
  }
  return out
}

function stripImports(text: string | undefined): string {
  return (text ?? "").split("\n").filter((l) => !l.startsWith("import ")).join("\n")
}

/** The header of the Lean probe: the facade, this module's shapes and the externals the translation declares. */
function header(modules: readonly TsirModule[]): string {
  const translation = translate(modules)
  return `import TsLean\nimport TsLean.Value\nopen TsLean\n${stripImports(translation.files[`${translation.root}/Shapes.lean`])}\n${stripImports(translation.files[`${translation.root}/External.lean`])}`
}

async function extract(): Promise<{
  readonly input: TsirModule
  readonly refused: TsirModule
  readonly modules: readonly TsirModule[]
  readonly outcomes: readonly { readonly decl: string; readonly status: string; readonly codes: readonly string[] }[]
  readonly diagnostics: readonly { readonly code: string; readonly message: string; readonly span: { readonly file: string; readonly line: number } }[]
}> {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  return {
    input: program.modules.find((m) => m.path === INPUT) as TsirModule,
    refused: program.modules.find((m) => m.path === REFUSED) as TsirModule,
    modules: program.modules,
    outcomes: outcomes as never,
    diagnostics: program.diagnostics as never,
  }
}

const genericOf = (emitted: string): ReadonlySet<string> => new Set([...emitted.matchAll(/^def (\S+) \{ε : Type\}/gm)].map((m) => m[1]!))

describe("fixed tuples through the translator (T-CHK-06, T-P0-67)", () => {
  it("every modelled position is extracted and emitted, and reads project the product", async () => {
    const { input, modules, outcomes } = await extract()
    expect(outcomes.filter((o) => o.decl.startsWith(`v:${INPUT}#`) && o.status !== "extracted")).toEqual([])
    const translation = translate(modules)
    for (const fn of input.functions) {
      const outcome = translation.declarations.get(fn.id as string)
      expect(outcome?.status, fn.name).toBe("emitted")
    }
    const emitted = moduleText(input).join("\n")
    // Row 1/3/4: the projection of the right-nested product, the constant arity, the tuple literal as a product.
    expect(emitted).toContain("def third")
    expect(emitted).toMatch(/def third[^]*?return p\.2\.2/)
    expect(emitted).toMatch(/def middle[^]*?return p\.2\.1/)
    expect(emitted).toMatch(/def last[^]*?return p\.2\.2\.2/)
    expect(emitted).toMatch(/def nestedInner[^]*?return p\.1\.2/)
    expect(emitted).toMatch(/def arity3[^]*?return \(TsLean\.JsNum\.int 3\)/)
    expect(emitted).toMatch(/def mkTriple[^]*?return \(a, b, c\)/)
    // F1: a narrowed read of an optional member unwraps the projection, an un-narrowed read keeps the `Option`
    expect(emitted).toMatch(/def narrowOptFirst[^]*?r\.1\.getDM/)
    expect(emitted).toMatch(/def narrowOptSecond[^]*?r\.2\.getDM/)
    expect(emitted).toMatch(/def narrowOptSingle[^]*?p\.getDM/)
    expect(emitted).toMatch(/def readOptElemDirect[^]*?return p\.1\n/)
    // F3: the members of a literal bind in source order
    expect(emitted).toMatch(/def orderBoth[^]*?throwNum a[^]*?throwNum b/)
    // never the list rows on a product
    expect(emitted).not.toContain("TsLean.Array.getIndex p")
    expect(emitted).not.toContain("TsLean.List.ofArray [a, b]")
  })

  it("a tuple member read is a pure projection: it is not monadic, an array read is", () => {
    const pair = { k: "tuple", elems: [NUM, STR], readonly: false } as const
    const read = (arr: TsirType, type: TsirType): TsirExpr => ({ k: "index", arr: v("t", arr), index: litNum(0), ...at(type) }) as never
    expect(isMonadic(read(pair, NUM))).toBe(false)
    expect(isMonadic(read({ k: "array", elem: NUM, readonly: false }, NUM))).toBe(true)
  })

  it("agrees with Node on every modelled position in the real Lean compiler", { timeout: 600000 }, async () => {
    const { input, refused } = await extract()
    const emitted = moduleText(input).join("\n")
    const rows = [...guards(genericOf(emitted)), ...thrownGuards(), ...throwingGuards()]
    expect(rows.length).toBeGreaterThan(300)
    // `entrySum`/`entryKeys` (`Object.entries`) and `lookupPair` (`Map#get`) read a tuple a library call returned: they
    // must elaborate (no value to compare); so must the opaque-external position of refused.ts (`Array.from(m)`). The
    // `concat` with a tuple argument is no longer one: the catalogue types its argument at the result (T-FLOW-06) and a
    // tuple has no conversion to an array, so it is refused TSL-E512 below.
    expect(emitted).toMatch(/def entrySum[^]*?total e\.2/)
    expect(emitted).toMatch(/def entryKeys[^]*?\(fun \(e : \(TsLean\.JsString × TsLean\.JsNum\)\)[^]*?e\.1/)
    expect(emitted).toMatch(/def lookupPair[^]*?e_some_\d+\.1/)
    const refusedText = moduleText(refused).join("\n")
    expect(refusedText, "mapArrayFrom").toMatch(/def mapArrayFrom[^]*?ext_es_/)
    expect(refusedText, "concatTuple").toContain("-- TSL-E512: function concatTuple:")
    const text = `${header([input])}\n${emitted}\nopen ${translate([input]).modules.get(input.path)!.lean}\n${rows.join("\n")}\n`
    const result = await lean(text)
    expect(result.output).not.toMatch(/\berror:/)
    expect(result.status).toBe(0)
    const refusedResult = await lean(`${header([refused])}\n${refusedText}\n`)
    expect(refusedResult.output).not.toMatch(/\berror:/)
    expect(refusedResult.status).toBe(0)
  })

  it("control: a projection with the wrong index and a wrong arity are rejected by the same probe", { timeout: 600000 }, async () => {
    const { input } = await extract()
    const emitted = moduleText(input).join("\n")
    const prefix = `${header([input])}\n${emitted}\nopen ${translate([input]).modules.get(input.path)!.lean}\n`
    const wrong = [
      // `middle` of [1, "a", true, 2] is "a": the value of the LAST member is not
      `#guard match (middle ${QUAD([1, "a", true, 2] as never)}).run with | some (.ok r) => r == ${num(2)} | _ => false`,
      // `first` is 0, not the string
      `#guard match (first (ε := Empty) ${PAIR([0, "a"] as never)}).run with | some (.ok r) => r == ${num(1)} | _ => false`,
      `#guard match (arity3 (ε := Empty) ${TRIPLE([0, "a", true] as never)}).run with | some (.ok r) => r == ${num(2)} | _ => false`,
    ]
    // `middle` is generic in its error type like every projection
    wrong[0] = wrong[0]!.replace("(middle ", "(middle (ε := Empty) ")
    expect(js.middle([1, "a", true, 2])).toBe("a")
    for (const row of wrong) {
      const result = await lean(`${prefix}${row}\n`)
      expect(result.status, row).not.toBe(0)
    }
  })
})

// ---------------------------------------------------------------------------
// The refused positions
// ---------------------------------------------------------------------------

type Refusal =
  | { readonly where: "front"; readonly code: string; readonly message?: string }
  | { readonly where: "translator"; readonly code: string; readonly message: string }

/** Audit rows 2, 4 (spread), 6, 7, 9, 10, 11, 12 and the positions the audit added. */
const REFUSALS: Readonly<Record<string, Refusal & { readonly row: string }>> = {
  dynamicIndex: { row: "2 read t[i]", where: "translator", code: "TSL-E500", message: "a tuple read at a computed index" },
  spreadIntoTuple: { row: "4 spread inside a tuple literal", where: "translator", code: "TSL-E500", message: "a spread inside a tuple literal" },
  homogeneousForOf: { row: "6 for-of over a tuple of one element type (decided: refused)", where: "translator", code: "TSL-E500", message: "`for…of` over a `tuple` value" },
  // T-P6-21: refused by the translator like row 6's homogeneous case; the front's TSL-E103 was the body's `1 | 2`
  // conditional, which now maps to `number` (its `number | string` element is a T-P6-08 primitive union).
  heterogeneousForOf: { row: "6 for-of over a tuple of mixed element types", where: "translator", code: "TSL-E500", message: "`for…of` over a `tuple` value" },
  tupleMap: { row: "7 array method (library row) on a tuple receiver", where: "translator", code: "TSL-E500", message: "on a tuple receiver" },
  tupleIncludes: { row: "7 array method (external) on a tuple receiver", where: "translator", code: "TSL-E500", message: "on a tuple receiver" },
  tupleIsArrayIndexed: { row: "7 .at() on a tuple receiver", where: "translator", code: "TSL-E500", message: "on a tuple receiver" },
  tupleJoin: { row: "7 .join() on a tuple receiver", where: "translator", code: "TSL-E500", message: "on a tuple receiver" },
  // T-P6-44 review F1: the MapIterator's `[Symbol.iterator]` member is no record field (`symbolKeyOf`); it refuses before the
  // recursion of the iterator through that member (TSL-E118) is reached
  mapEntriesCall: { row: "9 m.entries()", where: "front", code: "TSL-E102", message: "the member keyed by the symbol `iterator`" },
  mapSpread: { row: "9 [...m]", where: "translator", code: "TSL-E512", message: "[str, num][] has no conversion" },
  interiorWrite: { row: "10 t[0] = v", where: "front", code: "TSL-E314" },
  tupleEq: { row: "12 t === u", where: "front", code: "TSL-E303" },
  setOfTuples: { row: "tuple as a Set element", where: "front", code: "TSL-E304" },
  tupleKeyedMap: { row: "tuple as a Map key", where: "front", code: "TSL-E113" },
  spreadTupleIntoArray: { row: "[...t] into an array", where: "translator", code: "TSL-E512", message: "[num, num] → num[] has no conversion" },
  tupleToArrayParam: { row: "a tuple passed where an array is declared", where: "translator", code: "TSL-E512", message: "[num, num] → num[] has no conversion" },
  concatStr: { row: "a tuple in a string concatenation (T-P0-51: refused at the front)", where: "front", code: "TSL-E219", message: "a tuple" },
  mathSpread: { row: "Math.max(...t)", where: "front", code: "TSL-E214" },
  tupleObjectSpread: { row: "{...t}", where: "front", code: "TSL-E104" },
  optionalChainRead: { row: "t?.[0]", where: "translator", code: "TSL-E500", message: "of an optional tuple" },
  optionalChainLength: { row: "t?.length", where: "translator", code: "TSL-E500", message: "of an optional tuple" },
  optChainPairLength: { row: "F2 r?.pair.length (an option receiver of a tuple member)", where: "translator", code: "TSL-E500", message: "of an optional tuple" },
  optChainNestedLength: { row: "F2 r?.a.pair.length", where: "translator", code: "TSL-E500", message: "of an optional tuple" },
  optChainIndexLength: { row: "F2 r?.[0]?.pair.length", where: "translator", code: "TSL-E500", message: "of an optional tuple" },
  optChainPairRead: { row: "F2 r?.pair[0]", where: "translator", code: "TSL-E500", message: "of an optional tuple" },
  includesTuple: { row: "array of tuples .includes(t) (identity)", where: "front", code: "TSL-E304" },
  indexOfTuple: { row: "array of tuples .indexOf(t) (identity)", where: "front", code: "TSL-E304" },
  findPair: { row: "array of tuples .find(x => x === t) (identity)", where: "front", code: "TSL-E303" },
  sortPairs: { row: "array of tuples .sort() (default order is ToString)", where: "front", code: "TSL-E313" },
  restTuple: { row: "a tuple-typed rest parameter of a declaration", where: "front", code: "TSL-E230" },
  lambdaRestTuple: { row: "a tuple-typed rest parameter of a lambda", where: "front", code: "TSL-E230" },
  localRestTuple: { row: "a tuple-typed rest parameter of a local function", where: "front", code: "TSL-E230" },
  // T-CHK-21: the call-site guard refuses a call of a rest signature (TSL-E230) before the
  // call of a refused declaration would be reported (TSL-E217): the lowered call is positional
  // over one list, the source call passes its arguments spread.
  callRestTuple: {
    row: "a call of a rest-tuple function (a rest signature)",
    where: "front",
    code: "TSL-E230",
    message: "call of `restTuple`, whose signature has a tuple-typed rest parameter",
  },
  flatPairs: { row: "array of tuples .flat() (flattens the tuples)", where: "translator", code: "TSL-E500", message: "over tuple elements" },
  chainHead: { row: "a recursive tuple type", where: "front", code: "TSL-E118" },
  chainLength: { row: "a recursive tuple type", where: "front", code: "TSL-E118" },
}

describe("refused tuple positions carry a located code", () => {
  it("each refused position has its code and message", async () => {
    const { refused, modules, outcomes, diagnostics } = await extract()
    const translation = translate(modules)
    const emittedNames = new Set(refused.functions.map((f) => f.name))
    for (const [name, expected] of Object.entries(REFUSALS)) {
      const id = `v:${REFUSED}#${name}`
      if (expected.where === "front") {
        const outcome = outcomes.find((o) => o.decl === id)
        expect(outcome?.status, `${name} (${expected.row})`).toBe("refused")
        expect(outcome?.codes, `${name} (${expected.row})`).toContain(expected.code)
        if (expected.message !== undefined) {
          const located = diagnostics.filter((d) => d.span.file === REFUSED && d.code === expected.code && d.message.includes(expected.message!))
          expect(located.length, `${name} (${expected.row}): a ${expected.code} diagnostic names "${expected.message}"`).toBeGreaterThan(0)
        }
        expect(emittedNames.has(name), `${name} is removed from the module`).toBe(false)
      } else {
        const outcome = translation.declarations.get(id)
        expect(outcome?.status, `${name} (${expected.row})`).toBe("refused")
        if (outcome?.status === "refused") {
          expect(outcome.code, `${name} (${expected.row})`).toBe(expected.code)
          expect(outcome.detail, `${name} (${expected.row})`).toContain(expected.message)
        }
        // located: the refusal is a comment naming the function in its module's file
        const text = translation.files[translation.modules.get(REFUSED)!.file]!
        expect(text, name).toContain(`-- ${expected.code}: function ${name}:`)
      }
    }
  })

  it("the positions the opaque-external fallback keeps are listed (Array.from(map)); concat with a tuple argument is refused (T-FLOW-06)", async () => {
    const { refused, modules } = await extract()
    const translation = translate(modules)
    expect(refused.functions.some((f) => f.name === "mapArrayFrom")).toBe(true)
    expect(translation.declarations.get(`v:${REFUSED}#mapArrayFrom`)?.status).toBe("emitted")
    // Audit row 9's `for…of` over a Map is emitted since T-P2-36: entries in insertion order, each the pair `[key, value]`
    // (its Node-vs-Lean rows: narrow-translator-refusals.test.ts).
    expect(translation.declarations.get(`v:${REFUSED}#mapForOf`)?.status).toBe("emitted")
    // Audit row 11 (`const [a, b] = t`) is lowered since T-P6-19: a temp holds the tuple, each name reads its member (its
    // Node-vs-Lean rows: destructuring-declarations.test.ts).
    expect(translation.declarations.get(`v:${REFUSED}#destructure`)?.status).toBe("emitted")
    // A tuple widened member by member is converted since T-P6-166 (its Node-vs-Lean rows: variant-in-tuple.test.ts).
    expect(translation.declarations.get(`v:${REFUSED}#widenTuple`)?.status).toBe("emitted")
    // The catalogue types `concat`'s array and tuple arguments at the result, and a tuple has no conversion to an array:
    // JavaScript spreads a tuple's members, so the opaque external's `xs t` was the wrong shape (the libCall form
    // refuses the same case, TSL-E500).
    expect(refused.functions.some((f) => f.name === "concatTuple")).toBe(true)
    const concat = translation.declarations.get(`v:${REFUSED}#concatTuple`)
    expect(concat).toMatchObject({ status: "refused", code: "TSL-E512" })
    expect((concat as { detail: string }).detail).toContain("parameter at ")
    expect((concat as { detail: string }).detail).toContain("has no conversion")
  })

  it("no function of refused.ts is silently dropped: every function is accounted for", async () => {
    const { refused, outcomes } = await extract()
    const accounted = new Set([...Object.keys(REFUSALS), "mapArrayFrom", "mapForOf", "concatTuple", "destructure", "widenTuple", "total"])
    const names = outcomes.filter((o) => o.decl.startsWith(`v:${REFUSED}#`)).map((o) => o.decl.slice(o.decl.indexOf("#") + 1))
    expect(names.filter((n) => !accounted.has(n))).toEqual([])
    expect(refused.functions.every((f) => accounted.has(f.name))).toBe(true)
  })
})

// ---------------------------------------------------------------------------
// The position sweep (synthetic TSIR)
// ---------------------------------------------------------------------------

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const BOOL: TsirType = { k: "bool" }
const VOID: TsirType = { k: "void" }
const PAIR_TYPE: TsirType = { k: "tuple", elems: [NUM, STR], readonly: false }
const XS: TsirType = { k: "array", elem: PAIR_TYPE, readonly: false }
const REC_ID = "t:input.ts#R"
const REC: TsirType = { k: "ref", decl: REC_ID as never }
const FN: TsirType = { k: "fn", params: [NUM, PAIR_TYPE], result: NUM, throws: null } as never
const REC_DECL = { k: "record", id: REC_ID, name: "R", fields: [{ name: "n", type: PAIR_TYPE, optional: false }], exact: true } as unknown as TsirTypeDecl

const at = (type: TsirType) => ({ type, span })
const v = (name: string, type: TsirType): TsirExpr => ({ k: "var", ref: `l:${name}`, ...at(type) }) as never
const litNum = (value: number): TsirExpr => ({ k: "lit", value, ...at(NUM) }) as never
const litBool = (value: boolean): TsirExpr => ({ k: "lit", value, ...at(BOOL) }) as never
const litStr = (value: string): TsirExpr => ({ k: "lit", value, ...at(STR) }) as never
const exprStmt = (expr: TsirExpr): TsirStmt => ({ k: "expr", expr }) as never
const ret = (value: TsirExpr | null): TsirStmt => ({ k: "return", value }) as never
/** A statement with an effect on the Lean side: `v = expr` (a bare `let` would end a nested `do` block without a result). */
const keep = (expr: TsirExpr): TsirStmt => ({ k: "assign", target: { k: "local", local: "l:v" }, value: expr }) as never
/** A statement with an effect that writes no outer local (a `try` refuses those): a call. */
const keepCall = (expr: TsirExpr): TsirStmt => exprStmt({ k: "call", callee: "l:f", args: [litNum(1), expr], ...at(NUM) } as never)
const T0 = v("t", PAIR_TYPE)
const U0 = v("u", PAIR_TYPE)

interface Host {
  /** The statements hosting the probe (the tuple `t`, or a tuple-typed value built from it). */
  readonly stmts: (t: TsirExpr) => readonly TsirStmt[]
  readonly result?: TsirType
  readonly throws?: TsirType
  /** `emit`: the declaration is emitted and the Lean elaborates; otherwise the code of the located refusal. */
  readonly expect: "emit" | string
  readonly note: string
}

const place0 = { k: "local", local: "l:w" } as never
const inLoop = (s: TsirStmt, which: "init" | "cond" | "update" | "body"): TsirStmt =>
  ({ k: "loop", kind: "for", init: which === "init" ? [s] : [], cond: which === "cond" ? null : null, update: which === "update" ? [s] : [], body: which === "body" ? [s] : [], label: null }) as never

/** One entry per path of `fieldPositions` (the table `FIELD_BUILDERS` places a probe with): a host that is WELL TYPED
 * for a tuple in that position, or the reason a tuple cannot be there (TypeScript rejects the program, so the front
 * end never produces it). */
const HOSTS: Readonly<Record<string, Host | { readonly unreachable: string }>> = {
  "stmt.let.init": { stmts: (t) => [{ k: "let", id: "l:w", name: "w", type: PAIR_TYPE, mutable: false, init: t } as never], expect: "emit", note: "`const w: [A, B] = t`" },
  "stmt.assign.target": { unreachable: "the probe is the index operand of an assignment place: a tuple is not a valid index" },
  "stmt.assign.value": { stmts: (t) => [{ k: "assign", target: { k: "local", local: "l:v" }, value: t } as never], expect: "emit", note: "`v = t`" },
  "stmt.expr.expr": { stmts: (t) => [exprStmt(t)], expect: "emit", note: "`t;`" },
  "stmt.if.cond": { stmts: (t) => [{ k: "if", cond: t, then: [], else: [] } as never], expect: "emit", note: "`if (t)` (an array is always truthy)" },
  "stmt.if.then": { stmts: (t) => [{ k: "if", cond: v("b", BOOL), then: [keep(t)], else: [keep(U0)] } as never], expect: "emit", note: "a branch" },
  "stmt.if.else": { stmts: (t) => [{ k: "if", cond: v("b", BOOL), then: [keep(U0)], else: [keep(t)] } as never], expect: "emit", note: "a branch" },
  "stmt.switch.scrutinee": { stmts: (t) => [{ k: "switch", scrutinee: t, cases: [], default: null } as never], expect: "emit", note: "`switch (t) {}`" },
  "stmt.switch.cases": { stmts: (t) => [{ k: "switch", scrutinee: litNum(1), cases: [{ match: { k: "literal", values: [1] }, body: [keep(t)], fallsThrough: false }], default: [keep(U0)] } as never], expect: "emit", note: "a case body" },
  "stmt.switch.default": { stmts: (t) => [{ k: "switch", scrutinee: litNum(1), cases: [{ match: { k: "literal", values: [1] }, body: [keep(U0)], fallsThrough: false }], default: [keep(t)] } as never], expect: "emit", note: "the default body" },
  "stmt.forOf.iterable": { stmts: (t) => [{ k: "forOf", binding: "l:y", iterable: t, body: [], label: null } as never], expect: "TSL-E500", note: "`for (const y of t)`: refused (decided: no list model of a tuple, even a homogeneous one)" },
  "stmt.forOf.body": { stmts: (t) => [{ k: "forOf", binding: "l:y", iterable: v("xs", XS), body: [keep(t)], label: null } as never], expect: "emit", note: "a loop body" },
  "stmt.loop.init": { stmts: (t) => [inLoop(keep(t), "init")], expect: "emit", note: "a `for` initialiser" },
  "stmt.loop.cond": { stmts: (t) => [{ k: "loop", kind: "while", init: [], cond: t, update: [], body: [{ k: "break", label: null } as never], label: null } as never], expect: "emit", note: "`while (t)`" },
  "stmt.loop.update": { stmts: (t) => [inLoop(keep(t), "update")], expect: "emit", note: "a `for` update" },
  "stmt.loop.body": { stmts: (t) => [inLoop(keep(t), "body")], expect: "emit", note: "a loop body" },
  "stmt.return.value": { stmts: (t) => [ret(t)], result: PAIR_TYPE, expect: "emit", note: "`return t`" },
  "stmt.throw.value": { stmts: (t) => [{ k: "throw", value: t } as never], throws: PAIR_TYPE, expect: "emit", note: "`throw t` at the tuple error type" },
  "stmt.try.body": { stmts: (t) => [{ k: "try", body: [keepCall(t)], catchBinding: null, handler: null, finalizer: [keepCall(U0)] } as never], expect: "emit", note: "a try body" },
  "stmt.try.handler": { stmts: (t) => [{ k: "try", body: [keepCall(U0)], catchBinding: "l:e", handler: [keepCall(t)], finalizer: null } as never], expect: "emit", note: "a handler" },
  "stmt.try.finalizer": { stmts: (t) => [{ k: "try", body: [keepCall(U0)], catchBinding: null, handler: null, finalizer: [keepCall(t)] } as never], expect: "emit", note: "a finalizer" },
  "stmt.genBlock.body": { stmts: (t) => [{ k: "genBlock", lib: "lib:es/Probe#gen", body: [exprStmt(t)] } as never], expect: "TSL-E500", note: "a generator block has no emission, tuple or not" },
  "expr.field.obj": { stmts: (t) => [exprStmt({ k: "field", obj: t, name: "length", optionalChain: false, ...at(NUM) } as never)], expect: "emit", note: "`t.length`" },
  "expr.index.arr": { stmts: (t) => [exprStmt({ k: "index", arr: t, index: litNum(1), ...at(STR) } as never)], expect: "emit", note: "`t[1]`" },
  "expr.index.index": { unreachable: "a tuple is not a valid index" },
  "expr.call.args": { stmts: (t) => [exprStmt({ k: "call", callee: "l:f", args: [litNum(1), t], ...at(NUM) } as never)], expect: "emit", note: "`f(1, t)`" },
  "expr.libCall.receiver": { stmts: (t) => [exprStmt({ k: "libCall", model: "lib:es/ReadonlyArray#prototype.map", form: "Array.map", receiver: t, args: [{ k: "lambda", params: [{ id: "l:x", name: "x", type: NUM }], body: litNum(1), captures: [], ...at({ k: "fn", params: [NUM], result: NUM, throws: null } as never) }], ...at({ k: "array", elem: NUM, readonly: false }) } as never)], expect: "TSL-E500", note: "an array row on a tuple receiver" },
  "expr.libCall.args": { stmts: (t) => [exprStmt({ k: "libCall", model: "lib:es/ReadonlyArray#prototype.concat", form: "Array.concat", receiver: v("xs", XS), args: [t], ...at(XS) } as never)], expect: "TSL-E500", note: "`xs.concat(t)`: JavaScript spreads the tuple, the row appends a list" },
  "expr.extCall.receiver": { stmts: (t) => [exprStmt({ k: "extCall", ext: "x:e", receiver: t, args: [litNum(2)], ...at(NUM) } as never)], expect: "TSL-E500", note: "an external method on a tuple receiver" },
  "expr.extCall.args": { stmts: (t) => [exprStmt({ k: "extCall", ext: "x:e", args: [litNum(2), t], ...at(NUM) } as never)], expect: "emit", note: "an opaque external taking a tuple" },
  "expr.num.args": { unreachable: "a tuple is not a number: TypeScript rejects arithmetic on a tuple" },
  "expr.strConcat.parts": { stmts: (t) => [exprStmt({ k: "strConcat", parts: [litStr("a"), t], ...at(STR) } as never)], expect: "TSL-E500", note: "`\"a\" + t`: a tuple has no exact ToString in the model" },
  "expr.eq.l": { stmts: (t) => [exprStmt({ k: "eq", strict: true, negate: false, l: t, r: U0, ...at(BOOL) } as never)], expect: "TSL-E500", note: "`t === u`: identity on an array" },
  "expr.eq.r": { stmts: (t) => [exprStmt({ k: "eq", strict: true, negate: false, l: U0, r: t, ...at(BOOL) } as never)], expect: "TSL-E500", note: "`u === t`" },
  "expr.rel.l": { unreachable: "a tuple is not a string or a number: the front refuses `t < u` (TSL-E212), and a `rel` holds only strings, numbers and unions of them (T-P6-20)" },
  "expr.rel.r": { unreachable: "a tuple is not a string or a number: the front refuses `u < t` (TSL-E212)" },
  "expr.logic.l": { stmts: (t) => [exprStmt({ k: "logic", op: "or", l: t, r: U0, ...at(PAIR_TYPE) } as never)], expect: "emit", note: "`t || u` (t is truthy)" },
  "expr.logic.r": { stmts: (t) => [exprStmt({ k: "logic", op: "and", l: U0, r: t, ...at(PAIR_TYPE) } as never)], expect: "emit", note: "`u && t`" },
  "expr.not.arg": { stmts: (t) => [exprStmt({ k: "not", arg: t, ...at(BOOL) } as never)], expect: "emit", note: "`!t`" },
  "expr.cond.test": { stmts: (t) => [exprStmt({ k: "cond", test: t, then: litNum(1), else: litNum(2), ...at(NUM) } as never)], expect: "emit", note: "`t ? 1 : 2`" },
  "expr.cond.then": { stmts: (t) => [exprStmt({ k: "cond", test: litBool(true), then: t, else: U0, ...at(PAIR_TYPE) } as never)], expect: "emit", note: "`c ? t : u`" },
  "expr.cond.else": { stmts: (t) => [exprStmt({ k: "cond", test: litBool(true), then: U0, else: t, ...at(PAIR_TYPE) } as never)], expect: "emit", note: "`c ? u : t`" },
  "expr.object.fields": { stmts: (t) => [exprStmt({ k: "object", decl: REC_ID, fields: [{ name: "n", value: t }], ...at(REC) } as never)], expect: "emit", note: "`{ n: t }`" },
  "expr.spreadUpdate.base": { stmts: (t) => [exprStmt({ k: "spreadUpdate", base: t, fields: [{ name: "n", value: U0 }], ...at(REC) } as never)], expect: "TSL-E500", note: "`{ ...t, n: u }`" },
  "expr.spreadUpdate.fields": { stmts: (t) => [exprStmt({ k: "spreadUpdate", base: v("r", REC), fields: [{ name: "n", value: t }], ...at(REC) } as never)], expect: "emit", note: "`{ ...r, n: t }`" },
  "expr.spreadMerge.sources": { stmts: (t) => [exprStmt({ k: "spreadMerge", sources: [{ k: "spread", value: v("r", REC) }, { k: "props", fields: [{ name: "n", value: t }] }], ...at(REC) } as never)], expect: "emit", note: "a property source" },
  "expr.array.items": { stmts: (t) => [exprStmt({ k: "array", items: [{ k: "item", value: U0 }, { k: "item", value: t }], ...at(XS) } as never)], expect: "emit", note: "`[u, t]`: a list of tuples" },
  "expr.lambda.body": { stmts: (t) => [exprStmt({ k: "lambda", params: [], body: t, captures: [], ...at({ k: "fn", params: [], result: PAIR_TYPE, throws: null } as never) } as never)], expect: "emit", note: "`() => t`" },
  "expr.typeTest.arg": { stmts: (t) => [exprStmt({ k: "typeTest", op: "typeof", arg: t, value: "object", ...at(BOOL) } as never)], expect: "emit", note: "`typeof t === \"object\"` is decided by the type" },
  "expr.assumeCast.arg": { stmts: (t) => [exprStmt({ k: "assumeCast", arg: t, to: PAIR_TYPE, assumption: "a:1", ...at(PAIR_TYPE) } as never)], expect: "emit", note: "`t as [A, B]`" },
  "expr.yieldStar.arg": { stmts: (t) => [exprStmt({ k: "yieldStar", arg: t, ...at(NUM) } as never)], expect: "TSL-E500", note: "`yield*` has no emission" },
  "place.field.base": { unreachable: "the probe is the index operand of an assignment place: a tuple is not a valid index" },
  "place.index.base": { unreachable: "the probe is the index operand of an assignment place: a tuple is not a valid index" },
  "place.index.index": { unreachable: "a tuple is not a valid index" },
  "source.props.fields": { stmts: (t) => [exprStmt({ k: "spreadMerge", sources: [{ k: "props", fields: [{ name: "n", value: t }] }], ...at(REC) } as never)], expect: "emit", note: "an explicit property" },
  "source.spread.value": { stmts: (t) => [exprStmt({ k: "spreadMerge", sources: [{ k: "spread", value: t }], ...at(REC) } as never)], expect: "TSL-E500", note: "`{ ...t }`" },
  "source.when.test": { stmts: (t) => [exprStmt({ k: "spreadMerge", sources: [{ k: "when", test: t, then: [{ k: "props", fields: [{ name: "n", value: U0 }] }], else: [{ k: "props", fields: [{ name: "n", value: U0 }] }] }], ...at(REC) } as never)], expect: "emit", note: "`{ ...(t ? a : b) }`" },
  "source.when.then": { stmts: (t) => [exprStmt({ k: "spreadMerge", sources: [{ k: "when", test: litBool(true), then: [{ k: "spread", value: t }], else: [{ k: "props", fields: [{ name: "n", value: U0 }] }] }], ...at(REC) } as never)], expect: "TSL-E500", note: "a spread of a tuple under a condition" },
  "source.when.else": { stmts: (t) => [exprStmt({ k: "spreadMerge", sources: [{ k: "when", test: litBool(true), then: [{ k: "props", fields: [{ name: "n", value: U0 }] }], else: [{ k: "spread", value: t }] }], ...at(REC) } as never)], expect: "TSL-E500", note: "a spread of a tuple under a condition" },
  "item.item.value": { stmts: (t) => [exprStmt({ k: "array", items: [{ k: "item", value: t }], ...at(XS) } as never)], expect: "emit", note: "`[t]`" },
  "item.spread.value": { stmts: (t) => [exprStmt({ k: "array", items: [{ k: "spread", value: t }], ...at(XS) } as never)], expect: "TSL-E512", note: "`[...t]`" },
  "exprField.value": { stmts: (t) => [exprStmt({ k: "object", decl: REC_ID, fields: [{ name: "n", value: t }], ...at(REC) } as never)], expect: "emit", note: "an object field" },
  "switchCase.body": { stmts: (t) => [{ k: "switch", scrutinee: litNum(1), cases: [{ match: { k: "literal", values: [1] }, body: [keep(t)], fallsThrough: false }], default: [keep(U0)] } as never], expect: "emit", note: "a case body" },
}

const SWEEP_PARAMS: Readonly<Record<string, TsirType>> = { b: BOOL, t: PAIR_TYPE, u: PAIR_TYPE, v: PAIR_TYPE, w: PAIR_TYPE, r: REC, xs: XS, f: FN }

function sweepFunction(path: string, host: Host, name: string) {
  return functionOf("input.ts", name, {
    params: SWEEP_PARAMS,
    result: host.result ?? VOID,
    throws: host.throws ?? null,
    body: [...host.stmts(T0), ...(host.result === undefined ? [ret(null)] : [])],
  })
}

describe("the tuple position sweep over synthetic TSIR (T-CHK-06 audit, Instruction 5c)", () => {
  it("the table covers exactly the positions of positions.ts", () => {
    const paths = fieldPositions.map((p) => p.path).sort()
    expect(Object.keys(HOSTS).sort()).toEqual(paths)
    expect(Object.keys(FIELD_BUILDERS).sort()).toEqual(paths)
    for (const [path, entry] of Object.entries(HOSTS)) {
      if ("unreachable" in entry) expect(entry.unreachable.length, path).toBeGreaterThan(10)
    }
  })

  it("every reachable position: emitted, or a located refusal, never an internal error", () => {
    for (const [path, entry] of Object.entries(HOSTS)) {
      if ("unreachable" in entry) continue
      const fn = sweepFunction(path, entry, "probe")
      const result = translateOne({ fn }, { types: [REC_DECL], params: SWEEP_PARAMS })
      expect(result.outcome.status, `${path}: ${entry.note}`).toBe(entry.expect === "emit" ? "emitted" : "refused")
      if (result.outcome.status === "refused") {
        expect(result.outcome.code, `${path}: ${entry.note}`).toBe(entry.expect)
        expect(result.text, path).toContain(`-- ${entry.expect}: function probe:`)
      }
    }
  })

  it("every emitted position elaborates in the real Lean compiler", { timeout: 600000 }, async () => {
    const emits = Object.entries(HOSTS).flatMap(([path, entry]) => ("unreachable" in entry || entry.expect !== "emit" ? [] : [[path, entry] as const]))
    expect(emits.length).toBeGreaterThan(30)
    const functions = emits.map(([path, entry], i) => sweepFunction(path, entry, `p${i}`))
    const mod = moduleOf("input.ts", { types: [REC_DECL], functions })
    const translation = translate([mod])
    for (const [i, fn] of functions.entries()) {
      expect(translation.declarations.get(fn.id as string)?.status, emits[i]![0]).toBe("emitted")
    }
    const emitted = moduleText(mod).join("\n")
    const sweepText = `${header([mod])}\n${emitted}\n`
    if (process.env.TUPLES_DUMP !== undefined) (await import("node:fs")).writeFileSync(process.env.TUPLES_DUMP, sweepText)
    const result = await lean(sweepText)
    expect(result.output).not.toMatch(/\berror:/)
    expect(result.status).toBe(0)
  })

  it("a tuple read is modelled only at a literal in-range member: out of range, negative, fractional and computed indexes are refused, `-0` reads the first member", () => {
    const read = (index: TsirExpr, type: TsirType): TsirExpr => ({ k: "index", arr: T0, index, ...at(type) }) as never
    const refusedAt = (index: TsirExpr): string => {
      const result = translateOne({ expr: read(index, NUM) }, { params: { t: PAIR_TYPE, n: NUM } })
      return result.outcome.status === "refused" ? `${result.outcome.code} ${result.outcome.detail}` : "emitted"
    }
    expect(refusedAt(litNum(2))).toMatch(/^TSL-E500 a tuple read at index 2 is outside the 2 members/)
    expect(refusedAt(litNum(-1))).toMatch(/^TSL-E500 a tuple read at index -1 is outside/)
    expect(refusedAt(litNum(1.5))).toMatch(/^TSL-E500 a tuple read at a computed index/)
    expect(refusedAt(litNum(Number.NaN))).toMatch(/^TSL-E500 a tuple read at a computed index/)
    expect(refusedAt(v("n", NUM))).toMatch(/^TSL-E500 a tuple read at a computed index/)
    expect(refusedAt(litStr("0"))).toMatch(/^TSL-E500 a tuple read at a computed index/)
    const zero = translateOne({ expr: read(litNum(-0), NUM) }, { params: { t: PAIR_TYPE } })
    expect(zero.outcome.status).toBe("emitted")
    expect(zero.bodyLines).toEqual(["return t.1"])
  })

  it("a member a tuple does not have, and a `_tag` test of a tuple, are refused", () => {
    const outcome = (expr: TsirExpr): string => {
      const result = translateOne({ expr }, { params: { t: PAIR_TYPE } })
      return result.outcome.status === "refused" ? `${result.outcome.code} ${result.outcome.detail}` : "emitted"
    }
    for (const name of ["foo", "n", "0", "map"]) {
      expect(outcome({ k: "field", obj: T0, name, optionalChain: false, ...at(NUM) } as never), name).toMatch(new RegExp(`^TSL-E500 the member \`\\.${name}\` of a tuple has no emission`))
    }
    expect(outcome({ k: "field", obj: T0, name: "length", optionalChain: false, ...at(NUM) } as never)).toBe("emitted")
    expect(outcome({ k: "typeTest", op: "tagEq", arg: T0, value: "a", ...at(BOOL) } as never)).toMatch(/^TSL-E500 a `_tag` test of a tuple has no emission/)
  })

  it("an interior write into a tuple, a literal index, is refused with a located translator code (no internal error)", () => {
    const writes = functionOf("input.ts", "probe", {
      params: SWEEP_PARAMS,
      result: VOID,
      body: [{ k: "assign", target: { k: "index", base: place0, index: litNum(0) }, value: litNum(1) } as never, ret(null)],
    })
    const result = translateOne({ fn: writes }, { types: [REC_DECL], params: SWEEP_PARAMS })
    expect(result.outcome.status).toBe("refused")
    if (result.outcome.status === "refused") expect(result.outcome.code).toBe("TSL-E500")
  })
})

// ---------------------------------------------------------------------------
// F1 / F4: narrowed optional-member reads and alias-typed tuples, over synthetic TSIR
// ---------------------------------------------------------------------------

const OPT_NUM: TsirType = { k: "option", some: NUM, none: "undef" } as never
const OPT_STR: TsirType = { k: "option", some: STR, none: "undef" } as never
const OPT_PAIR_TYPE: TsirType = { k: "tuple", elems: [OPT_NUM, STR], readonly: false }
const STR_OPT_TYPE: TsirType = { k: "tuple", elems: [NUM, OPT_STR], readonly: false }
const ONE_OPT_TYPE: TsirType = { k: "tuple", elems: [OPT_NUM], readonly: false }
const ALIAS_ID = "t:input.ts#PairAlias"
const OPT_ALIAS_ID = "t:input.ts#OptPairAlias"
const MEMBER_ALIAS_ID = "t:input.ts#MaybeNum"
const ALIAS_DECLS = [
  { k: "alias", id: ALIAS_ID, name: "PairAlias", target: PAIR_TYPE },
  { k: "alias", id: OPT_ALIAS_ID, name: "OptPairAlias", target: OPT_PAIR_TYPE },
  { k: "alias", id: MEMBER_ALIAS_ID, name: "MaybeNum", target: OPT_NUM },
] as unknown as TsirTypeDecl[]
const ALIASED: TsirType = { k: "ref", decl: ALIAS_ID as never }
const OPT_ALIASED: TsirType = { k: "ref", decl: OPT_ALIAS_ID as never }
const MEMBER_ALIASED: TsirType = { k: "tuple", elems: [{ k: "ref", decl: MEMBER_ALIAS_ID as never }, STR], readonly: false }

const idx = (arr: TsirExpr, k: number, type: TsirType): TsirExpr => ({ k: "index", arr, index: litNum(k), ...at(type) }) as never
const NARROW_PARAMS: Readonly<Record<string, TsirType>> = { r: OPT_PAIR_TYPE, s: STR_OPT_TYPE, one: ONE_OPT_TYPE, a: ALIASED, ao: OPT_ALIASED, am: MEMBER_ALIASED }
const letLocal = (name: string, type: TsirType, init: TsirExpr): TsirStmt => ({ k: "let", id: `l:${name}`, name, type, mutable: false, init }) as never

/** Each entry is a function over `NARROW_PARAMS` whose body reads an optional member at its value type. */
const NARROW_HOSTS: Readonly<Record<string, { readonly stmts: readonly TsirStmt[]; readonly result: TsirType }>> = {
  narrowFirst: { stmts: [ret(idx(v("r", OPT_PAIR_TYPE), 0, NUM))], result: NUM },
  narrowSecondString: { stmts: [ret({ k: "field", obj: idx(v("s", STR_OPT_TYPE), 1, STR), name: "length", optionalChain: false, ...at(NUM) } as never)], result: NUM },
  narrowOne: { stmts: [ret(idx(v("one", ONE_OPT_TYPE), 0, NUM))], result: NUM },
  narrowLet: { stmts: [letLocal("k", NUM, idx(v("r", OPT_PAIR_TYPE), 0, NUM)), ret(v("k", NUM))], result: NUM },
  narrowAliasOfTuple: { stmts: [ret(idx(v("ao", OPT_ALIASED), 0, NUM))], result: NUM },
  narrowAliasOfMember: { stmts: [ret(idx(v("am", MEMBER_ALIASED), 0, NUM))], result: NUM },
  keepOption: { stmts: [ret(idx(v("r", OPT_PAIR_TYPE), 0, OPT_NUM))], result: OPT_NUM },
  aliasLet: { stmts: [letLocal("s2", STR, idx(v("a", ALIASED), 1, STR)), ret(v("s2", STR))], result: STR },
  aliasRead: { stmts: [ret(idx(v("a", ALIASED), 0, NUM))], result: NUM },
}

describe("narrowed optional-member reads and alias-typed tuples (T-CHK-06 review F1, F4)", () => {
  const compile = () => {
    const functions = Object.entries(NARROW_HOSTS).map(([name, host]) =>
      functionOf("input.ts", name, { params: NARROW_PARAMS, result: host.result, throws: null, body: host.stmts }),
    )
    const mod = moduleOf("input.ts", { types: ALIAS_DECLS, functions })
    return { mod, functions, translation: translate([mod]) }
  }

  it("every shape is emitted: narrowed reads unwrap the projection, an un-narrowed read keeps the Option", () => {
    const { mod, functions, translation } = compile()
    for (const fn of functions) expect(translation.declarations.get(fn.id as string)?.status, fn.name).toBe("emitted")
    const emitted = moduleText(mod).join("\n")
    const defOf = (name: string): string => emitted.split("\n").join("\n").split(new RegExp(`^def ${name} `, "m"))[1]!.split(/^def /m)[0]!
    for (const name of ["narrowFirst", "narrowSecondString", "narrowOne", "narrowLet", "narrowAliasOfTuple", "narrowAliasOfMember"]) {
      expect(defOf(name), name).toContain(".getDM")
    }
    for (const name of ["keepOption", "aliasRead", "aliasLet"]) expect(defOf(name), name).not.toContain("getDM")
  })

  it("they elaborate in the real Lean compiler (a `let` of an alias-typed tuple read keeps no Option)", { timeout: 600000 }, async () => {
    const { mod } = compile()
    const result = await lean(`${header([mod])}\n${moduleText(mod).join("\n")}\n`)
    expect(result.output).not.toMatch(/\berror:/)
    expect(result.status).toBe(0)
  })

  it("isMonadic and declaredIndexKeepsOption look through aliases like emitIndex does", () => {
    const decls = new Map(ALIAS_DECLS.map((d) => [d.id as string, d]))
    const read = (arr: TsirType, k: number, type: TsirType): TsirExpr => idx(v("t", arr), k, type)
    // an alias of a plain tuple: a pure projection (not monadic) that keeps no Option for a `let`
    expect(isMonadic(read(ALIASED, 1, STR), decls)).toBe(false)
    expect(declaredIndexKeepsOption(read(ALIASED, 1, STR), decls)).toBe(false)
    // an alias of a tuple whose member is optional, read at its value type: the unwrapping binds
    expect(isMonadic(read(OPT_ALIASED, 0, NUM), decls)).toBe(true)
    expect(isMonadic(read(OPT_PAIR_TYPE, 0, NUM), decls)).toBe(true)
    expect(isMonadic(read(OPT_ALIASED, 0, OPT_NUM), decls)).toBe(false)
    expect(isMonadic(read(MEMBER_ALIASED, 0, NUM), decls)).toBe(true)
    // the same read of a plain array stays as before
    expect(declaredIndexKeepsOption(read({ k: "array", elem: NUM, readonly: false }, 0, NUM), decls)).toBe(true)
    // without the declaration table the alias is opaque (the default): a `ref` is not a tuple
    expect(declaredIndexKeepsOption(read(ALIASED, 1, STR))).toBe(true)
  })
})
