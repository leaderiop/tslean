import { describe, expect, it } from "vitest"
import type { TsirConst, TsirExpr, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { BIND_COST, BUILD_COST, ELEMENT_COST, FRAME_COST, UNIT_COST, checkConstant } from "../src/model-run.ts"
import { indexProgram } from "../src/program.ts"
import {
  AT, NULLT, NUM, PATH, STR, UNDEF, add, arrayOf, arrayT, at, big, body, call, cond, constOf, field, fails, fnOf, global, index, lambda, letOf, libCall,
  lit, local, logic, not, objectOf, one, option, outcome, ret, spreadItems, stmt, typeTest, undef,
} from "./fixtures/mutation-model-run/harness.ts"
import { moduleOf } from "./support/translate-one.ts"

/** T-P2-71: the expression forms of the reference run (`src/model-run.ts`) other than the numeric rows: short-circuit
 * forms and the binds they charge whichever branch runs, member and index reads with the narrowing `getDM` makes,
 * records and spreads, type tests, assumed casts, reads of locals, constants and functions, and calls. Values follow
 * ECMA-262; a depth is the chain of binds the emission holds (`BIND_COST` per bind, `FRAME_COST` per call). */

const B = BIND_COST
const T = { k: "ref", decl: "t:input.ts#T" } as const
const typeT = { k: "record", id: "t:input.ts#T", name: "T", fields: [{ name: "a", type: NUM, optional: false }], exact: true } as unknown as TsirTypeDecl

describe("short-circuit forms charge the bind of a branch that binds, taken or not", () => {
  it.each([
    ["true && (0 + 1)", logic("and", lit(true), one()), `${2 * B} 1`],
    ["true && 1", logic("and", lit(true), lit(1)), `${B} 1`],
    ["false && (0 + 1)", logic("and", lit(false), one()), `${B} false`],
    ["false && 1", logic("and", lit(false), lit(1)), "0 false"],
    ["false && !(0 + 1)", logic("and", lit(false), not(one())), `${B} false`],
    ["false && !1", logic("and", lit(false), not(lit(1))), "0 false"],
    ["false && K.a (a read)", logic("and", lit(false), field(global("K"), "a")), "0 false"],
    ["false && {a: 1}.a", logic("and", lit(false), field(arrayOf(), "a")), `${B} false`],
    ["false && undefined", logic("and", lit(false), undef()), "0 false"],
    ["false && x (a local)", logic("and", lit(false), local("x")), "0 false"],
    ["0 || 'x'", logic("or", lit(0), lit("x")), `${B} "x"`],
    ["1 || (0 + 1)", logic("or", lit(1), one()), `${B} 1`],
    ["null ?? 2", logic("nullish", lit(null), lit(2)), `${B} 2`],
    ["undefined ?? 2", logic("nullish", undef(), lit(2)), `${B} 2`],
    ["1 ?? (0 + 1)", logic("nullish", lit(1), one()), `${B} 1`],
    ["0 ?? (0 + 1)", logic("nullish", lit(0), one()), `${B} 0`],
    ["(true && (0 + 1)) + 0", add(logic("and", lit(true), one()), lit(0)), `${2 * B} 1`],
    ["(true && 1) + 0", add(logic("and", lit(true), lit(1)), lit(0)), `${B} 1`],
    ["true ? 0 + 1 : 2", cond(lit(true), one(), lit(2)), `${2 * B} 1`],
    ["false ? 0 + 1 : 2", cond(lit(false), one(), lit(2)), `${B} 2`],
    ["true ? 1 : 2", cond(lit(true), lit(1), lit(2)), `${B} 1`],
    ["false ? 1 : 0 + 1", cond(lit(false), lit(1), one()), `${2 * B} 1`],
    ["(true ? 0 + 1 : 0 + 1) + 0", add(cond(lit(true), one(), one()), lit(0)), `${2 * B} 1`],
    ["(false ? 0 + 1 : 2) + 0", add(cond(lit(false), one(), lit(2)), lit(0)), `${2 * B} 2`],
    ["('' ? 1 : 2)", cond(lit(""), lit(1), lit(2)), `${B} 2`],
  ] as const)("%s", (_name, e, expected) => {
    expect(outcome(e, { constants: [constOf("K", objectOf({ a: lit(1) }))] })).toBe(expected)
  })
})

describe("member reads", () => {
  it("reads a field, the length of an array or a string, and a record's own `length`", () => {
    expect(outcome(field(objectOf({ a: lit(1) }), "a"))).toBe("0 1")
    expect(outcome(field(arrayOf(lit(1), lit(2)), "length"))).toBe("0 2")
    expect(outcome(field(lit("abc"), "length"))).toBe("0 3")
    expect(outcome(field(objectOf({ length: lit(7) }), "length"))).toBe("0 7")
    expect(outcome(field(arrayOf(lit(1)), "size"))).toBe("undecided: the member `.size` of a value that is not a record")
    expect(outcome(field(lit(5), "length"))).toBe("undecided: the member `.length` of a value that is not a record")
  })
  it("an absent object is `undefined` through `?.` or an option type, and leaves the model otherwise", () => {
    expect(outcome(field(lit(null), "x", NUM, true))).toBe("0 undefined")
    expect(outcome(field(at({ k: "lit", value: null }, option(T)), "x"))).toBe("0 undefined")
    expect(outcome(field(lit(null), "x"))).toBe(fails(`reading \`.x\` of an absent value at ${AT}`, "unsupported", false))
  })
  it("an absent field is `undefined` at an optional type and leaves the model at a value type", () => {
    expect(outcome(field(objectOf({ a: lit(1) }), "b"))).toBe(fails(`reading the absent field \`.b\` at ${AT}`, "unsupported", false))
    expect(outcome(field(objectOf({ a: lit(1) }), "b", option(NUM)))).toBe("0 undefined")
    expect(outcome(field(objectOf({ a: lit(1) }), "b", UNDEF))).toBe("0 undefined")
    expect(outcome(field(objectOf({ a: lit(1) }), "b", NULLT))).toBe("0 undefined")
  })
})

describe("index reads", () => {
  const xs = arrayOf(lit(10), lit(20))
  const OUT = fails(`the index read at ${AT} is out of range, where its type has no \`undefined\``, "unsupported", false)
  it.each([
    ["xs[1]", index(xs, lit(1)), "0 20"],
    ["xs[0]", index(xs, lit(0)), "0 10"],
    ["xs[2] at an option", index(xs, lit(2), option(NUM)), "0 undefined"],
    ["xs[2] at undefined", index(xs, lit(2), UNDEF), "0 undefined"],
    ["xs[2]", index(xs, lit(2)), OUT],
    ["xs[-1]", index(xs, lit(-1)), OUT],
    ["xs[0.5]", index(xs, lit(0.5)), OUT],
    ["xs['0']", index(xs, lit("0")), OUT],
    ["'abc'[1]", index(lit("abc"), lit(1), STR), '0 "b"'],
    ["'abc'[0]", index(lit("abc"), lit(0), STR), '0 "a"'],
    ["'abc'[3]", index(lit("abc"), lit(3), STR), OUT],
    ["'abc'[-1]", index(lit("abc"), lit(-1), STR), OUT],
    ["'abc'[NaN]", index(lit("abc"), lit(NaN), STR), OUT],
    ["'abc'[3] at an option", index(lit("abc"), lit(3), option(STR)), "0 undefined"],
    ["{k: 1}['k']", index(objectOf({ k: lit(1) }), lit("k")), "0 1"],
    ["{k: 1}['j'] at an option", index(objectOf({ k: lit(1) }), lit("j"), option(NUM)), "0 undefined"],
    ["{k: 1}[1]", index(objectOf({ k: lit(1) }), lit(1)), "undecided: an index read of a value that is neither an array, a string nor a record"],
    ["5[0]", index(lit(5), lit(0)), "undecided: an index read of a value that is neither an array, a string nor a record"],
    ["absent?.[i]", index(at({ k: "lit", value: null }, option(arrayT())), local("unread")), "0 undefined"],
    ["null[0]", index(lit(null), lit(0)), "undecided: an index read of a value that is neither an array, a string nor a record"],
  ] as const)("%s", (_name, e, expected) => {
    expect(outcome(e)).toBe(expected)
  })
  it("the narrowing of an out-of-range read is one bind, after the operands", () => {
    expect(body([ret(index(xs, lit(5), option(NUM)))], option(NUM))).toBe(`${FRAME_COST} undefined`)
  })
})

describe("records, spreads and arrays", () => {
  const props = (fields: Record<string, ReturnType<typeof lit>>) => ({ k: "props", fields: Object.entries(fields).map(([name, value]) => ({ name, value })) })
  const merge = (...sources: unknown[]) => at({ k: "spreadMerge", sources }, T)
  it("`{...b, f: v}` replaces the field of the base", () => {
    expect(outcome(at({ k: "spreadUpdate", base: objectOf({ a: lit(1), b: lit(2) }), fields: [{ name: "b", value: lit(3) }] }, T))).toBe("0 {a: 1, b: 3}")
    expect(outcome(at({ k: "spreadUpdate", base: lit(1), fields: [] }, T))).toBe("undecided: a spread of a value that is not a record")
  })
  it("a spread merge applies its sources in order, skips an absent spread and follows a conditional source", () => {
    expect(outcome(merge(props({ a: lit(1) }), { k: "spread", value: objectOf({ b: lit(2), a: lit(0) }) }, { k: "spread", value: lit(null) }, { k: "spread", value: undef() }, { k: "cond", test: lit(true), then: [props({ c: lit(3) })], else: [props({ d: lit(4) })] }))).toBe("0 {a: 0, b: 2, c: 3}")
    expect(outcome(merge({ k: "cond", test: lit(0), then: [props({ c: lit(3) })], else: [props({ d: lit(4) })] }, props({ e: lit(5) })))).toBe("0 {d: 4, e: 5}")
    expect(outcome(merge({ k: "spread", value: lit(1) }))).toBe("undecided: a spread of a value that is not a record")
  })
  it("an array literal spreads arrays and sets in order and refuses any other spread", () => {
    expect(outcome(spreadItems(lit(1), { spread: arrayOf(lit(2), lit(3)) }, { spread: libCall("Set.new:array", null, arrayOf(lit(4))) }, lit(5)))).toBe(`${B + BUILD_COST} [1, 2, 3, 4, 5]`)
    expect(outcome(spreadItems({ spread: lit(5) }))).toBe("undecided: a spread of a value that is neither an array nor a set")
    expect(outcome(spreadItems({ spread: objectOf({}) }))).toBe("undecided: a spread of a value that is neither an array nor a set")
  })
})

describe("type tests", () => {
  const tagged = objectOf({ _tag: lit("A") })
  it.each([
    ["isUndef(undefined)", typeTest("isUndef", undef()), true],
    ["isUndef(null)", typeTest("isUndef", lit(null)), false],
    ["isNull(null)", typeTest("isNull", lit(null)), true],
    ["isNull(undefined)", typeTest("isNull", undef()), false],
    ["isArray([])", typeTest("isArray", arrayOf()), true],
    ["isArray({})", typeTest("isArray", objectOf({})), false],
    ["tag A is A", typeTest("tagEq", tagged, "A"), true],
    ["tag A is B", typeTest("tagEq", tagged, "B"), false],
    ["a string is no tag", typeTest("tagEq", lit("A"), "A"), false],
    ["typeof undefined", typeTest("typeof", undef(), "undefined"), true],
    ["typeof null", typeTest("typeof", lit(null), "object"), true],
    ["typeof 's'", typeTest("typeof", lit("s"), "string"), true],
    ["typeof true", typeTest("typeof", lit(true), "boolean"), true],
    ["typeof 1", typeTest("typeof", lit(1), "number"), true],
    ["typeof NaN", typeTest("typeof", lit(NaN), "number"), true],
    ["typeof 1n", typeTest("typeof", big("1"), "bigint"), true],
    ["typeof a lambda", typeTest("typeof", lambda(["x"], local("x")), "function"), true],
    ["typeof []", typeTest("typeof", arrayOf(), "object"), true],
    ["typeof {}", typeTest("typeof", objectOf({}), "object"), true],
    ["typeof 1 is not string", typeTest("typeof", lit(1), "string"), false],
    ["typeof 's' is not number", typeTest("typeof", lit("s"), "number"), false],
    ["typeof null is not undefined", typeTest("typeof", lit(null), "undefined"), false],
  ] as const)("%s", (_name, e, expected) => {
    expect(outcome(e)).toBe(`0 ${expected}`)
  })
  it("an unknown test answers no value", () => {
    expect(outcome(typeTest("isWhatever", lit(1)))).toBe("0 undefined")
  })
})

describe("assumed casts and the forms the run has no row for", () => {
  const cast = (arg: ReturnType<typeof lit>, to: object) => at({ k: "assumeCast", arg, to, assumption: "A1" }, NUM)
  it("an assumed cast passes a value through and fails on an absent value at a type without one", () => {
    expect(outcome(cast(lit(1), NUM))).toBe("0 1")
    expect(outcome(cast(lit(null), option(NUM)))).toBe("0 null")
    expect(outcome(cast(undef(), UNDEF))).toBe("0 undefined")
    expect(outcome(cast(lit(null), NUM))).toBe(fails(`the assumed cast at ${AT} (\`A1\`) is violated: the value is absent`, "unsupported", false))
  })
  it("refuses yield*, external operations and unknown library constants as undecided", () => {
    expect(outcome(at({ k: "yieldStar", arg: lit(1) }))).toBe("undecided: `yield*`")
    expect(outcome(at({ k: "extCall", args: [] }))).toBe("undecided: an external library operation")
    expect(outcome(at({ k: "libConst", model: "lib:es/nope#x" }))).toBe("undecided: the library constant `lib:es/nope#x`")
    expect(outcome(at({ k: "libConst", model: "lib:es/Number#MAX_SAFE_INTEGER" }))).toBe("0 9007199254740991")
  })
})

describe("reads of locals, constants and functions", () => {
  it("reads a constant (once evaluated) and a function as a value", () => {
    const K = constOf("K", add(lit(2), lit(3)))
    expect(outcome(add(global("K"), global("K")), { constants: [K] })).toBe(`${B} 10`)
    expect(outcome(global("g"), { functions: [fnOf("g", [ret(lit(1))])] })).toBe("0 <function>")
  })
  it("an unknown name, a type read as a value, and a constant read while it runs are undecided", () => {
    expect(outcome(local("x"))).toBe("undecided: the unknown local `l:x`")
    expect(outcome(global("nope"))).toBe("undecided: the unknown declaration `v:input.ts#nope`")
    expect(outcome(at({ k: "var", ref: "t:input.ts#T" }), { types: [typeT] })).toBe("undecided: the type `t:input.ts#T` read as a value")
    expect(outcome(add(global("C"), lit(1)))).toBe("undecided: `C` is read while it is being evaluated")
  })
  it("a constant that fails, throws or is undecided blocks the read, with its reason and the constants on the path to it (T-P6-209)", () => {
    const division = at({ k: "num", op: "div", args: [lit(1), lit(0)] })
    expect(outcome(add(global("K"), lit(1)), { constants: [constOf("K", division)] })).toBe(outcome(division).replace("fails", "blocked"))
    const unknown = "blocked: the unknown local `l:x`"
    expect(outcome(add(global("K"), lit(1)), { constants: [constOf("K", local("x"))] })).toBe(unknown)
    const thrower = fnOf("g", [stmt({ k: "throw", value: lit("no") })])
    expect(outcome(add(global("K"), lit(1)), { functions: [thrower], constants: [constOf("K", call("g"))] })).toBe("blocked: its evaluation throws, which fails the load of the module")
    // The path, whichever constant is run first: each blocked state is kept with its own.
    const [K, J] = [constOf("K", local("x")), constOf("J", global("K"))]
    const L = constOf("L", add(global("J"), lit(1)))
    const program = indexProgram([moduleOf(PATH, { constants: [K, J, L] })])
    const blocked = (...reads: readonly string[]): unknown => ({ k: "blocked", reads: reads.map((name) => `v:${PATH}#${name}`), why: "the unknown local `l:x`" })
    expect(checkConstant(L, program)).toEqual(blocked("J", "K"))
    expect(checkConstant(K, program)).toEqual({ k: "undecided", why: "the unknown local `l:x`" })
    expect(checkConstant(J, program)).toEqual(blocked("K"))
    expect(checkConstant(L, program)).toEqual(blocked("J", "K"))
  })
  it("an absent value read at its value type leaves the model; read at its optional type it is `undefined`", () => {
    const K = constOf("K", undef(), option(NUM))
    expect(outcome(global("K", option(NUM)), { constants: [K] })).toBe("0 undefined")
    expect(outcome(global("K", NUM), { constants: [K] })).toBe(fails(`reading \`K\` at ${AT} (an absent value narrowed to its value type)`, "unsupported", false))
    expect(body([letOf("x", undef(), option(NUM)), ret(local("x", NUM))])).toBe(fails(`reading \`x\` at ${AT} (an absent value narrowed to its value type)`, "unsupported", false))
    expect(body([letOf("x", undef(), option(NUM)), ret(local("x", option(NUM)))], option(NUM))).toBe(`${FRAME_COST} undefined`)
    expect(body([letOf("x", undef(), NUM), ret(local("x", NUM))], option(NUM))).toBe(`${FRAME_COST} undefined`)
  })
})

/** T-P6-209: `TsLean.JsMap.ownGetM` as `expr.ts#emitPlainObjectRead` emits it. */
describe("a property of a string-keyed plain object", () => {
  const plain = (value: TsirType): TsirType => ({ k: "map", key: STR, value, plain: true }) as TsirType
  const object = (entries: readonly (readonly [string, TsirExpr])[], value: TsirType = NUM): TsirExpr =>
    ({ ...libCall("Object.fromEntries:record", null, arrayOf(...entries.map(([k, v]) => arrayOf(lit(k), v)))), type: plain(value) }) as TsirExpr
  const K = constOf("K", object([["q", lit(2)], ["toString", lit(5)], ["u", undef()]]))
  const k = global("K", plain(NUM))
  const read = (e: TsirExpr, constants = [K]): string => outcome(e, { constants })
  const inherited = (key: string): string => fails(`reading \`${key}\`, which the object does not own and \`Object.prototype\` defines, at ${AT}`, "unsupported", false)
  const absent = (key: string): string => fails(`reading the absent property \`${key}\` at ${AT}, where its type has no \`undefined\``, "unsupported", false)
  /** The walk of the three entries by keys of at most 8 units, in the run of `K` below the bind of the call that builds it. */
  const walk = B + 3 * ELEMENT_COST + UNIT_COST * 8

  it.each([["by index", (key: string, type: TsirType) => index(k, lit(key), type)], ["by name", (key: string, type: TsirType) => field(k, key, type)]] as const)("%s: an own key, an absent key, an inherited key", (_name, at_) => {
    expect(read(at_("q", option(NUM)))).toBe(`${walk} 2`)
    expect(read(at_("z", option(NUM)))).toBe(`${walk} undefined`)
    expect(read(at_("toString", option(NUM)))).toBe(`${walk} 5`)
    expect(read(at_("valueOf", option(NUM)))).toBe(inherited("valueOf"))
    // At a type without `undefined`: an own `undefined` is absent too.
    expect(read(at_("q", NUM))).toBe(`${walk} 2`)
    expect(read(at_("z", NUM))).toBe(absent("z"))
    expect(read(at_("u", NUM))).toBe(absent("u"))
    expect(read(at_("valueOf", NUM))).toBe(inherited("valueOf"))
  })
  it("a read is one bind of the block, two where the value is taken out of its option", () => {
    const tail = add(lit(0), lit(1))
    const E = constOf("E", object([]))
    const e = global("E", plain(NUM))
    const pair = (first: TsirExpr): TsirExpr => arrayOf(first, ...Array.from({ length: 3 }, () => tail))
    expect(outcome(pair(index(e, lit("z"), option(NUM))), { constants: [E] })).toBe(`${4 * B} [undefined, 1, 1, 1]`)
    const one_ = constOf("E", object([["z", lit(7)]]))
    expect(outcome(pair(index(e, lit("z"), NUM)), { constants: [one_] })).toBe(`${5 * B} [7, 1, 1, 1]`)
  })
  it("`const x = o[k]` keeps the option", () => {
    const E = constOf("E", object([]))
    expect(body([letOf("x", index(global("E", plain(NUM)), lit("z")), NUM), ret(at({ k: "eq", l: local("x"), r: undef(), negate: false }, { k: "bool" } as TsirType))], { k: "bool" } as TsirType, { constants: [E] })).toMatch(/^\d+ true$/)
  })
  it("the whole object is walked by its longest key, whichever entry answers", () => {
    const wide = (n: number, key: string): TsirConst => constOf("K", object(Array.from({ length: n }, (_, i) => [i === 0 ? key : `${i}`, lit(i)] as const)))
    expect(read(index(k, lit("1"), option(NUM)), [wide(2, "k".repeat(70))])).toBe(`${B + 2 * ELEMENT_COST + 70 * UNIT_COST} 1`)
    // Below two binds of the block that reads: the object's own run is less deep.
    expect(read(arrayOf(one(), one(), index(k, lit("1"), option(NUM))), [wide(2, "k".repeat(60))])).toBe(`${2 * B + 2 * ELEMENT_COST + 60 * UNIT_COST} [1, 1, 1]`)
    expect(read(index(k, lit("k".repeat(80)), option(NUM)), [wide(1, "k")])).toBe(`${ELEMENT_COST + 80 * UNIT_COST} undefined`)
    expect(read(index(k, lit("k".repeat(81)), option(NUM)), [wide(1, "k")])).toContain("fails: its evaluation nests more than")
  })
  it("a receiver that is absent is `undefined`; a key that is not a string is undecided", () => {
    const none = constOf("K", undef(), option(plain(NUM)))
    expect(read(index(global("K", option(plain(NUM))), lit("q"), option(NUM)), [none])).toBe("0 undefined")
    expect(read(index(k, lit(0), option(NUM)))).toBe("undecided: a property read of a plain object by a key that is not a string")
  })
  it("the type tells an ES `Map` from a plain object: `size` counts its entries, whatever their keys, and it has no other property", () => {
    const mapT = { k: "map", key: STR, value: NUM } as TsirType
    const pairs = (...keys: readonly string[]): TsirExpr => arrayOf(...keys.map((key, i) => arrayOf(lit(key), lit(i + 7))))
    const es = (...keys: readonly string[]): TsirConst => constOf("K", { ...libCall("Map.new:entries", null, pairs(...keys)), type: mapT } as TsirExpr)
    const m = global("K", mapT)
    expect(read(field(m, "size"), [es("size", "b")])).toBe(`${B + 2 * BUILD_COST} 2`)
    expect(read(field(m, "size"), [es("a")])).toBe(`${B + BUILD_COST} 1`)
    expect(read(field(m, "q"), [es("q")])).toBe("undecided: the member `.q` of a value that is not a record")
    expect(read(index(m, lit("size"), option(NUM)), [es("size")])).toBe("undecided: an index read of a value that is neither an array, a string nor a record")
    // A receiver that may be absent.
    expect(read(field(global("K", option(mapT)), "size", option(NUM), true), [es("size", "b")])).toBe(`${B + 2 * BUILD_COST} 2`)
    expect(read(field(global("K", option(plain(NUM))), "size", option(NUM), true), [constOf("K", object([["size", lit(5)]]))])).toMatch(/^\d+ 5$/)
    expect(read(field(k, "size", option(NUM)))).toMatch(/^\d+ undefined$/)
  })
  it("the count of a `Map` or a `Set` walks its entries by the longest key", () => {
    const long = "k".repeat(60)
    const mapT = { k: "map", key: STR, value: NUM } as TsirType
    const setT = { k: "set", elem: STR } as TsirType
    const m = constOf("K", { ...libCall("Map.new:entries", null, arrayOf(arrayOf(lit("a"), lit(1)), arrayOf(lit(long), lit(2)))), type: mapT } as TsirExpr)
    const s = constOf("K", { ...libCall("Set.new:array", null, arrayOf(lit("a"), lit(long), lit("a"))), type: setT } as TsirExpr)
    expect(read(field(global("K", mapT), "size"), [m])).toBe(`${2 * ELEMENT_COST + 60 * UNIT_COST} 2`)
    expect(read(field(global("K", setT), "size"), [s])).toBe(`${2 * ELEMENT_COST + 60 * UNIT_COST} 2`)
    // Below two binds of the block that reads: the walk is on top of them.
    expect(read(arrayOf(one(), one(), field(global("K", setT), "size")), [s])).toBe(`${2 * B + 2 * ELEMENT_COST + 60 * UNIT_COST} [1, 1, 2]`)
    expect(read(field(global("K", setT), "length"), [s])).toBe("undecided: the member `.length` of a value that is not a record")
  })
})

describe("calls", () => {
  const g = fnOf("g", [ret(add(local("a"), lit(1)))], { a: NUM })
  it("a call is a frame below the caller and one bind in it", () => {
    expect(outcome(call("g", lit(1)), { functions: [g] })).toBe(`${FRAME_COST + B} 2`)
    expect(outcome(add(call("g", lit(1)), lit(0)), { functions: [g] })).toBe(`${FRAME_COST + B} 2`)
    expect(outcome(add(call("g", lit(1)), call("g", lit(2))), { functions: [g] })).toBe(`${2 * B + FRAME_COST} 5`)
  })
  it("calls a local function value, a constant holding one, and a lambda with an expression body", () => {
    expect(body([letOf("h", lambda(["x"], add(local("x"), lit(1)))), ret(call("l:h", lit(4)))])).toBe(`${2 * FRAME_COST + B} 5`)
    expect(outcome(call("K", lit(2)), { constants: [constOf("K", lambda(["x"], add(local("x"), lit(1))))] })).toBe(`${FRAME_COST + B} 3`)
  })
  it("an unknown callee, a callee that is not a function, and an absent local function", () => {
    expect(outcome(call("nope"))).toBe("undecided: the unknown function `v:input.ts#nope`")
    expect(body([ret(call("l:nope"))])).toBe("undecided: the unknown local function `l:nope`")
    expect(outcome(call("K"), { constants: [constOf("K", lit(1))] })).toBe("undecided: a call of `v:input.ts#K`, which is not a function")
    expect(outcome(at({ k: "call", callee: "t:input.ts#T", args: [] }), { types: [typeT] })).toBe("undecided: a call of `t:input.ts#T`, which is not a function")
    expect(body([letOf("h", lit(null)), ret(call("l:h"))])).toBe(fails(`calling an absent function at ${AT}`, "unsupported", false))
    expect(body([letOf("h", lit(1)), ret(call("l:h"))])).toBe("undecided: a call of `l:h`, which is not a function")
  })
  it("a function that ends without `return` answers `undefined` only at a void or optional result", () => {
    expect(body([], NUM)).toBe(fails("a function that ends without returning a value", "unsupported", false))
    expect(body([], { k: "void" })).toBe(`${FRAME_COST} undefined`)
    expect(body([], UNDEF)).toBe(`${FRAME_COST} undefined`)
    expect(body([], option(NUM))).toBe(`${FRAME_COST} undefined`)
    expect(body([ret(null)], NUM)).toBe(`${FRAME_COST} undefined`)
  })
})
