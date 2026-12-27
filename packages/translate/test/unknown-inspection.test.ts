import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { leanNum, leanStr, leanUnknown, shownUnknown } from "../../drt/test/unknown-lean.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P0-45: the inspected-`unknown` fixture (`packages/front/test/fixtures/unknown-inspection/input.ts`, the corpus shapes
 * of `json-predicates.ts`, `json-get-by-path.ts` and `json-depth-guard.ts` plus one function per inspection) translated
 * onto the carrier `TsLean.Unknown`, every row run in Node (this process imports the fixture) and checked by a `#guard`
 * in the real Lean compiler. The values cover every constructor and every `other` tag (a `Date`, a `Map`, a class
 * instance: `object`; a function; a symbol; a bigint): `isPlainObject` agrees with JavaScript on all of them, a class
 * instance and `null` included. A row marked `orModelFailure` is one whose answer needs what the carrier erases (the
 * identity of two objects, under R-Identity): Lean may only fail the model there, never answer otherwise than Node.
 * `containsValue`'s string branch is the call form `String.includes` (T-P0-78, `TsLean.JsString.includes`, a search over
 * UTF-16 code units): its rows pair strings with astral characters, both halves of a surrogate pair, lone surrogates and
 * the empty needle. `k in v` over the carrier (T-P0-77) is `TsLean.Unknown.hasProperty`, run at every value and at own,
 * `Object.prototype` and absent keys: Lean may fail the model only on an array or an `other` object (`inErased`). */

const REL = "packages/front/test/fixtures/unknown-inspection/input.ts"
const TSCONFIG = "packages/front/test/fixtures/unknown-inspection/tsconfig.json"

type Result = "bool" | "num" | "optNum" | "nullOrNum" | "unknown" | "strs" | "str"

const RESULTS: Readonly<Record<string, Result>> = {
  isPlainObject: "bool",
  isObject: "bool",
  lengthOf: "optNum",
  containsValue: "bool",
  getByPath: "unknown",
  exceedsJsonDepth: "bool",
  isMissing: "bool",
  numberOr: "num",
  flagOf: "bool",
  keysOf: "strs",
  hasKey: "bool",
  kindOf: "str",
  nullBack: "nullOrNum",
  undefBack: "optNum",
  litBack: "str",
  oneBack: "num",
  tBack: "bool",
  strOrNumLen: "num",
  strOrNull: "num",
  snKind: "num",
  snParen: "num",
  snUndef: "bool",
  snIsArray: "bool",
  snPlain: "bool",
  snFound: "bool",
  snOrNull: "unknown",
  numListKind: "str",
  dateListKind: "str",
  snNotNull: "bool",
  snNotUndef: "bool",
  nullParam: "bool",
  nullParamFirst: "bool",
  undefParam: "bool",
  nullConst: "bool",
  nullVarPlain: "bool",
  optCmp: "bool",
  nullVar: "bool",
  optUndefParam: "bool",
  optUndefParamFirst: "bool",
  nilPair: "bool",
  hasA: "bool",
  hasKeyIn: "bool",
  keysIfA: "strs",
  hasAParen: "bool",
  localHasA: "bool",
  unionIn: "bool",
}

class Point {
  readonly x: number
  constructor(x: number) {
    this.x = x
  }
}

const VALUES: readonly unknown[] = [
  null, undefined, true, false, 0, -0, 7, 0.5, Number.NaN, Number.POSITIVE_INFINITY, "", "ab", "😀", "\uD800",
  [], [1, "a", null], [[1], { a: 2 }], {}, { a: 1 }, { 10: 1, a: 2, 0: 3 }, { toString: 1 },
  new Date(0), new Map([["a", 1]]), new Point(1), () => 1, Symbol("s"), 5n,
]

/** An object the carrier does not look into (`other object`: a `Date`, a `Map`, a class instance): its own keys are not
 * modelled, so `Object.keys` / `hasOwn` of it fail the model where Node answers (an array's and an ordinary object's are
 * modelled). */
const opaqueObject = (v: unknown): boolean => typeof v === "object" && v !== null && !Array.isArray(v) && Object.getPrototypeOf(v) !== Object.prototype

/** Where `k in v` needs what the carrier erases (T-P0-77, `TsLean.Unknown.hasProperty` is `none`): an array (its prototype
 * chain holds every `Array.prototype` member) and an `other` object (a `Date`, a `Map`, a class instance). Only there may
 * Lean fail the model; on an ordinary object it answers, the `Object.prototype` keys included. */
const inErased = (v: unknown): boolean => typeof v === "object" && v !== null && (Array.isArray(v) || opaqueObject(v))

