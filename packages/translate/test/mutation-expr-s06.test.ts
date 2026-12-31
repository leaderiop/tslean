import { describe, expect, it } from "vitest"

import type { ObjectSource, TsirExpr, TsirFunction, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { flatChains } from "../src/expr.ts"
import { functionOf, translateOne } from "./support/translate-one.ts"
import { defectMet } from "./support/no-defects.ts"

/** In-process coverage of `src/expr.ts` slice s06 (T-P2-88: `type RecordDecl` … the line before `thunkList`'s doc
 * comment) for its Stryker run. Each case states an emitter rule, read from the exact Lean the emitter writes:
 * - `spreadMerge` (CCR-EL-142, ECMA-262 §13.2.5.5 CopyDataProperties): later source wins per key, an optional key of a
 *   spread record replaces the value only when present, an explicit property always replaces it, a spread value that is
 *   not a name is bound once by a term-level `let`, and a conditional spread splits the rest of the literal in two;
 * - `truthiness` / `testDoc` (ECMA-262 §7.1.2 ToBoolean, T-P2-41): per type, or refused `TSL-E500` without a model;
 * - `a ?? b` over options (T-BLT-34), `a && b` / `a || b` over booleans: the right operand runs only on the path that
 *   reaches it;
 * - a type-predicate `filter` that removes the absent value keeps the present payloads (T-BLT-34);
 * - a chain of at least `FLAT_CHAIN_MIN` (8) operands is emitted flat (T-OUT-23). */

const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const e = (fields: Record<string, unknown>, type: TsirType): TsirExpr => ({ type, span: SPAN, ...fields }) as unknown as TsirExpr

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const BOOL: TsirType = { k: "bool" }
const UNDEF: TsirType = { k: "undef" }
const BIGINT: TsirType = { k: "bigint" }
const OPT_NUM: TsirType = { k: "option", some: NUM, none: "undef" }
const ref = (name: string): TsirType => ({ k: "ref", decl: `t:input.ts#${name}` })
const arr = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: false }) as unknown as TsirType

const field = (name: string, type: TsirType, optional: boolean) => ({ name, type, optional })
const record = (name: string, fields: readonly ReturnType<typeof field>[]): TsirTypeDecl =>
  ({ k: "record", id: `t:input.ts#${name}`, name, fields, exact: true }) as unknown as TsirTypeDecl

/** `R` is the literal's type (`a` required, `k` optional); `Full` has both required, `Maybe` an optional `k`, `MaybeA`
 * an optional `a`. */
const TYPES: readonly TsirTypeDecl[] = [
  record("R", [field("a", NUM, false), field("k", NUM, true)]),
  record("Full", [field("a", NUM, false), field("k", NUM, false)]),
  record("Maybe", [field("k", NUM, true)]),
  record("MaybeA", [field("a", NUM, true)]),
  record("Opt", [field("k", NUM, true)]),
  { k: "union", id: "t:input.ts#Shape", name: "Shape", tagField: "kind", variants: [{ tag: "full", record: "t:input.ts#Full" }] } as unknown as TsirTypeDecl,
  { k: "enum", id: "t:input.ts#Color", name: "Color", members: ["red", ""] } as unknown as TsirTypeDecl,
  { k: "alias", id: "t:input.ts#Name", name: "Name", target: STR } as unknown as TsirTypeDecl,
  { k: "alias", id: "t:input.ts#Loop", name: "Loop", target: ref("Loop") } as unknown as TsirTypeDecl,
  { k: "alias", id: "t:input.ts#Unknown", name: "Unknown", target: { k: "unknown" } } as unknown as TsirTypeDecl,
  { k: "typeofUnion", id: "t:input.ts#Prim", name: "Prim", members: [STR, NUM, BOOL] } as unknown as TsirTypeDecl,
  { k: "typeofUnion", id: "t:input.ts#LitPrim", name: "LitPrim", members: [{ k: "lit", value: "a" }, NUM] } as unknown as TsirTypeDecl,
  { k: "typeofUnion", id: "t:input.ts#ListPrim", name: "ListPrim", members: [NUM, { k: "array", elem: STR, readonly: true }] } as unknown as TsirTypeDecl,
]

