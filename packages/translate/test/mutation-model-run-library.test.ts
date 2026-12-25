import { afterAll, beforeAll, describe, expect, it } from "vitest"
import type { TsirExpr } from "@ts-lean/tsir"
import { BIND_COST, BUILD_COST, ELEMENT_COST, FRAME_COST, LEAN_POW_THRESHOLD, UNIT_COST, reference } from "../src/model-run.ts"
import { AT, REASON, add, arrayOf, arrayT, at, body, fails, lambda, letOf, libCall, lit, local, num, objectOf, one, option, outcome, ret, undef } from "./fixtures/mutation-model-run/harness.ts"

/** T-P2-71: the library rows of the reference run (`src/model-run.ts`): the facade forms of `TsLean.Array`, `Math`,
 * `JsSet`, `JsMap`, `TsLean.Json` and `JsString` (`facade.ts`), with ECMA-262's results, and the depth each charges: a
 * library call is one bind; a callback runs one frame below the call, one `BUILD_COST` (forms that build a list) or
 * `ELEMENT_COST` (forms that stop early or fold) deeper per element; a search or a seed notes the same per element. */

const B = BIND_COST
const NF = "<a non-integral number>"
const nums = (...xs: number[]) => arrayOf(...xs.map((x) => lit(x)))
const lib = (form: string, receiver: TsirExpr | null, ...args: TsirExpr[]) => outcome(libCall(form, receiver, ...args))
const inc = lambda(["x"], add(local("x"), lit(1)))
const gt = (k: number) => lambda(["x"], num("gt", local("x"), lit(k)), { k: "bool" })
/** The depth of a callback that binds once, run on element `i` (0-based) of a form charging `weight` per element. */
const cb = (weight: number, i: number) => B + weight * (i + 1) + FRAME_COST + B

describe("array callbacks", () => {
  const xs = nums(1, 2, 3)
  it.each([
    ["map", lib("Array.map", xs, inc), `${cb(BUILD_COST, 2)} [2, 3, 4]`],
    ["map with an index", lib("Array.map:idx", xs, lambda(["x", "i"], add(local("x"), local("i")))), `${cb(BUILD_COST, 2)} [1, 3, 5]`],
    ["map of []", lib("Array.map", nums(), inc), `${B} []`],
    ["filter", lib("Array.filter", xs, gt(1)), `${cb(BUILD_COST, 2)} [2, 3]`],
    ["filter with an index", lib("Array.filter:idx", xs, lambda(["x", "i"], num("gt", local("i"), lit(0)), { k: "bool" })), `${cb(BUILD_COST, 2)} [2, 3]`],
    ["find", lib("Array.find", xs, gt(1)), `${cb(ELEMENT_COST, 1)} 2`],
    ["find with an index", lib("Array.find:idx", xs, lambda(["x", "i"], num("gt", local("i"), lit(1)), { k: "bool" })), `${cb(ELEMENT_COST, 2)} 3`],
    ["find, no match", lib("Array.find", xs, gt(5)), `${cb(ELEMENT_COST, 2)} undefined`],
    ["some", lib("Array.some", xs, gt(1)), `${cb(ELEMENT_COST, 1)} true`],
    ["some with an index", lib("Array.some:idx", xs, lambda(["x", "i"], num("gt", local("i"), lit(5)), { k: "bool" })), `${cb(ELEMENT_COST, 2)} false`],
    ["some, no match", lib("Array.some", xs, gt(5)), `${cb(ELEMENT_COST, 2)} false`],
    ["every", lib("Array.every", xs, gt(0)), `${cb(ELEMENT_COST, 2)} true`],
    ["every with an index", lib("Array.every:idx", xs, lambda(["x", "i"], num("lt", local("i"), lit(1)), { k: "bool" })), `${cb(ELEMENT_COST, 1)} false`],
    ["every, first fails", lib("Array.every", xs, gt(1)), `${cb(ELEMENT_COST, 0)} false`],
    ["reduce", lib("Array.reduce", xs, lambda(["a", "x"], add(local("a"), local("x"))), lit(0)), `${cb(ELEMENT_COST, 2)} 6`],
    ["reduce with an index", lib("Array.reduce:idx", xs, lambda(["a", "x", "i"], add(local("a"), local("i"))), lit(10)), `${cb(ELEMENT_COST, 2)} 13`],
  ] as const)("%s", (_name, shown, expected) => {
    expect(shown).toBe(expected)
  })
  it("a callback that is not a function, a receiver that is not an array, and an absent optional receiver", () => {
    expect(lib("Array.map", xs, lit(1))).toBe("undecided: the library call `Array.map` with a callback that is not a function value")
    expect(lib("Array.flat", lit(1))).toBe("undecided: the library call `Array.flat` on a value that is not an array")
    expect(lib("Array.map", at({ k: "lit", value: null }, option(arrayT())), local("unread"))).toBe("0 undefined")
    expect(lib("Array.flat", lit(null))).toBe("undecided: the library call `Array.flat` on a value that is not an array")
    expect(outcome(at({ k: "libCall", model: "lib:es/x#y", form: null, receiver: null, args: [] }))).toBe("undecided: the library call `lib:es/x#y` (no facade form)")
    expect(lib("Array.isArray", null, xs)).toBe("undecided: `Array.isArray`")
    // T-P6-18 review: a form with no reference row is undecided (it used to fall through to a `completes` of `undefined`)
    expect(lib("Array.unknownForm", null)).toBe("undecided: the library call `Array.unknownForm` (no reference row)")
  })
})

