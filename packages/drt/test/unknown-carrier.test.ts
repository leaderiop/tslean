import * as fc from "fast-check"
import { describe, expect, it } from "vitest"
import { lean } from "../../translate/test/support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "../../translate/test/support/rejected.ts"
import { isPlainRecord, leanStr, leanUnknown, shownUnknown } from "./unknown-lean.ts"

/* T-P0-45: the `TsLean.Unknown` carrier against Node. Values of every constructor are drawn (a fixed seed, PROTOCOL
 * §11.5) or listed (one per `other` tag: `object` for a `Date`, a `Map` and a class instance, `function`, `symbol`,
 * `bigint`), encoded as carrier terms (`unknown-lean.ts`), and every inspection the front end admits becomes a `#guard`
 * on Node's own answer, elaborated by the real Lean compiler:
 *  - `typeof` (`Unknown.typeOf`), `Array.isArray`, `=== null`, `=== undefined`;
 *  - the narrowing round trips: a value the test narrows to a string, a number, a boolean or an array is extracted
 *    (`asStr` / `asNum` / `asBool` / `asArr`, a match on the constructor) and is Node's value, and only then;
 *  - on an ordinary object and on an array, `Object.keys` / `values` / `hasOwn` (an array's `length` is own), a property
 *    read (`getProp`; a key that is not an own enumerable one is a model failure, never `undefined`), and on an ordinary
 *    object `k in v` (`hasProperty`: an own key or an `Object.prototype` member); on any other value, `keys` and
 *    `hasOwn` are model failures and `in` has no answer;
 *  - on an array, `includes` of primitive needles: Node's answer exactly, except where the carrier erased what decides it
 *    (two fractions), which may only be a model failure.
 * A control asserts a wrong `typeof` and must be rejected by the same probe. */

const SEED = 20261211
const RUNS = 60

class Point {
  readonly x: number
  constructor(x: number) {
    this.x = x
  }
}

/** One value per `other` tag, and the objects the carrier does not look into. */
const OTHERS: readonly unknown[] = [() => 1, Symbol("s"), 5n, new Date(0), new Map([["a", 1]]), new Point(1)]

const KEYS = ["a", "b", "0", "10", "toString", "valueOf", "k"] as const
/** The keys every object is probed with: own ones of the alphabet, `Object.prototype` members, and keys nothing has. */
const PROBES = ["a", "0", "toString", "constructor", "hasOwnProperty", "__proto__", "zz"] as const
// Two distinct fractions (0.5, 0.25): the carrier erases both to one `frac`, so only an undecided answer is sound there.
const NEEDLES: readonly unknown[] = [0, -0, 1, "a", "", null, undefined, true, Number.NaN, 0.5, 0.25]

const leaf: fc.Arbitrary<unknown> = fc.oneof(
  fc.constant(null),
  fc.constant(undefined),
  fc.boolean(),
  fc.integer({ min: -1000, max: 1000 }),
  fc.constantFrom(0.5, 0.25, -0, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 2 ** 60),
  fc.string({ maxLength: 4 }),
  fc.string({ unit: "binary", maxLength: 3 }),
  fc.constantFrom(...OTHERS),
)

const { tree } = fc.letrec<{ tree: unknown }>((tie) => ({
  tree: fc.oneof(
    { depthSize: "small", maxDepth: 3 },
    leaf,
    fc.array(tie("tree"), { maxLength: 3 }),
    fc.dictionary(fc.constantFrom(...KEYS), tie("tree"), { maxKeys: 3, noNullPrototype: true }),
  ),
}))

const LISTED: readonly unknown[] = [null, undefined, true, -0, 0.5, 0.25, Number.NaN, "", "\uD800", [], {}, [0.5], [0.25, 1], [1], [null, [1]], { a: { b: [] } }, { 10: 1, a: 2, 0: 3 }, ...OTHERS]

const VALUES: readonly unknown[] = [...LISTED, ...fc.sample(tree, { seed: SEED, numRuns: RUNS })]

const run = (call: string): string => `TsLean.run (${call})`
const ok = (call: string, expected: string): string => `#guard (match ${run(call)} with | some (.ok r) => r == ${expected} | _ => false)`
const modelFailure = (call: string): string => `#guard (match ${run(call)} with | some (.error (.model _)) => true | _ => false)`

/** Node's SameValueZero has no answer the carrier can give when both sides are fractions (their values are erased). */
const erasedPair = (a: unknown, b: unknown): boolean =>
  typeof a === "number" && typeof b === "number" && !Number.isInteger(a) && !Number.isInteger(b) && Number.isFinite(a) && Number.isFinite(b)