const thrower = (name: string, result: TsirType): TsirFunction =>
  functionOf("input.ts", name, { result, throws: STR, body: [{ k: "throw", value: e({ k: "lit", value: "x" }, STR) } as never] })
/** Fallible callees: a call of one is a monadic binding `let <name>_N ← …`. */
const CALLEES = [thrower("mkFull", ref("Full")), thrower("mkNum", NUM), thrower("mkOpt", OPT_NUM), thrower("mkBool", BOOL)]
const call = (name: string, type: TsirType): TsirExpr => e({ k: "call", callee: `v:input.ts#${name}`, args: [] }, type)

const PARAMS: Readonly<Record<string, TsirType>> = {
  full: ref("Full"),
  maybe: ref("Maybe"),
  ma: ref("MaybeA"),
  c: BOOL,
  d: BOOL,
  o: OPT_NUM,
  p: OPT_NUM,
  n: NUM,
  tup: { k: "tuple", elems: [NUM] } as unknown as TsirType,
}
const v = (name: string, type: TsirType): TsirExpr => e({ k: "var", ref: `l:${name}` }, type)
const num = (n: number): TsirExpr => e({ k: "lit", value: n }, NUM)

/** The probe's body lines for `expr`, its parameters typed by `params`. */
function translated(expr: TsirExpr, params: Readonly<Record<string, TsirType>> = PARAMS) {
  return translateOne({ expr }, { types: TYPES, params, functions: CALLEES, throws: STR })
}
const lines = (expr: TsirExpr, params?: Readonly<Record<string, TsirType>>): readonly string[] => translated(expr, params).bodyLines
const body = (expr: TsirExpr, params?: Readonly<Record<string, TsirType>>): string => lines(expr, params).join("\n")
/** The returned term of an expression that binds nothing. */
function term(expr: TsirExpr, params?: Readonly<Record<string, TsirType>>): string {
  const all = lines(expr, params)
  expect(all).toHaveLength(1)
  return all[0]!.replace(/^return /, "")
}

const N = (n: number): string => `(TsLean.JsNum.int ${n})`
const R = (a: string, k: string): string => `({ a := ${a}, k := ${k} } : TsLeanCorpus.Input.Record_R)`

const props = (...fields: { name: string; value: TsirExpr }[]): ObjectSource => ({ k: "props", fields }) as ObjectSource
const spread = (value: TsirExpr): ObjectSource => ({ k: "spread", value }) as ObjectSource
const when = (test: TsirExpr, then: ObjectSource[], other: ObjectSource[]): ObjectSource => ({ k: "when", test, then, else: other }) as unknown as ObjectSource
const merge = (type: TsirType, ...sources: ObjectSource[]): TsirExpr => e({ k: "spreadMerge", sources }, type)
const prop = (name: string, value: TsirExpr) => ({ name, value })