describe("array forms without callbacks", () => {
  const xs = nums(1, 2, 3, 4)
  it.each([
    ["flat", lib("Array.flat", arrayOf(nums(1, 2), lit(3), nums(4))), "[1, 2, 3, 4]"],
    ["concat", lib("Array.concat", nums(1), nums(2, 3), lit(4)), "[1, 2, 3, 4]"],
    ["slice(1, 3)", lib("Array.slice", xs, lit(1), lit(3)), "[2, 3]"],
    ["slice(-2)", lib("Array.slice", xs, lit(-2)), "[3, 4]"],
    ["slice(-4)", lib("Array.slice", xs, lit(-4)), "[1, 2, 3, 4]"],
    ["slice(-10)", lib("Array.slice", xs, lit(-10)), "[1, 2, 3, 4]"],
    ["slice(1, -1)", lib("Array.slice", xs, lit(1), lit(-1)), "[2, 3]"],
    ["slice(3, 1)", lib("Array.slice", xs, lit(3), lit(1)), "[]"],
    ["slice(2, 2)", lib("Array.slice", xs, lit(2), lit(2)), "[]"],
    ["slice(NaN)", lib("Array.slice", xs, lit(NaN)), "[1, 2, 3, 4]"],
    ["slice(0, Infinity)", lib("Array.slice", xs, lit(0), lit(Infinity)), "[1, 2, 3, 4]"],
    ["slice(-Infinity)", lib("Array.slice", xs, lit(-Infinity)), "[1, 2, 3, 4]"],
    ["slice(Infinity)", lib("Array.slice", xs, lit(Infinity)), "[]"],
    ["slice(0, -Infinity)", lib("Array.slice", xs, lit(0), lit(-Infinity)), "[]"],
    ["slice(2, 10)", lib("Array.slice", xs, lit(2), lit(10)), "[3, 4]"],
    ["slice(4)", lib("Array.slice", xs, lit(4)), "[]"],
    ["slice(3)", lib("Array.slice", xs, lit(3)), "[4]"],
    ["slice()", lib("Array.slice", xs), "[1, 2, 3, 4]"],
    ["at(0)", lib("Array.at", xs, lit(0)), "1"],
    ["at(-1)", lib("Array.at", xs, lit(-1)), "4"],
    ["at(-4)", lib("Array.at", xs, lit(-4)), "1"],
    ["at(4)", lib("Array.at", xs, lit(4)), "undefined"],
    ["at(3)", lib("Array.at", xs, lit(3)), "4"],
    ["at(-5)", lib("Array.at", xs, lit(-5)), "undefined"],
    ["at(NaN)", lib("Array.at", xs, lit(NaN)), "1"],
    ["at(Infinity)", lib("Array.at", xs, lit(Infinity)), "undefined"],
    ["at(-Infinity)", lib("Array.at", xs, lit(-Infinity)), "undefined"],
    ["sort(compare) of []", lib("Array.sort:cmp", nums(), lit(0)), "[]"],
    ["sort(compare) of [7]", lib("Array.sort:cmp", nums(7), lit(0)), "[7]"],
  ] as const)("%s", (_name, shown, expected) => {
    expect(shown).toBe(`${B} ${expected}`)
  })
  it("a non-integral bound or index leaves the model; a bound that is not a number is undecided", () => {
    expect(lib("Array.slice", xs, lit(0.5))).toBe(fails(`\`slice(${NF})\` at ${AT}`, "nonIntegral", false))
    expect(lib("Array.slice", xs, lit(0), lit(0.5))).toBe(fails(`\`slice(${NF})\` at ${AT}`, "nonIntegral", false))
    expect(lib("Array.slice", xs, lit("a"))).toBe("undecided: a slice bound that is not a number")
    expect(lib("Array.at", xs, lit(0.5))).toBe(fails(`\`at(${NF})\` at ${AT}`, "nonIntegral", false))
    expect(lib("Array.at", xs, lit("a"))).toBe("undecided: an `at` index that is not a number")
  })
  it("sort() never reduces; sort(compare) reduces only a list of at most one element", () => {
    expect(lib("Array.sort:default", nums())).toBe(`fails: \`sort()\` at ${AT} (its merge sort is a well-founded recursion that Lean's evaluator does not unfold) leaves the verified model: an operation the model does not support`)
    expect(lib("Array.sort:cmp", nums(2, 1), lit(0))).toBe(`fails: \`sort(compare)\` of 2 elements at ${AT} (its merge sort is a well-founded recursion that Lean's evaluator does not unfold) leaves the verified model: an operation the model does not support`)
  })
})

describe("searches", () => {
  const xs = nums(1, NaN, 3)
  it.each([
    ["includes(NaN) (SameValueZero)", lib("Array.includes:num", xs, lit(NaN)), `${B + 2 * ELEMENT_COST} true`],
    ["indexOf(NaN) (strict equality)", lib("Array.indexOf:num", xs, lit(NaN)), `${B + 3 * ELEMENT_COST} -1`],
    ["includes(3)", lib("Array.includes:num", xs, lit(3)), `${B + 3 * ELEMENT_COST} true`],
    ["indexOf(3)", lib("Array.indexOf:num", xs, lit(3)), `${B + 3 * ELEMENT_COST} 2`],
    ["indexOf(1)", lib("Array.indexOf:num", xs, lit(1)), `${B + ELEMENT_COST} 0`],
    ["includes(5)", lib("Array.includes:num", xs, lit(5)), `${B + 3 * ELEMENT_COST} false`],
    ["indexOf(5)", lib("Array.indexOf:num", xs, lit(5)), `${B + 3 * ELEMENT_COST} -1`],
  ] as const)("%s", (_name, shown, expected) => {
    expect(shown).toBe(expected)
  })
  it("searches only numbers among numbers", () => {
    expect(lib("Array.includes:num", xs, lit("a"))).toBe("undecided: a search for a value that is not a number")
    expect(lib("Array.indexOf:num", arrayOf(lit("a")), lit(1))).toBe("undecided: a search over a list that is not of numbers")
    expect(lib("Array.includes:num", nums(0.5), lit(0.5))).toBe(fails(`\`${NF} === ${NF}\``, "nonIntegral", false))
  })
})