/** The keys `k in v` is asked at (T-P0-77): own keys, an index key, the `Object.prototype` members (Annex B's
 * `__proto__` included), an array's `length`, a key no value has, and the empty key. */
const IN_KEYS: readonly string[] = ["a", "0", "10", "toString", "valueOf", "constructor", "hasOwnProperty", "__proto__", "__defineGetter__", "length", "zz", ""]

/** The strings `containsValue`'s string branch is run on (T-P0-78): empty, ASCII, an astral character, its high and low
 * surrogate halves alone, a lone surrogate inside ASCII, and a string that holds the astral character between ASCII. */
const CONTAINS_STRINGS: readonly string[] = ["", "a", "ab", "b", "\u{1F600}", "\uD83D", "\uDE00", "a\u{1F600}b", "a\uD800b", "\uD800"]

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
  readonly orModelFailure?: true
}

const ROWS: readonly Row[] = [
  ...VALUES.map((v) => ({ fn: "isPlainObject", args: [v] })),
  ...VALUES.map((v) => ({ fn: "isObject", args: [v] })),
  ...VALUES.map((v) => ({ fn: "lengthOf", args: [v] })),
  ...VALUES.map((v) => ({ fn: "isMissing", args: [v] })),
  ...VALUES.map((v) => ({ fn: "numberOr", args: [v, -1] })),
  ...VALUES.map((v) => ({ fn: "flagOf", args: [v] })),
  ...VALUES.map((v) => ({ fn: "keysOf", args: [v], ...(opaqueObject(v) ? { orModelFailure: true as const } : {}) })),
  ...VALUES.flatMap((v) => ["a", "0", "toString", "zz"].map((k) => ({ fn: "hasKey", args: [v, k], ...(opaqueObject(v) ? { orModelFailure: true as const } : {}) }))),
  ...VALUES.map((v) => ({ fn: "kindOf", args: [v] })),
  // `k in v` over the carrier narrowed to an object (T-P0-77): every value, every key; a model failure only where the
  // carrier erased the answer.
  ...VALUES.flatMap((v) => IN_KEYS.map((k) => ({ fn: "hasKeyIn", args: [v, k], ...(inErased(v) ? { orModelFailure: true as const } : {}) }))),
  ...[...VALUES, { b: 1 }].flatMap((v) => ["hasA", "hasAParen", "localHasA", "unionIn", "keysIfA"].map((fn) => ({ fn, args: [v], ...(inErased(v) ? { orModelFailure: true as const } : {}) }))),
  // Reads narrowed to `null`, `undefined` and the literal `"a"` (a user predicate): the value the program holds.
  ...[...VALUES, "a", "b"].flatMap((v) => ["nullBack", "undefBack", "litBack"].map((fn) => ({ fn, args: [v] }))),
  // Reads narrowed to the number literal `1` and the boolean literal `true` (`v is 1`, `v is true`): extracted at the
  // literal's base kind (`asNum`, `asBool`).
  ...[...VALUES, 1, true].flatMap((v) => ["oneBack", "tBack"].map((fn) => ({ fn, args: [v] }))),
  // Inspections of a value narrowed to a union of kinds or to a typed array (review F8): `typeof`, `=== null` /
  // `=== undefined`, `Array.isArray`, a pass to an `unknown` parameter and a return at `unknown` read the carrier.
  ...VALUES.flatMap((v) => ["strOrNumLen", "strOrNull", "snKind", "snParen", "snUndef", "snIsArray", "snPlain", "snOrNull", "numListKind", "dateListKind"].map((fn) => ({ fn, args: [v] }))),
  // `!==` of a union-narrowed read against `null` / `undefined` (review F10).
  ...VALUES.flatMap((v) => ["snNotNull", "snNotUndef"].map((fn) => ({ fn, args: [v] }))),
  // The carrier against an operand typed `null` / `undefined` that is not a nil constant (review F9): a parameter, a
  // constant bound to `null`, an `unknown` or optional read narrowed to a nil, on either side of `===` / `!==`.
  ...VALUES.flatMap((v) => [
    { fn: "nullParam", args: [v, null] },
    { fn: "nullParamFirst", args: [v, null] },
    { fn: "undefParam", args: [v, undefined] },
    { fn: "nullConst", args: [v] },
    ...[null, undefined, "a", 1].flatMap((w) => [{ fn: "nullVarPlain", args: [v, w] }, { fn: "nullVar", args: [v, w] }]),
    ...[undefined, "a"].map((o) => ({ fn: "optCmp", args: [v, o] })),
  ]),
  // The same comparison of an option (not the carrier) with a parameter typed `undefined` is the option's `isNone`.
  ...[undefined, "a", ""].flatMap((o) => ["optUndefParam", "optUndefParamFirst"].map((fn) => ({ fn, args: [o, undefined] }))),
  { fn: "nilPair", args: [null, undefined] },
  ...[[1, "a"], [Number.NaN], [-0], []].flatMap((xs) => [1, "a", Number.NaN, 0, "1", null].map((n) => ({ fn: "snFound", args: [xs, n] }))),
  ...[null, "a", 1].map((xs) => ({ fn: "snFound", args: [xs, 1] })),
  // `includes` (SameValueZero): NaN finds NaN, -0 finds 0, a string never finds a number; two objects need identity.
  ...[[1, "a", null], [Number.NaN], [0], [], [undefined], [true, 2]].flatMap((xs) => [1, "a", null, Number.NaN, -0, undefined, true, "1"].map((n) => ({ fn: "containsValue", args: [xs, n] }))),
  { fn: "containsValue", args: [[{}], {}], orModelFailure: true },
  { fn: "containsValue", args: [[[1]], [1]], orModelFailure: true },
  { fn: "containsValue", args: [[{}, 1], 1] },
  // Two fractions are one erased `frac`: SameValueZero of two is undecided (a model failure, never Node's other answer);
  // an integer never equals a fraction.
  ...[0.5, 0.25].map((n) => ({ fn: "containsValue", args: [[0.5], n], orModelFailure: true as const })),
  { fn: "containsValue", args: [[0.5], 1] },
  { fn: "containsValue", args: [[1], 0.25] },
  { fn: "containsValue", args: [[0.25, 1], 1] },
  ...[5, null, {}, "ab"].map((v) => ({ fn: "containsValue", args: [v, 3] })),
  // The string branch (T-P0-78): every pair, so `"".includes("")`, a needle that is half of a surrogate pair
  // (`"😀".includes("\uDE00")` is `true` over code units), a lone surrogate, and a string against a non-string needle.
  ...CONTAINS_STRINGS.flatMap((v) => [...CONTAINS_STRINGS, 1, null].map((n) => ({ fn: "containsValue", args: [v, n] }))),
  ...[
    [{ a: { b: 1 } }, "a.b"], [{ a: { b: 1 } }, "a.c"], [{ a: { b: 1 } }, "a"], [{ a: 1 }, ""], [[1], "0"], [{ toString: 1 }, "toString"],
    [{}, "toString"], [{ a: null }, "a.b"], [{ a: [1] }, "a.0"], [null, "a"], ["ab", "length"],
  ].map((args) => ({ fn: "getByPath", args })),
  { fn: "getByPath", args: [{ a: new Date(0) }, "a.b"], orModelFailure: true },
  ...[[[[[]]], 1], [[[[]]], 2], [{ a: { b: {} } }, 5], [{ a: { b: {} } }, 1], [1, 0], [[], -1], [{ a: [1, { b: 2 }] }, 2]].map((args) => ({ fn: "exceedsJsonDepth", args })),
]

