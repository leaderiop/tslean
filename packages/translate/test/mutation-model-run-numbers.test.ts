import { describe, expect, it } from "vitest"
import { BIND_COST, BUILD_COST } from "../src/model-run.ts"
import { AT, arrayOf, big, eqOf, fails, field, lit, not, NULLT, num, objectOf, outcome, at, STR, undef, libCall } from "./fixtures/mutation-model-run/harness.ts"

/** T-P2-71: the numeric rows of the reference run (`src/model-run.ts`), each checked against `lean/TsLean/Num.lean`'s
 * table (EL-COMP-006) as the header of `model-run.ts` states it: an `int` is exact while it stays safe, a `frac` is a
 * non-integral number whose value is erased (an operation that needs it fails `nonIntegral`), `NaN` and the infinities
 * follow ECMA-262, and a division by zero whose sign would depend on a folded `-0` fails `signOfZero`. Each `num` node is
 * one bind, so a completed row runs at depth `BIND_COST`. A failure names the operation and the node (`at 3:7`). */

const B = BIND_COST
const MAX = 2 ** 53 - 1
const FRAC = 0.5
const INF = Infinity
const NF = "<a non-integral number>"
/** `numberOf` reads `NaN`/`Infinity` from the literal value; `null` at type `number` is `NaN` too. */
const n = (v: number) => lit(v)