describe("spreadMerge: one value per slot, later source wins", () => {
  it("binds a spread value once and reads its fields; a later property replaces a spread key", () => {
    expect(term(merge(ref("R"), spread(v("full", ref("Full"))), props(prop("a", num(1)))))).toBe(`(let spread_1 := full; ${R(N(1), "(some spread_1.k)")})`)
  })

  it("a later required spread key replaces an earlier property", () => {
    expect(term(merge(ref("R"), props(prop("a", num(1))), spread(v("full", ref("Full")))))).toBe(`(let spread_1 := full; ${R("spread_1.a", "(some spread_1.k)")})`)
  })

  it("an optional spread key refines the value decided before it, in source order", () => {
    expect(term(merge(ref("R"), props(prop("a", num(1))), spread(v("ma", ref("MaybeA"))), spread(v("maybe", ref("Maybe")))))).toBe(
      `(let spread_1 := ma; let spread_2 := maybe; ${R(`(match spread_1.a with | some present_3 => present_3 | none => ${N(1)})`, "spread_2.k")})`,
    )
  })

  it("an optional slot no source supplies is `none`", () => {
    expect(term(merge(ref("R"), props(prop("a", num(2)))))).toBe(`(${R(N(2), "none")})`)
  })

  it("a required slot no source supplies is an internal error, never a guessed value", () => {
    expect(defectMet(() => translated(merge(ref("R"), spread(v("maybe", ref("Maybe"))))))).toContain("spreadMerge required field a has no source")
  })

  // 2 ways through the conditionals, and 16: from `MERGE_WAYS_MIN` on each conditional is written once.
  it.each([1, 4])("a required slot is refused only where a conditional spread may give it (T-P6-790), with %i of them", (count) => {
    const beside = (then: ObjectSource[], ...first: ObjectSource[]): TsirExpr => merge(ref("R"), ...first, ...Array.from({ length: count }, (_, i) => when(v("c", BOOL), i === 0 ? then : [props(prop("k", num(i)))], [])))
    expect(defectMet(() => translated(beside([props(prop("k", num(9)))])))).toContain("spreadMerge required field a has no source")
    // The optional key of a spread value is no conditional spread.
    expect(defectMet(() => translated(beside([props(prop("k", num(9)))], spread(v("ma", ref("MaybeA"))))))).toMatch(/spreadMerge required field a has (?:no source|only optional sources)/)
    const refused = { status: "refused", code: "TSL-E500", detail: expect.stringContaining("requires the key `a`, which a conditional spread may leave out") }
    expect(translated(beside([props(prop("a", num(9)))])).outcome).toMatchObject(refused)
    expect(translated(beside([when(v("d", BOOL), [spread(v("full", ref("Full")))], [])])).outcome).toMatchObject(refused)
  })

  it("a spreadMerge at a type that is not a record is an internal error", () => {
    expect(defectMet(() => translated(merge(NUM)))).toContain("spreadMerge needs a record type")
  })

  it("the spread of a tuple is refused TSL-E500; of another non-record, an internal error", () => {
    expect(translated(merge(ref("R"), spread(v("tup", PARAMS.tup!)))).outcome).toMatchObject({
      status: "refused",
      code: "TSL-E500",
      detail: "the spread of a tuple into an object literal has no emission (a tuple is a product, not a record)",
    })
    expect(defectMet(() => translated(merge(ref("R"), spread(v("n", NUM)))))).toContain("spreadMerge spread of a non-record")
  })

  it("a spread value that is a bound name is read directly, with no extra let", () => {
    expect(lines(merge(ref("R"), spread(call("mkFull", ref("Full")))))).toEqual([
      "let mkFull_1 ← TsLeanCorpus.Input.mkFull",
      `return (${R("mkFull_1.a", "(some mkFull_1.k)")})`,
    ])
  })

  it("a property's bindings run before the record is built", () => {
    expect(lines(merge(ref("R"), props(prop("a", call("mkNum", NUM)))))).toEqual(["let mkNum_1 ← TsLeanCorpus.Input.mkNum", `return (${R("mkNum_1", "none")})`])
  })

  it("a conditional spread with pure branches is one `if`, each branch emitting the rest of the literal", () => {
    const literal = merge(ref("R"), props(prop("a", num(1))), when(v("c", BOOL), [spread(v("full", ref("Full")))], [spread(v("maybe", ref("Maybe")))]), props(prop("a", num(9))))
    expect(term(literal)).toBe(`(if c then (let spread_1 := full; ${R(N(9), "(some spread_1.k)")}) else (let spread_2 := maybe; ${R(N(9), "spread_2.k")}))`)
  })

  it("a conditional spread's test bindings run first; a pure split stays one term", () => {
    const test = e({ k: "eq", negate: false, l: call("mkNum", NUM), r: num(1) }, BOOL)
    expect(lines(merge(ref("R"), props(prop("a", num(1))), when(test, [], [])))).toEqual([
      "let mkNum_1 ← TsLeanCorpus.Input.mkNum",
      `return (if (mkNum_1 == ${N(1)}) then (${R(N(1), "none")}) else (${R(N(1), "none")}))`,
    ])
  })

  it("a fallible branch of a conditional spread runs only in its branch (then)", () => {
    expect(lines(merge(ref("R"), props(prop("a", num(1))), when(v("c", BOOL), [spread(call("mkFull", ref("Full")))], [])))).toEqual([
      "let merge_2 ← if c then do",
      "    let mkFull_1 ← TsLeanCorpus.Input.mkFull",
      `    pure (${R("mkFull_1.a", "(some mkFull_1.k)")})`,
      "  else do",
      `    pure (${R(N(1), "none")})`,
      "return merge_2",
    ])
  })

  it("a fallible branch of a conditional spread runs only in its branch (else)", () => {
    expect(lines(merge(ref("R"), props(prop("a", num(1))), when(v("c", BOOL), [], [props(prop("k", call("mkNum", NUM)))])))).toEqual([
      "let merge_2 ← if c then do",
      `    pure (${R(N(1), "none")})`,
      "  else do",
      "    let mkNum_1 ← TsLeanCorpus.Input.mkNum",
      `    pure (${R(N(1), "(some mkNum_1)")})`,
      "return merge_2",
    ])
  })
})