describe("Math", () => {
  it.each([
    ["Math.floor", 5, "5"], ["Math.ceil", -5, "-5"], ["Math.trunc", NaN, "NaN"], ["Math.round", Infinity, "Infinity"],
    ["Math.abs", -3, "3"], ["Math.abs", 3, "3"], ["Math.abs", 0.5, "frac"], ["Math.abs", NaN, "NaN"], ["Math.abs", -Infinity, "Infinity"], ["Math.abs", Infinity, "Infinity"],
    ["Math.sign", -5, "-1"], ["Math.sign", 0, "0"], ["Math.sign", 5, "1"], ["Math.sign", NaN, "NaN"], ["Math.sign", Infinity, "1"], ["Math.sign", -Infinity, "-1"],
  ] as const)("%s(%s)", (form, a, expected) => {
    expect(lib(form, null, lit(a))).toBe(`${B} ${expected}`)
  })
  it.each(["floor", "ceil", "trunc", "round"])("Math.%s of a non-integral number leaves the model", (name) => {
    expect(lib(`Math.${name}`, null, lit(0.5))).toBe(fails(`\`Math.${name}(${NF})\``, "nonIntegral", false))
  })
  it("Math.sign of a non-integral number, and a missing or non-number argument", () => {
    expect(lib("Math.sign", null, lit(0.5))).toBe(fails(`\`Math.sign(${NF})\``, "nonIntegral", false))
    expect(lib("Math.floor", null)).toBe("undecided: `Math.floor` without an argument")
    expect(lib("Math.abs", null, lit("a"))).toBe("undecided: `Math.abs` over a value that is not a number")
  })
  it.each([
    [2, 10, "1024"], [0, 0, "1"], [0, 3, "0"], [0, 60, "0"], [1, 1000, "1"], [-1, 1001, "-1"], [-1, 1000, "1"], [-1, 2, "1"], [-1, 3, "-1"], [-1, 0, "1"],
    [2, 52, "4503599627370496"], [-2, 3, "-8"], [7, 0, "1"],
    // T-P0-62: the exact special-value steps of Number::exponentiate (each checked against Node in `GridNum.lean`).
    [2 ** 53, 0, "1"], [0.5, 0, "1"], [NaN, 0, "1"], [Infinity, 0, "1"], [0, 2 ** 53, "0"], [1, -3, "1"], [-1, -3, "-1"], [-1, -4, "1"], [1, 2 ** 60, "1"],
    [NaN, 2, "NaN"], [2, NaN, "NaN"], [NaN, NaN, "NaN"], [1, NaN, "NaN"], [0, -2, "Infinity"], [0, -4, "Infinity"],
    [2, Infinity, "Infinity"], [-2, Infinity, "Infinity"], [2, -Infinity, "0"], [1, Infinity, "NaN"], [-1, Infinity, "NaN"], [-1, -Infinity, "NaN"], [NaN, Infinity, "NaN"], [NaN, -Infinity, "NaN"], [NaN, 0.5, "NaN"], [0, Infinity, "0"], [0, -Infinity, "Infinity"],
    [Infinity, 2, "Infinity"], [Infinity, -1, "0"], [-Infinity, 3, "-Infinity"], [-Infinity, 2, "Infinity"], [-Infinity, 2 ** 53, "Infinity"], [-Infinity, -3, "0"],
    [Infinity, Infinity, "Infinity"], [-Infinity, Infinity, "Infinity"], [Infinity, -Infinity, "0"], [-Infinity, -Infinity, "0"],
    [1, 0.5, "1"], [-8, 0.5, "NaN"], [-1, 0.5, "NaN"],
  ] as const)("Math.pow(%s, %s)", (a, b, expected) => {
    expect(lib("Math.pow", null, lit(a), lit(b))).toBe(`${B} ${expected}`)
  })
  it.each([
    [2, 53, "`2 ** 53`"], [3, 53, "`3 ** 53`"], [3, 34, "`3 ** 34`"], [2, 1000, "`2 ** 1000`"], [2, 2 ** 53 - 1, "`2 ** 9007199254740991`"], [2 ** 53, 1, "`9007199254740992 ** 1`"], [-(2 ** 53), 2, "`-9007199254740992 ** 2`"],
  ] as const)("Math.pow(%s, %s) is unsupported", (a, b, what) => {
    expect(lib("Math.pow", null, lit(a), lit(b))).toBe(fails(what, "unsupported", false))
  })
  it.each([
    [2, -1, "`2 ** -1`"], [-3, -2, "`-3 ** -2`"], [0.5, 2, `\`${NF} ** 2\``], [0.5, Infinity, `\`${NF} ** Infinity\``], [2, 0.5, `\`2 ** ${NF}\``],
    [0, 0.5, `\`0 ** ${NF}\``], [Infinity, 0.5, `\`Infinity ** ${NF}\``], [-Infinity, 0.5, `\`-Infinity ** ${NF}\``],
  ] as const)("Math.pow(%s, %s) is a fraction or an erased value (nonIntegral)", (a, b, what) => {
    expect(lib("Math.pow", null, lit(a), lit(b))).toBe(fails(what, "nonIntegral", false))
  })
  it.each([[0, -1, "`0 ** -1`"], [0, -3, "`0 ** -3`"]] as const)("Math.pow(%s, %s) depends on the folded zero's sign", (a, b, what) => {
    expect(lib("Math.pow", null, lit(a), lit(b))).toBe(fails(what, "signOfZero", false))
  })
  it.each([
    ["Math.max", [1, 3, 2], "3"], ["Math.min", [1, 3, 2], "1"], ["Math.max", [], "-Infinity"], ["Math.min", [], "Infinity"],
    ["Math.max", [1, NaN], "NaN"], ["Math.min", [NaN, 0.5], "NaN"], ["Math.max", [1, Infinity], "Infinity"], ["Math.max", [Infinity, 1], "Infinity"],
    ["Math.max", [-Infinity, 1], "1"], ["Math.max", [1, -Infinity], "1"], ["Math.min", [1, -Infinity], "-Infinity"], ["Math.min", [-Infinity, 1], "-Infinity"],
    ["Math.min", [Infinity, 1], "1"], ["Math.min", [1, Infinity], "1"], ["Math.max", [2, 2], "2"], ["Math.max", [-Infinity, -Infinity], "-Infinity"],
    ["Math.min", [Infinity, Infinity], "Infinity"], ["Math.max", [-5, -7], "-5"], ["Math.min", [-5, -7], "-7"], ["Math.min", [3, 2, 4], "2"],
  ] as const)("%s(%j)", (form, xs, expected) => {
    expect(lib(form, null, ...xs.map((x) => lit(x)))).toBe(`${B} ${expected}`)
  })
  it("Math.max and Math.min over a non-integral number leave the model; over a non-number they are undecided", () => {
    expect(lib("Math.max", null, lit(1), lit(0.5))).toBe(fails("`Math.max(…)` over a non-integral number", "nonIntegral", false))
    expect(lib("Math.min", null, lit(0.5))).toBe(fails("`Math.min(…)` over a non-integral number", "nonIntegral", false))
    expect(lib("Math.max", null, lit("a"))).toBe("undecided: `Math.max` over a value that is not a number")
  })
})