describe("arithmetic rows", () => {
  const rows: readonly [string, number, number, string][] = [
    ["add", 1, 2, `${B} 3`],
    ["add", NaN, 1, `${B} NaN`],
    ["add", 1, NaN, `${B} NaN`],
    ["add", INF, -INF, `${B} NaN`],
    ["add", -INF, INF, `${B} NaN`],
    ["add", INF, 1, `${B} Infinity`],
    ["add", 1, INF, `${B} Infinity`],
    ["add", -INF, 1, `${B} -Infinity`],
    ["add", 1, -INF, `${B} -Infinity`],
    ["add", FRAC, INF, `${B} Infinity`],
    ["add", MAX, 1, fails("`9007199254740991 + 1`", "unsafeNumber")],
    ["add", FRAC, 1, fails(`\`${NF} + 1\``, "nonIntegral")],
    ["sub", 5, 3, `${B} 2`],
    ["sub", INF, INF, `${B} NaN`],
    ["sub", 1, -INF, `${B} Infinity`],
    ["sub", 1, NaN, `${B} NaN`],
    ["sub", FRAC, 1, fails(`\`${NF} - 1\``, "nonIntegral")],
    ["sub", 1, FRAC, fails(`\`1 - ${NF}\``, "nonIntegral")],
    ["sub", -MAX, 1, fails("`-9007199254740991 - 1`", "unsafeNumber")],
    ["mul", 3, 4, `${B} 12`],
    ["mul", NaN, 0, `${B} NaN`],
    ["mul", 0, NaN, `${B} NaN`],
    ["mul", 2 ** 30, 2 ** 30, fails("`1073741824 * 1073741824`", "unsafeNumber")],
    ["mul", 0, INF, `${B} NaN`],
    ["mul", INF, 0, `${B} NaN`],
    ["mul", 2, INF, `${B} Infinity`],
    ["mul", -2, INF, `${B} -Infinity`],
    ["mul", INF, -2, `${B} -Infinity`],
    ["mul", -INF, -2, `${B} Infinity`],
    ["mul", -INF, 2, `${B} -Infinity`],
    ["mul", INF, -INF, `${B} -Infinity`],
    ["mul", -INF, -INF, `${B} Infinity`],
    ["mul", INF, INF, `${B} Infinity`],
    ["mul", FRAC, 0, `${B} 0`],
    ["mul", 0, FRAC, `${B} 0`],
    ["mul", FRAC, 2, fails(`\`${NF} * 2\``, "nonIntegral")],
    ["mul", 2, FRAC, fails(`\`2 * ${NF}\``, "nonIntegral")],
    ["mul", FRAC, FRAC, fails(`\`${NF} * ${NF}\``, "nonIntegral")],
    ["mul", INF, FRAC, fails(`\`Infinity * ${NF}\``, "nonIntegral")],
    ["mul", FRAC, -INF, fails(`\`${NF} * -Infinity\``, "nonIntegral")],
    ["div", 6, 3, `${B} 2`],
    ["div", 1, 2, `${B} frac`],
    ["div", 0, 0, `${B} NaN`],
    ["div", 1, 0, fails("`1 / 0`", "signOfZero")],
    ["div", 2 ** 53, 1, fails("`9007199254740992 / 1`", "unsafeNumber")],
    ["div", 1, 2 ** 53, fails("`1 / 9007199254740992`", "unsafeNumber")],
    ["div", NaN, 1, `${B} NaN`],
    ["div", 1, NaN, `${B} NaN`],
    ["div", INF, -INF, `${B} NaN`],
    ["div", INF, 2, `${B} Infinity`],
    ["div", INF, -2, `${B} -Infinity`],
    ["div", -INF, 2, `${B} -Infinity`],
    ["div", -INF, -2, `${B} Infinity`],
    ["div", INF, 0, fails("`Infinity / 0`", "signOfZero")],
    ["div", 2, INF, `${B} 0`],
    ["div", 2, -INF, `${B} 0`],
    ["div", FRAC, 2, fails(`\`${NF} / 2\``, "nonIntegral")],
    ["div", 2, FRAC, fails(`\`2 / ${NF}\``, "nonIntegral")],
    ["div", INF, FRAC, fails(`\`Infinity / ${NF}\``, "nonIntegral")],
    ["floorDiv", 7, 2, `${B} 3`],
    ["floorDiv", -7, 2, `${B} -4`],
    ["floorDiv", 7, -2, `${B} -4`],
    ["floorDiv", -7, -2, `${B} 3`],
    ["floorDiv", 6, -2, `${B} -3`],
    ["floorDiv", -6, 2, `${B} -3`],
    ["floorDiv", 0, -5, `${B} 0`],
    ["floorDiv", 0, 0, `${B} NaN`],
    ["floorDiv", 1, 0, fails("`Math.floor(1 / 0)`", "signOfZero")],
    ["floorDiv", 2 ** 53, 2, fails("`Math.floor(9007199254740992 / 2)`", "unsafeNumber")],
    ["floorDiv", INF, 2, `${B} Infinity`],
    ["floorDiv", FRAC, 2, fails(`\`Math.floor(${NF} / 2)\``, "nonIntegral")],
    ["mod", 7, 3, `${B} 1`],
    ["mod", -7, 3, `${B} -1`],
    ["mod", 7, 0, `${B} NaN`],
    ["mod", NaN, 1, `${B} NaN`],
    ["mod", 1, NaN, `${B} NaN`],
    ["mod", INF, 2, `${B} NaN`],
    ["mod", -INF, 2, `${B} NaN`],
    ["mod", 5, INF, `${B} 5`],
    ["mod", 5, -INF, `${B} 5`],
    ["mod", FRAC, 2, fails(`\`${NF} % 2\``, "nonIntegral")],
    ["mod", 2, FRAC, fails(`\`2 % ${NF}\``, "nonIntegral")],
    ["mod", FRAC, INF, fails(`\`${NF} % Infinity\``, "nonIntegral")],
  ]
  it.each(rows)("%s(%s, %s)", (op, a, b, expected) => {
    expect(outcome(num(op, n(a), n(b)))).toBe(expected)
  })

  it.each([
    [3, `${B} -3`],
    [FRAC, `${B} frac`],
    [NaN, `${B} NaN`],
    [INF, `${B} -Infinity`],
    [-INF, `${B} Infinity`],
  ] as const)("neg(%s)", (a, expected) => {
    expect(outcome(num("neg", n(a)))).toBe(expected)
  })

  it("a `null` literal at type number is NaN; at another type it is `null`", () => {
    expect(outcome(num("add", lit(null, { k: "num" }), n(1)))).toBe(`${B} NaN`)
    expect(outcome(lit(null, NULLT))).toBe("0 null")
  })

  it("an operand that is not a number leaves the run undecided", () => {
    expect(outcome(num("add", lit("a"), n(1)))).toBe("undecided: the `add` operation on a value that is not a number")
  })
})