const not = (type: TsirType): TsirExpr => e({ k: "not", arg: v("x", type) }, BOOL)
/** `!x` for `x` of `type`: the negation of `x`'s ToBoolean. */
const negation = (type: TsirType): string => term(not(type), { x: type })
const NUM_TRUTH = (t: string): string => `(match ${t} with | TsLean.JsNum.int 0 => false | TsLean.JsNum.negZero => false | TsLean.JsNum.nan => false | _ => true)`

describe("truthiness: ECMA-262 ToBoolean per type", () => {
  it("a boolean, or a boolean literal, is its own test", () => {
    expect(negation(BOOL)).toBe("(!x)")
    expect(negation({ k: "lit", value: true })).toBe("(!x)")
  })

  it("a number is falsy exactly at 0, -0 and NaN", () => {
    expect(negation(NUM)).toBe(`(!${NUM_TRUTH("x")})`)
  })

  it("a string is falsy exactly when empty; a bigint when 0", () => {
    expect(negation(STR)).toBe("(!(!x.units.isEmpty))")
    expect(negation(BIGINT)).toBe("(!(x != 0))")
  })

  it.each([["undefined", UNDEF], ["null", { k: "null" }]] as const)("%s is always falsy", (_name, type) => {
    expect(negation(type as TsirType)).toBe("(!false)")
  })

  it("a void may be any value, so its truthiness is refused (T-P6-262)", () => {
    expect(translated(not({ k: "void" }), { x: { k: "void" } }).outcome).toMatchObject({ status: "refused", code: "TSL-E500", detail: expect.stringMatching(/^at 1:1: a value of type `void` is read, and it may be any value/) })
  })

  it.each([
    ["array", arr(NUM)],
    ["tuple", { k: "tuple", elems: [NUM] }],
    ["map", { k: "map", key: STR, value: NUM }],
    ["set", { k: "set", elem: NUM }],
    ["function", { k: "fn", params: [], result: NUM, throws: null }],
    ["record", ref("Full")],
    ["tagged union", ref("Shape")],
  ] as const)("a %s is always truthy", (_name, type) => {
    expect(negation(type as unknown as TsirType)).toBe("(!true)")
  })

  // The type may be a false claim (`x is ""`): the value decides (T-P6-191).
  it("a string or a number literal is tested as a value of its kind, a boolean one is itself", () => {
    for (const value of [0, 3]) expect(negation({ k: "lit", value })).toBe(`(!${NUM_TRUTH("x")})`)
    for (const value of ["", "a"]) expect(negation({ k: "lit", value })).toBe("(!(!x.units.isEmpty))")
    for (const value of [true, false]) expect(negation({ k: "lit", value })).toBe("(!x)")
  })

  it("an option is falsy when absent, else as its payload", () => {
    expect(negation(OPT_NUM)).toBe(`(!(_root_.Option.any (fun (present_1 : TsLean.JsNum) => ${NUM_TRUTH("present_1")}) x))`)
  })

  it.each([false, true])("an option of the boolean literal %s is falsy when absent, else its payload itself", (value) => {
    expect(negation({ k: "option", some: { k: "lit", value }, none: "undef" } as TsirType)).toBe("(!(_root_.Option.any (fun (present_1 : Bool) => present_1) x))")
  })

  it("an option whose absent value is both `null` and `undefined` is falsy at either nil, else its payload's test (T-P6-56)", () => {
    const both = { k: "option", some: NUM, none: "both" } as TsirType
    expect(negation(both)).toBe(`(!(_root_.Option.any (fun (present_1 : TsLean.JsNum) => ${NUM_TRUTH("present_1")}) (TsLean.Nilable.val? x)))`)
  })

  it("a reference to a type the program does not declare has no ToBoolean: refused TSL-E500, never a guessed answer", () => {
    expect(translated(not(ref("Missing")), { x: NUM }).outcome).toMatchObject({
      status: "refused",
      code: "TSL-E500",
      detail: "the truthiness of a `ref` value is not decided by its static type",
    })
  })

  it("an enum is tested as its string; an alias as its target", () => {
    expect(negation(ref("Color"))).toBe("(!(!x.units.isEmpty))")
    expect(negation(ref("Name"))).toBe("(!(!x.units.isEmpty))")
  })

  it("a typeof union is tested per member, binding the payload only where the test reads it", () => {
    expect(negation(ref("Prim"))).toBe(`(!((fun (x : TsLeanCorpus.Input.Sum_Prim) => match x with | .string v => (!v.units.isEmpty) | .number v => ${NUM_TRUTH("v")} | .boolean v => v) x))`)
    expect(negation(ref("LitPrim"))).toBe(`(!((fun (x : TsLeanCorpus.Input.Sum_LitPrim) => match x with | .string v => (!v.units.isEmpty) | .number v => ${NUM_TRUTH("v")}) x))`)
    expect(negation(ref("ListPrim"))).toBe(`(!((fun (x : TsLeanCorpus.Input.Sum_ListPrim) => match x with | .number v => ${NUM_TRUTH("v")} | .object _ => true) x))`)
  })

  it.each([
    ["unknown", { k: "unknown" }],
    ["an option of unknown", { k: "option", some: { k: "unknown" }, none: "undef" }],
    ["a self-referential alias", ref("Loop")],
    ["an alias of unknown", ref("Unknown")],
  ] as const)("%s has no ToBoolean: refused TSL-E500", (_name, type) => {
    const outcome = translated(not(type as TsirType), { x: type as TsirType }).outcome
    expect(outcome).toMatchObject({ status: "refused", code: "TSL-E500" })
    expect(outcome).toMatchObject({ detail: expect.stringMatching(/^the truthiness of a `(unknown|option|ref)` value is not decided by its static type$/) })
  })

  it("names the tested value's own kind in the refusal (an opaque value)", () => {
    const opaque = { k: "opaque" } as TsirType
    expect(translated(not(opaque), { x: opaque }).outcome).toMatchObject({
      status: "refused",
      code: "TSL-E500",
      detail: "the truthiness of a `opaque` value is not decided by its static type",
    })
  })
})