function guardsFor(v: unknown, index: number): string[] {
  const t = leanUnknown(v)
  const lines = [`-- value ${index}: ${shownUnknown(v)}`]
  const typeTag = typeof v
  lines.push(`#guard TsLean.Unknown.typeOf ${t} == TsLean.JsString.ofString "${typeTag}"`)
  lines.push(`#guard TsLean.Unknown.isArray ${t} == ${Array.isArray(v)}`)
  lines.push(`#guard TsLean.Unknown.isNull ${t} == ${v === null}`)
  lines.push(`#guard TsLean.Unknown.isUndef ${t} == ${v === undefined}`)
  // Narrowing round trips: the extractor of a kind succeeds exactly on that kind, and gives back Node's value.
  lines.push(`#guard (TsLean.Unknown.asStr ${t}).isSome == ${typeTag === "string"}`)
  lines.push(`#guard (TsLean.Unknown.asNum ${t}).isSome == ${typeTag === "number"}`)
  lines.push(`#guard (TsLean.Unknown.asBool ${t}).isSome == ${typeTag === "boolean"}`)
  lines.push(`#guard (TsLean.Unknown.asArr ${t}).isSome == ${Array.isArray(v)}`)
  lines.push(`#guard (TsLean.Unknown.asNull ${t}).isSome == ${v === null}`)
  lines.push(`#guard (TsLean.Unknown.asUndef ${t}).isSome == ${v === undefined}`)
  if (typeof v === "string") lines.push(`#guard TsLean.Unknown.asStr ${t} == some ${leanStr(v)}`)
  if (typeof v === "boolean") lines.push(`#guard TsLean.Unknown.asBool ${t} == some ${String(v)}`)
  if (Array.isArray(v)) lines.push(`#guard TsLean.Unknown.asArr ${t} == some [${v.map(leanUnknown).join(", ")}]`)
  if (isPlainRecord(v) || Array.isArray(v)) {
    // An ordinary object or an array: its own enumerable keys and values in Node's order, `hasOwn` (an array's `length`
    // included), and a read of an own enumerable key; `in` is answered on an ordinary object only.
    const record = v as Record<string, unknown>
    const keys = Object.keys(record)
    lines.push(ok(`TsLean.Unknown.keys (ε := Unit) ${t}`, `[${keys.map(leanStr).join(", ")}]`))
    lines.push(ok(`TsLean.Unknown.values (ε := Unit) ${t}`, `[${Object.values(record).map(leanUnknown).join(", ")}]`))
    for (const k of [...PROBES, "length", "1"]) {
      lines.push(ok(`TsLean.Unknown.hasOwn (ε := Unit) ${t} ${leanStr(k)}`, String(Object.hasOwn(record, k))))
      lines.push(`#guard TsLean.Unknown.hasProperty ${t} ${leanStr(k)} == ${Array.isArray(v) ? "none" : `some ${k in record}`}`)
      if (keys.includes(k)) lines.push(ok(`TsLean.Unknown.getProp (ε := Unit) ${t} ${leanStr(k)}`, leanUnknown(record[k])))
      else lines.push(modelFailure(`TsLean.Unknown.getProp (ε := Unit) ${t} ${leanStr(k)}`))
    }
  } else {
    // A primitive, or an object the carrier does not look into: no own keys are modelled.
    lines.push(modelFailure(`TsLean.Unknown.keys (ε := Unit) ${t}`))
    lines.push(modelFailure(`TsLean.Unknown.hasOwn (ε := Unit) ${t} ${leanStr("a")}`))
    lines.push(`#guard TsLean.Unknown.hasProperty ${t} ${leanStr("a")} == none`)
  }
  if (Array.isArray(v)) {
    for (const needle of [...NEEDLES, ...v.filter((e) => typeof e !== "object" && typeof e !== "function")]) {
      // The receiver the checker narrowed to an array is its element list (`asArr`), as the translator emits it.
      const call = `TsLean.Unknown.includes (ε := Unit) [${v.map(leanUnknown).join(", ")}] ${leanUnknown(needle)}`
      const answer = String(v.includes(needle))
      if (v.some((e) => erasedPair(e, needle))) lines.push(`#guard (match ${run(call)} with | some (.ok r) => r == ${answer} | some (.error (.model _)) => true | _ => false)`)
      else lines.push(ok(call, answer))
    }
  }
  return lines
}

describe("the `unknown` carrier agrees with Node (T-P0-45)", () => {
  it("draws every constructor and every `other` tag", () => {
    const kinds = new Set(VALUES.map((v) => (v === null ? "null" : Array.isArray(v) ? "array" : isPlainRecord(v) ? "record" : typeof v)))
    for (const kind of ["null", "undefined", "boolean", "number", "string", "array", "record", "object", "function", "symbol", "bigint"]) expect(kinds, kind).toContain(kind)
  })

  it("every inspection of every value is Node's answer, in the real Lean compiler", { timeout: 600000 }, async () => {
    const guards = VALUES.flatMap((v, i) => guardsFor(v, i))
    const result = await lean(`import TsLean\nimport TsLean.Value\n\n${guards.join("\n")}\n`, { name: "UnknownCarrierProbe" })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a wrong `typeof` is rejected by the same probe", { timeout: 600000 }, async () => {
    const result = await lean(`import TsLean\nimport TsLean.Value\n\n#guard TsLean.Unknown.typeOf TsLean.Unknown.null == TsLean.JsString.ofString "null"\n`, { name: "UnknownCarrierControl" })
    expectRejected(result, FALSE_GUARD)
  })
})