describe("comparison rows", () => {
  const rows: readonly [string, number, number, string][] = [
    ["lt", 1, 2, "true"], ["lt", 2, 1, "false"], ["lt", 2, 2, "false"], ["le", 2, 2, "true"], ["le", 3, 2, "false"],
    ["gt", 2, 1, "true"], ["gt", 1, 2, "false"], ["ge", 2, 2, "true"], ["ge", 1, 2, "false"],
    ["lt", NaN, 1, "false"], ["lt", 1, NaN, "false"], ["le", NaN, NaN, "false"], ["ge", NaN, 1, "false"],
    ["lt", FRAC, INF, "true"], ["lt", FRAC, -INF, "false"], ["lt", INF, FRAC, "false"], ["lt", -INF, FRAC, "true"],
    ["le", FRAC, INF, "true"], ["le", -INF, FRAC, "true"], ["gt", FRAC, -INF, "true"], ["gt", INF, FRAC, "true"],
    ["lt", -INF, -INF, "false"], ["le", -INF, -INF, "true"], ["lt", -INF, 1, "true"], ["le", -INF, 1, "true"],
    ["lt", INF, INF, "false"], ["le", INF, INF, "true"], ["le", INF, 1, "false"], ["lt", INF, 1, "false"],
    ["lt", 1, INF, "true"], ["le", 1, INF, "true"], ["lt", 1, -INF, "false"], ["le", 1, -INF, "false"],
    ["gt", INF, 1, "true"], ["ge", -INF, 1, "false"], ["gt", 1, -INF, "true"], ["ge", INF, INF, "true"],
    ["eq", 1, 1, "true"], ["eq", 1, 2, "false"], ["eq", NaN, NaN, "false"], ["eq", NaN, 1, "false"], ["eq", 1, NaN, "false"],
    ["eq", FRAC, 1, "false"], ["eq", 1, FRAC, "false"], ["eq", INF, INF, "true"], ["eq", INF, -INF, "false"],
    ["eq", INF, 1, "false"], ["eq", 1, INF, "false"], ["eq", -INF, -INF, "true"],
    ["ne", NaN, NaN, "true"], ["ne", 1, 1, "false"], ["ne", 1, 2, "true"],
  ]
  it.each(rows)("%s(%s, %s)", (op, a, b, expected) => {
    expect(outcome(num(op, n(a), n(b)))).toBe(`${B} ${expected}`)
  })

  it("an order or equality of a non-integral number with a finite number leaves the model, naming the operator", () => {
    expect(outcome(num("lt", n(FRAC), n(1)))).toBe(fails(`\`${NF} < 1\``, "nonIntegral"))
    expect(outcome(num("le", n(1), n(FRAC)))).toBe(fails(`\`1 <= ${NF}\``, "nonIntegral"))
    expect(outcome(num("gt", n(FRAC), n(1)))).toBe(fails(`\`${NF} > 1\``, "nonIntegral"))
    expect(outcome(num("ge", n(1), n(FRAC)))).toBe(fails(`\`1 >= ${NF}\``, "nonIntegral"))
    expect(outcome(num("eq", n(FRAC), n(FRAC)))).toBe(fails(`\`${NF} === ${NF}\``, "nonIntegral"))
    expect(outcome(num("lt", n(FRAC), n(FRAC)))).toBe(fails(`\`${NF} < ${NF}\``, "nonIntegral"))
  })
})

describe("`===` (the eq node) over every kind of value", () => {
  const set = (...xs: number[]) => libCall("Set.new:array", null, arrayOf(...xs.map((x) => lit(x))))
  const map = (...es: [number, string][]) => libCall("Map.new:entries", null, arrayOf(...es.map(([k, v]) => arrayOf(lit(k), lit(v)))))
  const rows: readonly [string, ReturnType<typeof lit>, ReturnType<typeof lit>, boolean][] = [
    ["equal strings", lit("a"), lit("a"), true],
    ["different strings", lit("a"), lit("b"), false],
    ["a number and a string", lit(1), lit("1"), false],
    ["a string and a number", lit("1"), lit(1), false],
    ["null and null", lit(null), lit(null), true],
    ["undefined and null", undef(), lit(null), false],
    ["true and true", lit(true), lit(true), true],
    ["true and false", lit(true), lit(false), false],
    ["equal arrays", arrayOf(lit(1), lit(2)), arrayOf(lit(1), lit(2)), true],
    ["arrays differing in an element", arrayOf(lit(1), lit(2)), arrayOf(lit(1), lit(3)), false],
    ["arrays differing in length", arrayOf(lit(1)), arrayOf(lit(1), lit(2)), false],
    ["arrays differing in length (shorter right)", arrayOf(lit(1), lit(2)), arrayOf(lit(1)), false],
    ["nested non-integral numbers (Lean's derived ==)", arrayOf(lit(FRAC)), arrayOf(lit(FRAC)), true],
    ["nested NaN (Lean's derived ==)", arrayOf(lit(NaN)), arrayOf(lit(NaN)), true],
    ["a nested int and a nested frac", arrayOf(lit(1)), arrayOf(lit(FRAC)), false],
    ["nested ints that differ", arrayOf(lit(1)), arrayOf(lit(2)), false],
    ["nested infinities", arrayOf(lit(INF)), arrayOf(lit(-INF)), false],
    ["equal records", objectOf({ a: lit(1), b: lit("x") }), objectOf({ b: lit("x"), a: lit(1) }), true],
    ["records differing in a value", objectOf({ a: lit(1) }), objectOf({ a: lit(2) }), false],
    ["a record with a field more", objectOf({ a: lit(1) }), objectOf({ a: lit(1), b: lit(2) }), false],
    ["a record with a field less", objectOf({ a: lit(1), b: lit(2) }), objectOf({ a: lit(1) }), false],
    ["records with other names", objectOf({ a: lit(1) }), objectOf({ b: lit(1) }), false],
    ["equal sets", set(1, 2), set(1, 2), true],
    ["sets in another order", set(1, 2), set(2, 1), false],
    ["sets of other sizes", set(1), set(1, 2), false],
    ["sets of other members", set(1), set(2), false],
    ["equal maps", map([1, "a"]), map([1, "a"]), true],
    ["maps differing in a value", map([1, "a"]), map([1, "b"]), false],
    ["maps differing in a key", map([1, "a"]), map([2, "a"]), false],
    ["maps of other sizes", map([1, "a"]), map([1, "a"], [2, "b"]), false],
    ["equal bigints", big("1"), big("1"), true],
    ["different bigints", big("1"), big("2"), false],
    ["an array and a record", arrayOf(), objectOf({}), false],
    ["a record and an array", objectOf({}), arrayOf(), false],
    ["an array and a set", arrayOf(lit(1)), set(1), false],
    ["a set and an array", set(1), arrayOf(lit(1)), false],
    ["a set and a map", set(), map(), false],
    ["a map and a set", map(), set(), false],
    ["a bigint and an array", big("1"), arrayOf(), false],
    ["an array and null", arrayOf(), lit(null), false],
    ["null and an array", lit(null), arrayOf(), false],
  ]
  it.each(rows)("%s", (_name, l, r, same) => {
    const shown = outcome(eqOf(l, r))
    expect(shown.endsWith(` ${same}`), shown).toBe(true)
    expect(outcome(eqOf(l, r, true)).endsWith(` ${!same}`)).toBe(true)
  })

  it("two numbers bind once (JsNum.strictEq); other values compare without a bind", () => {
    expect(outcome(eqOf(lit(1), lit(1)))).toBe(`${B} true`)
    expect(outcome(eqOf(lit("a"), lit("a")))).toBe("0 true")
    expect(outcome(eqOf(lit(1), lit("a")))).toBe("0 false")
  })

  it("two non-integral numbers at the top level leave the model, located at the eq node", () => {
    expect(outcome(eqOf(lit(FRAC), lit(FRAC)))).toBe(fails(`\`${NF} === ${NF}\``, "nonIntegral"))
  })
})