describe("sets and maps", () => {
  const set = (...items: TsirExpr[]) => libCall("Set.new:array", null, arrayOf(...items))
  it.each([
    ["new Set()", libCall("Set.new", null), "Set[]"],
    ["duplicates", set(lit(1), lit(1), lit(2)), "Set[1, 2]"],
    ["NaN twice (SameValueZero)", set(lit(NaN), lit(NaN)), "Set[NaN]"],
    ["strings", set(lit("a"), lit("a"), lit("b")), 'Set["a", "b"]'],
    ["booleans", set(lit(true), lit(true), lit(false)), "Set[true, false]"],
    ["arrays are not keys", set(arrayOf(lit(1)), arrayOf(lit(1))), "Set[[1], [1]]"],
    ["1 and '1'", set(lit(1), lit("1")), 'Set[1, "1"]'],
    ["'1' and 1", set(lit("1"), lit(1)), 'Set["1", 1]'],
    ["copy", libCall("Set.new:copy", null, set(lit(3))), "Set[3]"],
    ["new Map()", libCall("Map.new", null), "Map[]"],
    ["a repeated key keeps its place and the last value", libCall("Map.new:entries", null, arrayOf(arrayOf(lit(1), lit("a")), arrayOf(lit(2), lit("b")), arrayOf(lit(1), lit("c")))), 'Map[1 => "c", 2 => "b"]'],
    ["map copy", libCall("Map.new:copy", null, libCall("Map.new:entries", null, arrayOf(arrayOf(lit("k"), lit(1))))), 'Map["k" => 1]'],
  ] as const)("%s", (_name, e, expected) => {
    expect(outcome(e)).toMatch(new RegExp(`^\\d+ ${expected.replace(/[[\]]/g, "\\$&")}$`))
  })
  it("seeds charge BUILD_COST per element", () => {
    expect(outcome(set(lit(1), lit(2), lit(3)))).toBe(`${B + 3 * BUILD_COST} Set[1, 2, 3]`)
    expect(outcome(libCall("Map.new:entries", null, arrayOf(arrayOf(lit(1), lit(2)), arrayOf(lit(3), lit(4)))))).toBe(`${B + 2 * BUILD_COST} Map[1 => 2, 3 => 4]`)
  })
  it("has compares keys as JsKey does", () => {
    expect(lib("Set.has", set(lit(1), lit(2)), lit(2))).toMatch(/ true$/)
    expect(lib("Set.has", set(lit(1), lit(2)), lit(3))).toMatch(/ false$/)
    expect(lib("Set.has", set(lit(1)), lit("1"))).toMatch(/ false$/)
    expect(lib("Set.has", set(lit("a")), lit("a"))).toMatch(/ true$/)
    expect(lib("Set.has", set(lit(NaN)), lit(NaN))).toMatch(/ true$/)
    expect(lib("Set.has", set(lit(0.5)), lit(0.5))).toBe(fails(`\`${NF} === ${NF}\``, "nonIntegral", false))
    expect(lib("Set.has", nums(1), lit(1))).toBe("undecided: `has` on a value that is not a set")
  })
  it("a search charges ELEMENT_COST per element it compares, from the chain of its block", () => {
    const lets = [1, 2, 3, 4, 5].map((i) => letOf(`p${i}`, one()))
    const stmts = [letOf("s", set(lit(1), lit(2), lit(3))), ...lets, ret(libCall("Set.has", local("s", { k: "set", elem: { k: "num" } } as never), lit(3)))]
    const base = FRAME_COST + B + 5 * B + B
    expect(body(stmts, { k: "bool" })).toBe(`${base + 3 * ELEMENT_COST} true`)
    const listStmts = [letOf("s", nums(1, 2, 3)), ...lets, ret(libCall("Array.includes:num", local("s", arrayT()), lit(3)))]
    expect(body(listStmts, { k: "bool" })).toBe(`${FRAME_COST + 6 * B + 3 * ELEMENT_COST} true`)
    const idxStmts = [letOf("s", nums(1, 2, 3)), ...lets, ret(libCall("Array.indexOf:num", local("s", arrayT()), lit(3)))]
    expect(body(idxStmts)).toBe(`${FRAME_COST + 6 * B + 3 * ELEMENT_COST} 2`)
  })
  it("a seed of two non-integral numbers leaves the model; sources of the wrong kind are undecided", () => {
    expect(outcome(set(lit(0.5), lit(0.5)))).toBe(fails(`\`${NF} === ${NF}\``, "nonIntegral", false))
    expect(outcome(libCall("Set.new:array", null, lit(5)))).toBe("undecided: `new Set` of a value that is not an array")
    expect(outcome(libCall("Set.new:copy", null, nums(1)))).toBe("undecided: `new Set` of a value that is not a set")
    expect(outcome(libCall("Map.new:copy", null, nums(1)))).toBe("undecided: `new Map` of a value that is not a map")
    expect(outcome(libCall("Map.new:entries", null, lit(5)))).toBe("undecided: `new Map` of a value that is not an array")
    expect(outcome(libCall("Map.new:entries", null, arrayOf(nums(1))))).toBe("undecided: `new Map` of an entry that is not a pair")
    expect(outcome(libCall("Map.new:entries", null, arrayOf(nums(1, 2, 3))))).toBe("undecided: `new Map` of an entry that is not a pair")
    expect(outcome(libCall("Map.new:entries", null, arrayOf(lit(5))))).toBe("undecided: `new Map` of an entry that is not a pair")
  })
})