function resultTerm(kind: Result, v: unknown): string {
  switch (kind) {
    case "bool":
      return String(v as boolean)
    case "num":
      return leanNum(v as number)
    case "optNum":
      return v === undefined ? "none" : `(some ${leanNum(v as number)})`
    case "nullOrNum":
      return v === null ? "none" : `(some ${leanNum(v as number)})`
    case "unknown":
      return leanUnknown(v)
    case "strs":
      return `[${(v as string[]).map(leanStr).join(", ")}]`
    case "str":
      return leanStr(v as string)
  }
}

/** A row's arguments as Lean terms: an `unknown` position is the carrier, a number a `JsNum`, a string a `JsString`. */
function argTerm(fn: string, k: number, v: unknown): string {
  if (fn === "nilPair") return "()"
  if ((fn === "numberOr" || fn === "exceedsJsonDepth") && k === 1) return leanNum(v as number)
  if ((fn === "hasKey" || fn === "hasKeyIn" || fn === "getByPath") && k === 1) return leanStr(v as string)
  // A parameter typed `null` / `undefined` is `Unit`; a `string | undefined` one an `Option JsString`.
  if ((fn === "nullParam" || fn === "nullParamFirst" || fn === "undefParam" || fn.startsWith("optUndefParam")) && k === 1) return "()"
  if ((fn === "optCmp" && k === 1) || (fn.startsWith("optUndefParam") && k === 0)) return v === undefined ? "none" : `(some ${leanStr(v as string)})`
  return leanUnknown(v)
}

type Fn = (...args: unknown[]) => unknown

