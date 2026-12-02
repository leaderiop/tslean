import { describe, expect, it } from "vitest"
import type { TsirExpr } from "@ts-lean/tsir"
import { BIND_COST, BUILD_COST, ELEMENT_COST, FRAME_COST } from "../src/model-run.ts"
import { AT, add, arrayOf, arrayT, at, body, fails, lambda, letOf, libCall, lit, local, num, objectOf, one, option, outcome, ret, undef } from "./fixtures/mutation-model-run/harness.ts"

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
  ] as const)("Math.pow(%s, %s)", (a, b, expected) => {
    expect(lib("Math.pow", null, lit(a), lit(b))).toBe(`${B} ${expected}`)
  })
  it.each([
    [2, 53, "`2 ** 53`"], [3, 53, "`3 ** 53`"], [2, -1, "`2 ** -1`"], [0.5, 2, `\`${NF} ** 2\``], [2, 0.5, `\`2 ** ${NF}\``], [2 ** 53, 0, "`9007199254740992 ** 0`"],
    [0, 2 ** 53, "`0 ** 9007199254740992`"], [NaN, 0, "`NaN ** 0`"], [2, Infinity, "`2 ** Infinity`"],
  ] as const)("Math.pow(%s, %s) is unsupported", (a, b, what) => {
    expect(lib("Math.pow", null, lit(a), lit(b))).toBe(fails(what, "unsupported", false))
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
  it("String.split refusals", () => {
    expect(lib("String.split", csv, lit(","), lit(0.5))).toBe(fails("`ToUint32(<a non-integral number>)`", "nonIntegral", false))
    expect(lib("String.split", csv, lit(","), lit("x"))).toBe("undecided: a `split` limit that is not a number")
    expect(lib("String.split", csv, lit(5))).toBe("undecided: a `split` separator that is not a string")
    expect(lib("String.split", lit(5), lit(","))).toBe("undecided: `split` on a value that is not a string")
  })
})