describe("`a ?? b` over options, `a && b` / `a || b` over booleans", () => {
  const logic = (op: string, l: TsirExpr, r: TsirExpr, type: TsirType): TsirExpr => e({ k: "logic", op, l, r }, type)

  it("`a ?? b` is `a` when present, else `b`, one option level", () => {
    expect(term(logic("nullish", v("o", OPT_NUM), v("p", OPT_NUM), OPT_NUM))).toBe("(match o with | some present_1 => some present_1 | none => p)")
  })

  it("a fallible `b` of `a ?? b` runs only in the `none` arm", () => {
    expect(lines(logic("nullish", v("o", OPT_NUM), call("mkOpt", OPT_NUM), OPT_NUM))).toEqual([
      "let nullish_3 ← match o with",
      "  | some present_2 => pure (some present_2)",
      "  | none => do",
      "    let mkOpt_1 ← TsLeanCorpus.Input.mkOpt",
      "    pure mkOpt_1",
      "return nullish_3",
    ])
  })

  it("pure boolean operands are one `&&` / `||` term, a boolean literal operand included", () => {
    expect(term(logic("and", v("c", BOOL), v("d", BOOL), BOOL))).toBe("(c && d)")
    expect(term(logic("or", v("c", BOOL), v("d", BOOL), BOOL))).toBe("(c || d)")
    expect(term(logic("and", v("c", BOOL), v("t", { k: "lit", value: true }), BOOL), { ...PARAMS, t: { k: "lit", value: true } })).toBe("(c && t)")
    expect(term(logic("or", v("t", { k: "lit", value: false }), v("c", BOOL), BOOL), { ...PARAMS, t: { k: "lit", value: false } })).toBe("(t || c)")
  })

  it("a fallible right operand of `&&` runs only when the left is true", () => {
    expect(lines(logic("and", v("c", BOOL), call("mkBool", BOOL), BOOL))).toEqual([
      "let and_2 ← if c then do",
      "    let mkBool_1 ← TsLeanCorpus.Input.mkBool",
      "    pure mkBool_1",
      "  else do",
      "    pure false",
      "return and_2",
    ])
  })

  it("a fallible right operand of `||` runs only when the left is false", () => {
    expect(lines(logic("or", v("c", BOOL), call("mkBool", BOOL), BOOL))).toEqual([
      "let or_2 ← if c then do",
      "    pure true",
      "  else do",
      "    let mkBool_1 ← TsLeanCorpus.Input.mkBool",
      "    pure mkBool_1",
      "return or_2",
    ])
  })
})