async function extracted(): Promise<{ readonly mod: TsirModule; readonly codes: ReadonlyMap<string, string> }> {
  const { program, outcomes } = await recorded(TSCONFIG)
  const codes = new Map(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`)).map((o) => [o.decl.slice(`v:${REL}#`.length), o.status]))
  return { mod: program.modules.find((m) => m.path === REL) as TsirModule, codes }
}

describe("inspected `unknown` values agree with Node in the real Lean compiler (T-P0-45)", () => {
  it("every row's function is extracted and emitted on the carrier", async () => {
    const { mod, codes } = await extracted()
    for (const fn of Object.keys(RESULTS)) expect(codes.get(fn), fn).toBe("extracted")
    const emitted = moduleText(mod).join("\n")
    expect(emitted).toContain("(value : TsLean.Unknown)")
    expect(emitted).toContain("TsLean.Unknown.typeOf value")
    // A constructor test of the local whose branch reads it is a match on the carrier (T-P0-76); a narrowing through
    // `&&` keeps the extraction.
    expect(emitted).toContain("match value with\n    | .arr value_kind_")
    expect(emitted).toContain("(TsLean.Unknown.asArr xs).getDM")
    expect(emitted).toContain("TsLean.Unknown.getProp current part")
    // `containsValue`'s string branch is the facade search, never the opaque external (T-P0-78).
    expect(emitted).toContain("TsLean.JsString.includes value_kind_")
    expect(emitted).not.toContain("ext_es_String_prototype_includes")
    // Reads narrowed to `null` / `undefined` / a literal string are read from the carrier, never assumed: a match on
    // its constructor under `=== null` / `=== undefined` (T-P0-76), an extraction under a user predicate.
    expect(emitted).toContain("match v with\n    | .null =>")
    expect(emitted).toContain("match v with\n    | .undef =>")
    expect(emitted).toContain("(TsLean.Unknown.asStr v).getDM")
    // A comparison of the carrier (or of an option) with an operand typed `null` / `undefined` is its nil test, never a
    // comparison with `Unit` (review F9).
    expect(emitted).toContain("def nullParam {ε : Type} (v : TsLean.Unknown) (n : Unit) : TsLean.JsResult ε Bool :=\n  do\n    return (TsLean.Unknown.isNull v)")
    expect(emitted).toContain("def undefParam {ε : Type} (v : TsLean.Unknown) (u : Unit) : TsLean.JsResult ε Bool :=\n  do\n    return (!(TsLean.Unknown.isUndef v))")
    expect(emitted).toContain("def optUndefParam {ε : Type} (o : (Option TsLean.JsString)) (u : Unit) : TsLean.JsResult ε Bool :=\n  do\n    return (o).isNone")
    // `k in v` over the carrier is HasProperty, a model failure where the carrier erased the answer (T-P0-77).
    expect(emitted).toContain("Option.getDM (TsLean.Unknown.hasProperty v k) (TsLean.failModel TsLean.ModelError.unsupported)")
    // No translated function takes the DRT wire value (the module's own codecs, indented, do).
    expect(emitted).not.toMatch(/^def [^\n]*\([a-zA-Z]+ : TsLean\.TslValue\)/m)
  })

  it("every row agrees with Node", { timeout: 600000 }, async () => {
    const { mod } = await extracted()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const emitted = moduleText(mod)
    const generic = (fn: string): boolean => emitted.some((l) => l.startsWith(`def ${fn} {ε : Type}`))
    const guards = ROWS.map((row) => {
      const node = (exports[row.fn] as Fn)(...row.args)
      const call = `(${row.fn}${generic(row.fn) ? " (ε := Empty)" : ""} ${row.args.map((a, k) => argTerm(row.fn, k, a)).join(" ")})`
      const head = `-- ${row.fn}(${row.args.map(shownUnknown).join(", ")}) — Node: ${shownUnknown(node)}`
      const ok = `some (.ok v) => v == ${resultTerm(RESULTS[row.fn] as Result, node)}`
      return `${head}\n#guard (match ${call}.run with | ${ok}${row.orModelFailure ? " | some (.error (.model _)) => true" : ""} | _ => false)`
    })
    const text = `${HEADER([mod])}\n${emitted.join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`
    const result = await lean(text, { name: "UnknownInspectionProbe" })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard claiming JavaScript's answer for a class instance is wrong is rejected by the same probe", { timeout: 600000 }, async () => {
    const { mod } = await extracted()
    // `isPlainObject(new Point(1))` is `true` in Node (an object, not null, not an array).
    const wrong = `#guard (match (isPlainObject (ε := Empty) (TsLean.Unknown.other TsLean.UnknownTag.object)).run with | some (.ok v) => v == false | _ => false)`
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${wrong}\n`, { name: "UnknownInspectionControl" })
    expectRejected(result, FALSE_GUARD)
  })
})