describe("ToBoolean (the not node)", () => {
  it.each([
    [lit(0), true], [lit(NaN), true], [lit(1), false], [lit(-1), false], [lit(FRAC), false], [lit(INF), false],
    [lit(""), true], [lit("a"), false], [lit(null), true], [undef(), true], [lit(false), true], [lit(true), false],
    [big("0"), true], [big("3"), false], [arrayOf(), false], [objectOf({}), false],
  ] as const)("!%#", (v, expected) => {
    expect(outcome(not(v))).toBe(`0 ${expected}`)
  })
})

describe("string concatenation", () => {
  const concat = (...parts: ReturnType<typeof lit>[]) => at({ k: "strConcat", parts }, STR)
  it("converts each part as ECMA-262 ToString does; a number part is one bind", () => {
    expect(outcome(concat(lit("a"), lit(true), lit(false), undef(), lit(null), big("5")))).toBe('0 "atruefalseundefinednull5"')
    expect(outcome(concat(lit("n="), lit(42)))).toBe(`${B} "n=42"`)
    expect(outcome(concat(lit(NaN), lit(INF), lit(-INF), lit(-3)))).toBe(`${4 * B} "NaNInfinity-Infinity-3"`)
  })
  it("a non-integral or unsafe number part leaves the model; an object part is undecided", () => {
    expect(outcome(concat(lit("x"), lit(FRAC)))).toBe(fails(`converting ${NF} to a string at ${AT}`, "nonIntegral", false))
    expect(outcome(concat(lit(2 ** 60)))).toBe(fails(`converting 1152921504606846976 to a string at ${AT}`, "unsafeNumber", false))
    expect(outcome(concat(lit("x"), arrayOf()))).toBe("undecided: a string concatenation of an object")
  })
})

describe("show, the test spelling of a value", () => {
  it("spells every kind", () => {
    expect(outcome(big("12"))).toBe("0 12n")
    expect(outcome(objectOf({ a: lit(1), b: lit("s") }))).toBe('0 {a: 1, b: "s"}')
    expect(outcome(objectOf({}))).toBe("0 {}")
    expect(outcome(libCall("Map.new:entries", null, arrayOf(arrayOf(lit(1), lit("a")), arrayOf(lit(2), lit("b")))))).toBe(`${B + 2 * BUILD_COST} Map[1 => "a", 2 => "b"]`)
    expect(outcome(field(objectOf({ a: lit(null) }), "a", NULLT))).toBe("0 null")
    expect(outcome(lit(FRAC))).toBe("0 frac")
  })
})