describe("JSON.stringify", () => {
  it("encodes numbers, strings, booleans, absent values and arrays as TsLean.Json does", () => {
    expect(lib("JSON.stringify", null, arrayOf(lit(1), lit("a\"b"), lit(true), lit(false), lit(null), undef(), lit(NaN), lit(Infinity), lit(-Infinity), lit(-7)))).toBe(`${B + 10 * ELEMENT_COST} [1,"a\\"b",true,false,null,null,null,null,null,-7]`.replace(/^(\d+) (.*)$/, (_m, d, s) => `${d} ${JSON.stringify(s)}`))
    expect(lib("JSON.stringify", null, arrayOf(nums(1, 2)))).toBe(`${B + 3 * ELEMENT_COST} "[[1,2]]"`)
    expect(lib("JSON.stringify", null, lit(3))).toBe(`${B} "3"`)
    expect(lib("JSON.stringify", null, lit(false))).toBe(`${B} "false"`)
    expect(lib("JSON.stringify", null, lit(true))).toBe(`${B} "true"`)
    expect(lib("JSON.stringify", null, lit(null))).toBe(`${B} "null"`)
    expect(lib("JSON.stringify", null, undef())).toBe(`${B} "null"`)
  })
  it("a non-integral number leaves the model; a record is undecided", () => {
    expect(lib("JSON.stringify", null, nums(0.5))).toBe(fails(`\`JSON.stringify\` at ${AT}`, "nonIntegral", false))
    expect(lib("JSON.stringify", null, objectOf({}))).toBe("undecided: `JSON.stringify` of a value that is not a number, string, boolean, null, array or tuple")
  })
})

/** T-P6-209: `TsLean.JsMap.fromEntries` and `ownEntries`. */
describe("Object.fromEntries and Object.entries of a plain object", () => {
  const pairs = (...keys: readonly string[]): TsirExpr => arrayOf(...keys.map((k, i) => arrayOf(lit(k), lit(i))))
  const from = (...keys: readonly string[]): TsirExpr => libCall("Object.fromEntries:record", null, pairs(...keys))
  it("the array-index names come first, ascending as numbers, then the others in the order they were first set", () => {
    const keys = ["b", "10", "a", "9", "01", "4294967294", "4294967295", "0", "-1", "1.5", "", "b"]
    const expected = Object.entries(Object.fromEntries(keys.map((k, i) => [k, i])))
    expect(expected.map(([k]) => k)).toEqual(["0", "9", "10", "4294967294", "b", "a", "01", "4294967295", "-1", "1.5", ""])
    expect(outcome(from(...keys))).toBe(`${B + 12 * BUILD_COST} Map[${expected.map(([k, v]) => `"${k}" => ${v}`).join(", ")}]`)
    expect(outcome(libCall("Object.entries:record", null, from(...keys)))).toBe(`${B + 12 * BUILD_COST} [${expected.map(([k, v]) => `["${k}", ${v}]`).join(", ")}]`)
    expect(outcome(from())).toBe(`${B} Map[]`)
  })
  it("a long key costs its units, in the object and in its entries", () => {
    expect(outcome(from("k".repeat(20)))).toBe(`${B + ELEMENT_COST + 20 * UNIT_COST} Map["${"k".repeat(20)}" => 0]`)
    expect(outcome(libCall("Object.entries:record", null, from("k".repeat(20))))).toBe(`${2 * B + ELEMENT_COST + 20 * UNIT_COST} [["${"k".repeat(20)}", 0]]`)
  })
  it("refusals", () => {
    expect(outcome(libCall("Object.fromEntries:record", null, lit(5)))).toBe("undecided: `Object.fromEntries` of a value that is not an array")
    expect(outcome(libCall("Object.fromEntries:record", null, nums(1)))).toBe("undecided: `Object.fromEntries` of an entry that is not a pair")
    expect(outcome(libCall("Object.fromEntries:record", null, arrayOf(nums(1, 2))))).toBe("undecided: `Object.fromEntries` of an entry whose key is not a string")
    expect(outcome(libCall("Object.entries:record", null, nums(1)))).toBe("undecided: `Object.entries` of a value that is not a plain object")
  })
})