describe("a type-predicate filter keeps the present payloads", () => {
  const undef = e({ k: "libConst", model: "lib:es/undefined#value" }, UNDEF)
  const present = (x: string): TsirExpr => e({ k: "eq", negate: true, l: v(x, OPT_NUM), r: undef }, BOOL)
  const lambda = (body: TsirExpr, params: readonly [string, TsirType][]): TsirExpr =>
    e({ k: "lambda", params: params.map(([p, t]) => ({ id: `l:${p}`, name: p, type: t })), body, captures: [] }, { k: "fn", params: params.map(([, t]) => t), result: body.type, throws: null } as unknown as TsirType)
  const filter = (form: string, receiver: TsirType, result: TsirType, cb: TsirExpr = lambda(present("x"), [["x", OPT_NUM]])): TsirExpr =>
    e({ k: "libCall", model: "lib:es/Array#prototype.filter", form, receiver: v("ys", receiver), args: [cb] }, result)
  const run = (expr: TsirExpr, receiver: TsirType): string => body(expr, { ...PARAMS, ys: receiver })
  const UNWRAP = (list: string): string => `let present_3 ← TsLean.Array.mapM (fun kept_2 => kept_2.getDM (TsLean.failModel TsLean.ModelError.unsupported)) ${list}`

  it("`ys.filter(x => x !== undefined)` typed `W[]` unwraps each kept element, failing the model on an absent one", () => {
    expect(run(filter("Array.filter", arr(OPT_NUM), arr(NUM)), arr(OPT_NUM))).toContain(`${UNWRAP("filterM_1")}\nreturn present_3`)
  })

  it("the index form is unwrapped the same way", () => {
    const cb = lambda(present("x"), [["x", OPT_NUM], ["i", NUM]])
    expect(run(filter("Array.filter:idx", arr(OPT_NUM), arr(NUM), cb), arr(OPT_NUM))).toContain(`${UNWRAP("filterIdxM_1")}\nreturn present_3`)
  })

  it("a filter that keeps the element type (no predicate) is not unwrapped", () => {
    const out = run(filter("Array.filter", arr(OPT_NUM), arr(OPT_NUM)), arr(OPT_NUM))
    expect(out).not.toContain("present_")
    expect(out).toMatch(/\nreturn filterM_1$/)
  })

  it("a filter that narrows to undefined keeps that nil, failing the model on a present element (T-P6-134)", () => {
    expect(run(filter("Array.filter", arr(OPT_NUM), arr(UNDEF)), arr(OPT_NUM))).toContain(
      "let present_3 ← TsLean.Array.mapM (fun kept_2 => match kept_2 with\n  | none => pure ()\n  | _ => TsLean.failModel TsLean.ModelError.unsupported) filterM_1\nreturn present_3",
    )
  })

  it("a filter that narrows to a payload the elements do not hold is refused (T-P6-134)", () => {
    expect(translated(filter("Array.filter", arr(OPT_NUM), arr(STR)), { ...PARAMS, ys: arr(OPT_NUM) }).outcome).toMatchObject({ status: "refused", code: "TSL-E500" })
  })

  it("an option behind an alias narrows as the option it is, on each side (T-P6-134)", () => {
    const BOTH = { k: "option", some: NUM, none: "both" } as unknown as TsirType
    const alias = (target: TsirType): readonly TsirTypeDecl[] => [...TYPES, { k: "alias", id: "t:input.ts#OptAlias", name: "OptAlias", typeParams: [], target } as unknown as TsirTypeDecl]
    const ALIAS = ref("OptAlias")
    const bodyOver = (elem: TsirType, kept: TsirType, target: TsirType): string =>
      translateOne({ expr: filter("Array.filter", arr(elem), arr(kept), lambda(v("c", BOOL), [["x", elem]])) }, { types: alias(target), params: { ...PARAMS, ys: arr(elem) }, functions: CALLEES, throws: STR }).bodyLines.join("\n")
    expect(bodyOver(ALIAS, NUM, OPT_NUM)).toContain(`${UNWRAP("filterM_1")}\nreturn present_3`)
    expect(bodyOver(BOTH, ALIAS, OPT_NUM)).toContain("let present_3 ← TsLean.Array.mapM (fun kept_2 => (TsLean.Nilable.notNull? kept_2).getDM (TsLean.failModel TsLean.ModelError.unsupported)) filterM_1\nreturn present_3")
  })

  it("a filter over non-optional elements is not unwrapped", () => {
    const out = run(filter("Array.filter", arr(NUM), arr(NUM), lambda(v("c", BOOL), [["x", NUM]])), arr(NUM))
    expect(out).not.toContain("present_")
    expect(out).toMatch(/\nreturn filterM_1$/)
  })

  it("only a filter is unwrapped: `ys.map(x => x ?? 0)` from `(W | undefined)[]` to `W[]` returns the mapped list itself", () => {
    const nullishZero = e({ k: "logic", op: "nullish", l: v("x", OPT_NUM), r: num(0) }, NUM)
    const map = e({ k: "libCall", model: "lib:es/Array#prototype.map", form: "Array.map", receiver: v("ys", arr(OPT_NUM)), args: [lambda(nullishZero, [["x", OPT_NUM]])] }, arr(NUM))
    const out = run(map, arr(OPT_NUM))
    expect(out).toMatch(/^let mapM_1 ← TsLean\.Array\.mapM /)
    expect(out).not.toContain("getDM")
    expect(out).toMatch(/\nreturn mapM_1$/)
  })

  it.each([
    ["a receiver that is not an array", { k: "set", elem: OPT_NUM }, arr(NUM)],
    ["a result that is not an array", arr(OPT_NUM), NUM],
    ["an optional result", arr(OPT_NUM), OPT_NUM],
  ] as const)("a filter with %s is not read as a list of optional elements, so it is not unwrapped", (_name, receiver, result) => {
    const out = run(filter("Array.filter", receiver as TsirType, result as TsirType), receiver as TsirType)
    expect(out).not.toContain("getDM")
    expect(out).toMatch(/\nreturn filterM_1$/)
  })
})

describe("long chains are emitted flat (T-OUT-23)", () => {
  const chain = (n: number): TsirExpr => {
    const operands = Array.from({ length: n }, (_, i) => v(`b${i}`, BOOL))
    return operands.slice(1).reduce((acc, r) => e({ k: "logic", op: "or", l: acc, r }, BOOL), operands[0]!)
  }
  const params = (n: number): Record<string, TsirType> => Object.fromEntries(Array.from({ length: n }, (_, i) => [`b${i}`, BOOL]))

  it("is on by default", () => {
    expect(flatChains.enabled).toBe(true)
  })

  it("a pure chain of 8 operands is one `List.or` list; a chain of 7 stays nested", () => {
    expect(term(chain(8), params(8))).toBe("(_root_.List.or [b0, b1, b2, b3, b4, b5, b6, b7])")
    expect(term(chain(7), params(7))).toBe("((((((b0 || b1) || b2) || b3) || b4) || b5) || b6)")
  })
})