describe("strings", () => {
  const s = lit("abc")
  it.each([
    ["at(0)", lit(0), '"a"'], ["at(-1)", lit(-1), '"c"'], ["at(-3)", lit(-3), '"a"'], ["at(3)", lit(3), "undefined"], ["at(2)", lit(2), '"c"'],
    ["at(-4)", lit(-4), "undefined"], ["at(NaN)", lit(NaN), '"a"'], ["at(Infinity)", lit(Infinity), "undefined"], ["at(-Infinity)", lit(-Infinity), "undefined"],
  ] as const)("'abc'.%s", (_name, i, expected) => {
    expect(lib("String.at", s, i)).toBe(`${B} ${expected}`)
  })
  it("String.at refusals", () => {
    expect(lib("String.at", s, lit(0.5))).toBe(fails(`\`at(${NF})\` at ${AT}`, "nonIntegral", false))
    expect(lib("String.at", s, lit("x"))).toBe("undecided: an `at` index that is not a number")
    expect(lib("String.at", lit(1), lit(0))).toBe("undecided: `at` on a value that is not a string")
  })
  const csv = lit("a,b,c")
  it.each([
    ["split(',')", [lit(",")], '["a", "b", "c"]'],
    ["split(',', 2)", [lit(","), lit(2)], '["a", "b"]'],
    ["split(',', 0)", [lit(","), lit(0)], "[]"],
    ["split()", [], '["a,b,c"]'],
    ["split(undefined, 2)", [undef(), lit(2)], '["a,b,c"]'],
    ["split(',', -1)", [lit(","), lit(-1)], '["a", "b", "c"]'],
    ["split(',', NaN)", [lit(","), lit(NaN)], "[]"],
    ["split(',', Infinity)", [lit(","), lit(Infinity)], "[]"],
    ["split(',', -Infinity)", [lit(","), lit(-Infinity)], "[]"],
    ["split(',', 2 ** 32 + 1)", [lit(","), lit(2 ** 32 + 1)], '["a"]'],
    ["split(',', 2 ** 32)", [lit(","), lit(2 ** 32)], "[]"],
  ] as const)("'a,b,c'.%s", (_name, args, expected) => {
    expect(lib("String.split", csv, ...args)).toBe(`${B} ${expected}`)
  })
  it.each(["trim", "trimStart", "trimEnd"] as const)("String.%s strips what Node strips, at the cost of every unit", (member) => {
    const text = " \t\u00a0\ufeffa b\u3000\n"
    expect(lib(`String.${member}`, lit(text))).toBe(`${B + text.length * UNIT_COST} ${JSON.stringify(text[member]())}`)
    expect(lib(`String.${member}`, lit(5))).toBe(`undecided: \`${member}\` on a value that is not a string`)
  })
  it("String.split refusals", () => {
    expect(lib("String.split", csv, lit(","), lit(0.5))).toBe(fails("`ToUint32(<a non-integral number>)`", "nonIntegral", false))
    expect(lib("String.split", csv, lit(","), lit("x"))).toBe("undecided: a `split` limit that is not a number")
    expect(lib("String.split", csv, lit(5))).toBe("undecided: a `split` separator that is not a string")
    expect(lib("String.split", lit(5), lit(","))).toBe("undecided: `split` on a value that is not a string")
  })
})

/** T-P6-18 review: the global forms' rows of the reference run (`parseIntM`, `parseFloatM`, `stringToNumberM`,
 * `decimalPrefix`, `nonDecimalAll`, and the `isNaN` / `isFinite` / `Boolean` / `String` / `Number` rows) mirror
 * `lean/TsLean/Global.lean`; a drift would give a constant a `completes` verdict whose `rfl` Lean cannot finish. Every
 * guard of the Node-derived grid `scripts/grids/globals.mjs` (the one `lean/TsLean/Tests/GridGlobals.lean` checks Lean
 * against) is replayed through the run: the run's value is the grid's (Node's value, re-derived here for every `ok`
 * row), or the run fails the model with exactly the grid's reason. The depth budget is lifted so the semantics are
 * compared alone (the per-unit charge is pinned by `es-global-functions.test.ts`); the one other margin, a power `10^k`
 * with `k > 256` that Lean's evaluator does not compute, is allowed only on the rows listed in `POW_MARGIN`. */
describe("the global forms over the grid of scripts/grids/globals.mjs", async () => {
  const grid = ((await import(new URL("../../../scripts/grids/globals.mjs", import.meta.url).href)) as { generate(): { guards: string[] } }).generate().guards
  const UNITS = String.raw`\(JsString\.ofUnits #\[([0-9, ]*)\]\)`
  const NUM = String.raw`(\.nan|\.posInf|\.negInf|\.frac|\(\.int \(?-?[0-9]+\)?\))`
  const decode = (body: string): string => (body.trim() === "" ? "" : String.fromCharCode(...body.split(",").map(Number)))
  /** A Lean `JsNum` literal of the grid as the run's `show` writes it. */
  const leanNum = (t: string): string => ({ ".nan": "NaN", ".posInf": "Infinity", ".negInf": "-Infinity", ".frac": "frac" })[t] ?? /-?[0-9]+/.exec(t)![0]
  /** A grid expectation (`some (.ok x)` or `some (.error (.model .r))`) as `show(x)` or `fail:r`. */
  function expectation(t: string): string {
    const failure = /^some \(\.error \(\.model \.(\w+)\)\)$/.exec(t)
    if (failure) return `fail:${failure[1]}`
    const ok = /^some \(\.ok (.+)\)$/.exec(t)!
    const str = new RegExp(`^${UNITS}$`).exec(ok[1]!)
    return str ? JSON.stringify(decode(str[1]!)) : leanNum(ok[1]!)
  }
  /** Node's value in the same vocabulary: a fraction is `frac`, an unsafe integer the model failure. */
  const node = (v: number | string | boolean): string =>
    typeof v !== "number" ? (typeof v === "string" ? JSON.stringify(v) : String(v))
      : Number.isNaN(v) ? "NaN" : v === Infinity ? "Infinity" : v === -Infinity ? "-Infinity" : !Number.isInteger(v) ? "frac"
        : Number.isSafeInteger(v) ? String(v === 0 ? 0 : v) : "fail:unsafeNumber"
  /** The run's outcome in the same vocabulary (a model failure by its reason; anything else verbatim). */
  function run(e: TsirExpr): string {
    const shown = outcome(e)
    const done = /^[0-9]+ (.*)$/.exec(shown)
    if (done) return done[1]!
    for (const [r, text] of Object.entries(REASON)) if (shown.startsWith("fails:") && (shown.endsWith(`: ${text}`) || shown.endsWith(`: ${text} (at ${AT})`))) return `fail:${r}`
    return shown
  }
  const g = (name: string, ...args: TsirExpr[]) => libCall(`globalThis.${name}`, null, ...args)

  interface Row { readonly label: string; readonly e: TsirExpr; readonly expected: string; readonly node: string | null }
  const rows: Row[] = []
  const ok = (expected: string, v: number | string | boolean): string | null => (expected.startsWith("fail:") ? null : node(v))
  for (const line of grid.filter((l) => l.startsWith("#guard"))) {
    let m: RegExpExecArray | null
    if ((m = new RegExp(`^#guard \\(JsNum\\.parseInt ${UNITS} (?:none|\\(some ${NUM}\\)) : JsResult Unit JsNum\\)\\.run = (.+?) -- (.*)$`).exec(line))) {
      const s = decode(m[1]!)
      const r = m[4]!.slice(m[4]!.lastIndexOf(", ") + 2)
      const radix = r === "undefined" ? undefined : Number(r)
      const expected = expectation(m[3]!)
      rows.push({ label: `parseInt(${JSON.stringify(s)}, ${r})`, e: radix === undefined ? g("parseInt", lit(s)) : g("parseInt", lit(s), lit(radix)), expected, node: ok(expected, parseInt(s, radix)) })
    } else if ((m = new RegExp(`^#guard \\(JsNum\\.(parseFloat|ofJsString) ${UNITS} : JsResult Unit JsNum\\)\\.run = (.+?) -- `).exec(line))) {
      const s = decode(m[2]!)
      const float = m[1] === "parseFloat"
      const expected = expectation(m[3]!)
      rows.push({ label: `${float ? "parseFloat" : "Number"}(${JSON.stringify(s)})`, e: g(float ? "parseFloat" : "Number", lit(s)), expected, node: ok(expected, float ? parseFloat(s) : Number(s)) })
    } else if ((m = new RegExp(`^#guard JsString\\.toBool ${UNITS} = (true|false) -- `).exec(line))) {
      const s = decode(m[1]!)
      rows.push({ label: `Boolean(${JSON.stringify(s)})`, e: g("Boolean", lit(s)), expected: m[2]!, node: node(Boolean(s)) })
    } else if ((m = new RegExp(`^#guard \\(JsString\\.ofNum ${NUM} : JsResult Unit JsString\\)\\.run = (.+?) -- (.*)$`).exec(line))) {
      const n = Number(m[3])
      const expected = expectation(m[2]!)
      rows.push({ label: `String(${m[3]})`, e: g("String", lit(n)), expected, node: ok(expected, String(n)) })
    } else if ((m = new RegExp(`^#guard JsNum\\.(toBool|isNaN|isFinite) ${NUM} = (true|false) -- (.*)$`).exec(line))) {
      const n = Number(m[4])
      const f = m[1] === "toBool" ? Boolean : m[1] === "isNaN" ? isNaN : isFinite
      const name = m[1] === "toBool" ? "Boolean" : m[1]!
      rows.push({ label: `${name}(${m[4]})`, e: g(name, lit(n)), expected: m[3]!, node: node(f(n)) })
    } else if ((m = new RegExp(`^#guard JsString\\.ofBool (true|false) = ${UNITS}$`).exec(line))) {
      rows.push({ label: `String(${m[1]})`, e: g("String", lit(m[1] === "true")), expected: JSON.stringify(decode(m[2]!)), node: JSON.stringify(m[1]) })
    } else if ((m = new RegExp(`^#guard JsNum\\.ofBool (true|false) = ${NUM}$`).exec(line))) {
      rows.push({ label: `Number(${m[1]})`, e: g("Number", lit(m[1] === "true")), expected: leanNum(m[2]!), node: m[1] === "true" ? "1" : "0" })
    } else {
      throw new Error(`a grid guard this test does not read: ${line}`)
    }
  }

  /** The decimal `2^-k` exactly, as the grid writes it (its `5^k` digits and a decimal exponent). */
  const pow2Neg = (k: number): string => `${5n ** BigInt(k)}e-${k}`
  /** The strings whose decimal makes the run fail on a power `10^k`, `k > 256`, that the definition would compute (a
   * margin, located TSL-E502), with the grid's value, in grid order: `10^308` and `10^292` for the largest doubles,
   * `10^324` for the subnormal band; then the magnitude boundaries of `ofDecimal`: `1e-330` (magnitude -329, one past
   * the `<= -330` zero bound: `10^330`) and `1e398` / `1e399` (399 and 400, at and inside the `400 <` infinity bound:
   * `10^398`, `10^399`), and the exact `2^-1076` (zero) and `2^-1074` (frac), whose `d` is `10^1076` / `10^1074`. The
   * magnitude bounds themselves (`1e-331` at -330 is zero, `1e400` at 401 an infinity) need no power: a mutation of
   * either bound moves a row into or out of this list. */
  const MARGIN_STRINGS: readonly (readonly [string, string])[] = [
    ["1e308", "fail:unsafeNumber"],
    ["1.7976931348623158e308", "fail:unsafeNumber"],
    ["1e-324", "0"],
    ["2e-324", "fail:unsupported"],
    ["3e-324", "fail:unsupported"],
    ["1e-330", "0"],
    ["1e398", "Infinity"],
    ["1e399", "Infinity"],
    [pow2Neg(1076), "0"],
    [pow2Neg(1074), "frac"],
  ]
  const POW_MARGIN: readonly string[] = ["parseFloat", "Number"].flatMap((f) => MARGIN_STRINGS.map(([s, v]) => `${f}(${JSON.stringify(s)}) = ${v}`))

  const budget = reference.budget
  beforeAll(() => { reference.budget = Number.POSITIVE_INFINITY })
  afterAll(() => { reference.budget = budget })

  it("reads every guard of the grid, and its ok rows are Node's values", () => {
    expect(rows.length).toBe(grid.filter((l) => l.startsWith("#guard")).length)
    expect(rows.length).toBeGreaterThan(1700)
    expect(rows.filter((r) => r.node !== null && r.node !== r.expected).map((r) => `${r.label}: grid ${r.expected}, Node ${r.node}`)).toEqual([])
  })

  it("the run's value is the grid's on every row (or the pinned power margin)", () => {
    const margins: string[] = []
    const wrong: string[] = []
    for (const r of rows) {
      const got = run(r.e)
      if (got === r.expected) continue
      if (got.startsWith("fails:") && got.includes(`past the exponent ${LEAN_POW_THRESHOLD} above which`)) margins.push(`${r.label} = ${r.expected}`)
      else wrong.push(`${r.label}: run ${got}, grid ${r.expected}`)
    }
    expect(wrong).toEqual([])
    expect(margins).toEqual(POW_MARGIN)
  })

  it.each([
    ["Number(\"Infinityx\")", g("Number", lit("Infinityx")), "NaN"],
    ["Number(\"1e\")", g("Number", lit("1e")), "NaN"],
    ["parseFloat(\" 1\")", g("parseFloat", lit(" 1")), "1"],
    ["parseInt(\"0x10\", 16)", g("parseInt", lit("0x10"), lit(16)), "16"],
    ["isNaN(1.5)", g("isNaN", lit(1.5)), "false"],
    ["isNaN(Infinity)", g("isNaN", lit(Infinity)), "false"],
    ["isNaN(-Infinity)", g("isNaN", lit(-Infinity)), "false"],
    ["isFinite(1.5)", g("isFinite", lit(1.5)), "true"],
    ["isFinite(Infinity)", g("isFinite", lit(Infinity)), "false"],
    ["isFinite(-Infinity)", g("isFinite", lit(-Infinity)), "false"],
  ] as const)("%s, named by the review", (_name, e, expected) => {
    expect(run(e)).toBe(expected)
  })

  /* The boundaries of `ofDecimalM` (third review: R28 `2^52 -> 2^53` and R3 `400n < magnitude -> <=` survived), each at
   * the boundary and on each side, through `parseFloat` and `Number` (the grid rows above replay the same strings; these
   * name them). The frac margin `mant < min(rem, d - rem) * 2^52`: `900719925474099.2` has `mant = 2 * 2^52` exactly (not
   * frac); `2000000000000000.3` / `.7` have `mant / min` in `(2^52, 2^53)` (unsupported: R28 makes them frac, and the
   * constant would not elaborate); `900719925474099.4` and `1000000000000000.3` / `.7` have it in `(2^51, 2^52)` (frac).
   * The magnitude `decimalLength(mant) + exp`: `1e-331` (-330) is zero with no power, `1e-330` (-329) needs `10^330`;
   * `1e400` (401) is an infinity with no power, `1e399` (400) needs `10^399`. Node's values: `2000000000000000.2`,
   * `2000000000000000.8`, `900719925474099.2`, `900719925474099.4`, `1000000000000000.2`, `1000000000000000.8`, `0`,
   * `Infinity`; the model fails where it cannot decide that the double misses an integer. */
  it.each([
    ["900719925474099.2", "fail:unsupported"],
    ["2000000000000000.3", "fail:unsupported"],
    ["2000000000000000.7", "fail:unsupported"],
    ["900719925474099.4", "frac"],
    ["1000000000000000.3", "frac"],
    ["1000000000000000.7", "frac"],
    ["1e-332", "0"],
    ["1e-331", "0"],
    ["1e-330", 330],
    ["1e400", "Infinity"],
    ["1e399", 399],
    ["1e398", 398],
  ] as const)("ofDecimal boundary %s", (s, expected) => {
    for (const f of ["parseFloat", "Number"]) {
      const got = run(g(f, lit(s)))
      if (typeof expected === "number") expect(got.startsWith("fails:") && got.includes(`needs the power 10^${expected}, past the exponent ${LEAN_POW_THRESHOLD} above which`), `${f}(${s}): ${got}`).toBe(true)
      else expect(got, `${f}(${s})`).toBe(expected)
    }
  })
})
