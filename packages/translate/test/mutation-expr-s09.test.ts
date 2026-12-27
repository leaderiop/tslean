import { describe, expect, it } from "vitest"

import type { TsirExpr, TsirStmt, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { translateOne } from "./support/translate-one.ts"

/** In-process coverage of `src/expr.ts` slice s09 (T-P2-91: from `typeTestDecision`'s doc comment to the line before
 * `emitOptionalChainCall`'s) for its Stryker run. Each case states an emitter rule, read from the exact Lean it writes:
 * - `isUndef` / `isNull` / `isArray` (`Array.isArray`, ECMA-262 §7.2.2) are decided by the operand's static type: a
 *   constant, "is absent" / "is present" on an option, or refused `TSL-E500` when the type does not fix the answer;
 * - `a === b` with a union of primitive members on a side (T-P6-08, IsStrictlyEqual ECMA-262 §7.2.15): `false` across
 *   kinds, `JsNum.strictEq` for numbers, `==` for other kinds, one `match` per union operand and per option;
 * - a strict comparison with `null` / `undefined` of a value whose type is never nullish is statically `false`;
 * - `for…of` (ECMA-262 §14.7.5) iterates an array's elements, a set's values, a string's code points (§22.1.5) or a map's
 *   `[key, value]` entries, and the loop binding has the element's type;
 * - `length` is the array or string row, also under an optional chain; an optional field is read through `Option.bind`. */

const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const e = (fields: Record<string, unknown>, type: TsirType): TsirExpr => ({ type, span: SPAN, ...fields }) as unknown as TsirExpr

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const BOOL: TsirType = { k: "bool" }
const UNDEF: TsirType = { k: "undef" }
const NULL: TsirType = { k: "null" }
const ref = (name: string): TsirType => ({ k: "ref", decl: `t:input.ts#${name}` })
const opt = (some: TsirType, none: "undef" | "null" | "both" = "undef"): TsirType => ({ k: "option", some, none }) as TsirType
const arr = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: false }) as unknown as TsirType
const tup = (...elems: TsirType[]): TsirType => ({ k: "tuple", elems, readonly: false }) as unknown as TsirType
const setOf = (elem: TsirType): TsirType => ({ k: "set", elem }) as TsirType
const mapOf = (key: TsirType, value: TsirType): TsirType => ({ k: "map", key, value }) as TsirType

/** `Prim = string | number` (a union of primitive members), `R` a record (`a` required, `k` optional, `m` an option,
 * `length` a plain field), `Sh` a tagged union, `E` a string enum, `ON` an alias of `number | undefined`. */
const P = ref("Prim")
const TYPES: readonly TsirTypeDecl[] = [
  { k: "typeofUnion", id: "t:input.ts#Prim", name: "Prim", members: [STR, NUM] },
  {
    k: "record",
    id: "t:input.ts#R",
    name: "R",
    fields: [
      { name: "a", type: NUM, optional: false },
      { name: "k", type: NUM, optional: true },
      { name: "m", type: opt(NUM), optional: false },
      { name: "length", type: NUM, optional: false },
    ],
    exact: true,
  },
  { k: "union", id: "t:input.ts#Sh", name: "Sh", tagField: "kind", variants: [{ tag: "r", record: "t:input.ts#R" }] },
  { k: "enum", id: "t:input.ts#E", name: "E", members: ["a"] },
  { k: "alias", id: "t:input.ts#ON", name: "ON", target: opt(NUM) },
] as unknown as TsirTypeDecl[]

const v = (name: string, type: TsirType): TsirExpr => e({ k: "var", ref: `l:${name}` }, type)
const UND = e({ k: "libConst", model: "lib:es/undefined#value" }, UNDEF)
const NUL = e({ k: "lit", value: null }, NULL)

const translated = (expr: TsirExpr, params: Readonly<Record<string, TsirType>>) => translateOne({ expr }, { types: TYPES, params })
const body = (expr: TsirExpr, params: Readonly<Record<string, TsirType>>): readonly string[] => translated(expr, params).bodyLines
const refusal = (expr: TsirExpr, params: Readonly<Record<string, TsirType>>) => translated(expr, params).outcome

const SUM = "TsLeanCorpus.Input.Sum_Prim"
const jsStr = (s: string): string => `(TsLean.JsString.ofUtf16 "${s}")`

describe("isUndef / isNull / isArray: decided by the operand's static type", () => {
  const test = (op: string, type: TsirType) => e({ k: "typeTest", op, arg: v("x", type), value: null }, BOOL)
  const decided = (op: string, type: TsirType): readonly string[] => body(test(op, type), { x: type })

  it("a list is an array, `undefined` is undefined, `null` is null; any other fixed kind is none of them, and a `void` may be any (T-P6-262)", () => {
    expect(decided("isArray", arr(NUM))).toEqual(["return true"])
    expect(decided("isArray", tup(NUM))).toEqual(["return true"])
    expect(decided("isArray", NUM)).toEqual(["return false"])
    expect(decided("isArray", UNDEF)).toEqual(["return false"])
    expect(decided("isUndef", UNDEF)).toEqual(["return true"])
    expect(refusal(test("isUndef", { k: "void" }), { x: { k: "void" } })).toMatchObject({ status: "refused", code: "TSL-E500", detail: expect.stringMatching(/^at 1:1: a value of type `void` is read, and it may be any value/) })
    expect(decided("isUndef", NULL)).toEqual(["return false"])
    expect(decided("isUndef", arr(NUM))).toEqual(["return false"])
    expect(decided("isNull", NULL)).toEqual(["return true"])
    expect(decided("isNull", UNDEF)).toEqual(["return false"])
    expect(decided("isNull", tup(NUM))).toEqual(["return false"])
  })

  it("an option is absent exactly when the test names its own absent value, and an array exactly when present over a list", () => {
    expect(decided("isUndef", opt(NUM))).toEqual(["return (x).isNone"])
    expect(decided("isNull", opt(NUM))).toEqual(["return false"])
    expect(decided("isNull", opt(NUM, "null"))).toEqual(["return (x).isNone"])
    expect(decided("isUndef", opt(NUM, "null"))).toEqual(["return false"])
    expect(decided("isArray", opt(arr(NUM)))).toEqual(["return (!(x).isNone)"])
    expect(decided("isArray", opt(NUM))).toEqual(["return false"])
  })

  it("an option whose payload answers like its absent value is decided `true` either way", () => {
    expect(decided("isUndef", opt(UNDEF))).toEqual(["return true"])
  })

  it("a type that does not fix the answer is refused TSL-E500, alone or as an option's payload", () => {
    const unknown = { k: "unknown" } as unknown as TsirType
    for (const type of [unknown, opt(unknown)]) {
      expect(refusal(test("isArray", type), { x: type })).toMatchObject({
        status: "refused",
        code: "TSL-E500",
        detail: `the type test \`isArray\` on a \`${type.k}\` value is not decided by its static type`,
      })
    }
  })

  it("an option absent as both `null` and `undefined` is left undecided: refused TSL-E500, never a guessed answer", () => {
    // The front end refuses that type (TSL-E123), so the tested value is read at an option the probe can declare.
    for (const op of ["isUndef", "isNull"]) {
      expect(refusal(test(op, opt(NUM, "both")), { x: opt(NUM) })).toMatchObject({
        status: "refused",
        code: "TSL-E500",
        detail: `the type test \`${op}\` on a \`option\` value is not decided by its static type`,
      })
    }
  })
})

describe("`===` with a union of primitive members: a match on the constructors (T-P6-08)", () => {
  const eq = (l: TsirExpr, r: TsirExpr, negate = false): TsirExpr => e({ k: "eq", strict: true, negate, l, r }, BOOL)
  const bound = (name: string, term: string, negate = false): readonly string[] => [`let ${name} ← ${term}`, negate ? `return (!${name})` : `return ${name}`]

  it("a number compares by JsNum.strictEq in the number arm, false in every other; the union's side is matched in place", () => {
    expect(body(eq(v("x", P), v("n", NUM)), { x: P, n: NUM })).toEqual(
      bound("eq_2", `(match x with | ${SUM}.string _ => pure false | ${SUM}.number eqx_1 => (TsLean.JsNum.strictEq eqx_1 n))`),
    )
    expect(body(eq(v("n", NUM), v("x", P)), { x: P, n: NUM })).toEqual(
      bound("eq_2", `(match x with | ${SUM}.string _ => pure false | ${SUM}.number eqx_1 => (TsLean.JsNum.strictEq n eqx_1))`),
    )
  })

  it("a string compares by value in the string arm; `!==` negates the bound test", () => {
    expect(body(eq(v("x", P), v("s", STR), true), { x: P, s: STR })).toEqual(
      bound("eq_2", `(match x with | ${SUM}.string eqx_1 => pure (eqx_1 == s) | ${SUM}.number _ => pure false)`, true),
    )
    // A string enum is a string.
    expect(body(eq(v("a", ref("E")), v("x", P)), { x: P, a: ref("E") })).toEqual(
      bound("eq_2", `(match x with | ${SUM}.string eqx_1 => pure (a == eqx_1) | ${SUM}.number _ => pure false)`),
    )
  })

  it("a value of a kind the union does not hold is unequal in every arm", () => {
    expect(body(eq(v("x", P), v("b", BOOL)), { x: P, b: BOOL })).toEqual(bound("eq_2", `(match x with | ${SUM}.string _ => pure false | ${SUM}.number _ => pure false)`))
    expect(body(eq(v("x", P), e({ k: "lit", value: { bigint: "1" } }, { k: "bigint" })), { x: P })).toEqual(
      bound("eq_2", `(match x with | ${SUM}.string _ => pure false | ${SUM}.number _ => pure false)`),
    )
  })

  it("a literal is compared at its own kind, not at the type recorded for it (a synthesised `switch` label)", () => {
    const at = (value: unknown) => e({ k: "lit", value }, P)
    expect(body(eq(v("x", P), at("a")), { x: P })).toEqual(
      bound("eq_2", `(match x with | ${SUM}.string eqx_1 => pure (eqx_1 == ${jsStr("a")}) | ${SUM}.number _ => pure false)`),
    )
    expect(body(eq(v("x", P), at(3)), { x: P })).toEqual(
      bound("eq_2", `(match x with | ${SUM}.string _ => pure false | ${SUM}.number eqx_1 => (TsLean.JsNum.strictEq eqx_1 (TsLean.JsNum.int 3)))`),
    )
    expect(body(eq(v("x", P), at(true)), { x: P })).toEqual(bound("eq_2", `(match x with | ${SUM}.string _ => pure false | ${SUM}.number _ => pure false)`))
  })

  it("a boolean-valued type test is a boolean even though it carries a string operand", () => {
    // `x === (typeof y === "string")`: the `typeTest` node's `value` is the tag it compares with, not its value.
    const isString = e({ k: "typeTest", op: "typeof", arg: v("s", STR), value: "string" }, BOOL)
    expect(body(eq(v("x", P), isString), { x: P, s: STR })).toEqual(bound("eq_2", `(match x with | ${SUM}.string _ => pure false | ${SUM}.number _ => pure false)`))
  })

  it("an optional union operand is unequal when absent and compared as its payload when present", () => {
    const OP = opt(P)
    expect(body(eq(v("x", OP), v("n", NUM)), { x: OP, n: NUM })).toEqual(
      bound("eq_3", `(match x with | some eqx_1 => (match eqx_1 with | ${SUM}.string _ => pure false | ${SUM}.number eqx_2 => (TsLean.JsNum.strictEq eqx_2 n)) | none => pure false)`),
    )
    expect(body(eq(v("n", NUM), v("x", OP)), { x: OP, n: NUM })).toEqual(
      bound("eq_3", `(match x with | some eqx_1 => (match eqx_1 with | ${SUM}.string _ => pure false | ${SUM}.number eqx_2 => (TsLean.JsNum.strictEq n eqx_2)) | none => pure false)`),
    )
  })

  it("two optional operands: present payloads compare, two absent ones are equal only when they are the same nil", () => {
    const OP = opt(P)
    expect(body(eq(v("x", OP), v("y", opt(NUM))), { x: OP, y: opt(NUM) })).toEqual(
      bound(
        "eq_4",
        `(match x, y with | some eqx_1, some eqy_2 => (match eqx_1 with | ${SUM}.string _ => pure false | ${SUM}.number eqx_3 => (TsLean.JsNum.strictEq eqx_3 eqy_2)) | none, none => pure true | _, _ => pure false)`,
      ),
    )
    expect(body(eq(v("x", OP), v("y", opt(NUM, "null"))), { x: OP, y: opt(NUM, "null") })).toEqual(
      bound(
        "eq_4",
        `(match x, y with | some eqx_1, some eqy_2 => (match eqx_1 with | ${SUM}.string _ => pure false | ${SUM}.number eqx_3 => (TsLean.JsNum.strictEq eqx_3 eqy_2)) | none, none => pure false | _, _ => pure false)`,
      ),
    )
  })

  it("two union operands: one match per side, the inner one inside each arm of the outer", () => {
    expect(body(eq(v("x", P), v("y", P)), { x: P, y: P })).toEqual(
      bound(
        "eq_4",
        `(match x with | ${SUM}.string eqx_1 => (match y with | ${SUM}.string eqx_2 => pure (eqx_1 == eqx_2) | ${SUM}.number _ => pure false) | ${SUM}.number eqx_1 => (match y with | ${SUM}.string _ => pure false | ${SUM}.number eqx_3 => (TsLean.JsNum.strictEq eqx_1 eqx_3)))`,
      ),
    )
  })

  it("an optional operand absent as both `null` and `undefined` (`TsLean.Nilable`, T-P6-56) is refused TSL-E500, on either side", () => {
    const OP = opt(P)
    const both = opt(P, "both")
    const refused = { status: "refused", code: "TSL-E500", detail: "`===` / `!==` of a `T | null | undefined` value with anything but `null` or `undefined` has no emission (test the nils first)" }
    expect(translated(eq(v("x", both), v("y", OP)), { x: both, y: OP }).outcome).toMatchObject(refused)
    expect(translated(eq(v("y", OP), v("x", both)), { x: both, y: OP }).outcome).toMatchObject(refused)
  })

  it("a value of no primitive kind against the union is refused TSL-E500", () => {
    expect(refusal(eq(v("x", P), v("a", arr(NUM))), { x: P, a: arr(NUM) })).toMatchObject({
      status: "refused",
      code: "TSL-E500",
      detail: "`===` of a union of primitive members with a value of no primitive kind has no emission",
    })
    expect(refusal(eq(v("a", arr(NUM)), v("x", P)), { x: P, a: arr(NUM) })).toMatchObject({ status: "refused", code: "TSL-E500" })
  })

  it("without a union operand the comparison is the plain one", () => {
    expect(body(eq(v("n", NUM), v("m", NUM)), { n: NUM, m: NUM })).toEqual(["return (n == m)"])
  })
})

describe("a strict comparison with a nil of a value that is never nullish is `false`", () => {
  const eq = (type: TsirType, nil: TsirExpr): TsirExpr => e({ k: "eq", strict: true, negate: false, l: v("x", type), r: nil }, BOOL)

  it("every primitive, collection, record, enum, tagged union and union of primitive members", () => {
    const kinds: readonly TsirType[] = [
      NUM,
      { k: "bigint" },
      STR,
      BOOL,
      { k: "lit", value: 1 } as TsirType,
      arr(NUM),
      tup(NUM),
      mapOf(STR, NUM),
      setOf(NUM),
      ref("R"),
      ref("E"),
      ref("Sh"),
      P,
    ]
    for (const type of kinds) {
      expect(body(eq(type, NUL), { x: type }), JSON.stringify(type)).toEqual(["return false"])
      expect(body(eq(type, UND), { x: type }), JSON.stringify(type)).toEqual(["return false"])
    }
  })

  it("an alias of an optional type may be absent: never decided `false`", () => {
    expect(body(eq(ref("ON"), UND), { x: ref("ON") })).not.toEqual(["return false"])
  })

  it("a reference to a type the program does not declare is not assumed non-nullish", () => {
    expect(refusal(eq(ref("Missing"), NUL), { x: ref("Missing") })).toMatchObject({ status: "refused" })
  })

  it("`a ?? b` with a left operand that is never nullish is `a`; one that may be absent is not", () => {
    const nullish = (type: TsirType): TsirExpr => e({ k: "logic", op: "nullish", l: v("x", type), r: v("y", type) }, type)
    expect(body(nullish(ref("Sh")), { x: ref("Sh"), y: ref("Sh") })).toEqual(["return x"])
    expect(body(nullish(ref("ON")), { x: ref("ON"), y: ref("ON") })).not.toEqual(["return x"])
  })
})

describe("for…of: the list it iterates and its binding's type", () => {
  const loop = (type: TsirType, binding: TsirType, use: TsirType = binding) =>
    translateOne(
      { stmts: [{ k: "forOf", binding: "l:y", iterable: v("xs", type), body: [{ k: "return", value: v("y", use) }], label: null } as unknown as TsirStmt, { k: "return", value: v("d", use) } as unknown as TsirStmt] },
      { types: TYPES, params: { xs: type, d: use }, result: use },
    ).bodyLines
  const header = (list: string): readonly string[] => [`for y in ${list} do`, "  return y", "return d"]

  it("an array's elements, as they are", () => {
    expect(loop(arr(STR), STR)).toEqual(header("xs"))
  })

  it("a set's values: the key constructor of the element's kind", () => {
    expect(loop(setOf(STR), STR)).toEqual(header("(_root_.List.filterMap (fun k => match k with | TsLean.JsKey.str x => some x | _ => none) (TsLean.JsSet.values xs))"))
    expect(loop(setOf(NUM), NUM)).toEqual(header("(_root_.List.filterMap (fun k => match k with | TsLean.JsKey.num x => some x | _ => none) (TsLean.JsSet.values xs))"))
  })

  it("a string's code points: a surrogate pair is one element, every other code unit its own", () => {
    const step =
      "(fun (x : _root_.UInt16) (o : _root_.List (_root_.List _root_.UInt16)) => match o with | [k] :: v => if (55296 : _root_.UInt16) ≤ x ∧ x ≤ 56319 ∧ (56320 : _root_.UInt16) ≤ k ∧ k ≤ 57343 then [x, k] :: v else [x] :: o | _ => [x] :: o)"
    expect(loop(STR, STR)).toEqual(header(`(_root_.List.map (fun x => TsLean.JsString.ofUnits x.toArray) (_root_.List.foldr ${step} [] xs.units.toList))`))
  })

  it("a map's entries as `[key, value]` pairs, keyed by the map's key kind", () => {
    const pair = tup(STR, NUM)
    expect(loop(mapOf(STR, NUM), pair)).toEqual(header("(_root_.List.filterMap (fun o => match o with | (TsLean.JsKey.str k, v) => some (k, v) | _ => none) (TsLean.JsMap.entriesOf xs))"))
    expect(loop(mapOf(NUM, NUM), tup(NUM, NUM))).toEqual(header("(_root_.List.filterMap (fun o => match o with | (TsLean.JsKey.num k, v) => some (k, v) | _ => none) (TsLean.JsMap.entriesOf xs))"))
  })

  it("an element that is itself optional, of an array or a set, read at its payload, is unwrapped like a narrowed local", () => {
    const unwrapped = (list: string): readonly string[] => [
      `for y in ${list} do`,
      "  let y_some_1 ← y.getDM (TsLean.failModel TsLean.ModelError.unsupported)",
      "  return y_some_1",
      "return d",
    ]
    expect(loop(arr(opt(STR)), STR, STR)).toEqual(unwrapped("xs"))
    expect(loop(setOf(opt(STR)), STR, STR)).toEqual(unwrapped("(_root_.List.filterMap (fun k => match k with | TsLean.JsKey.str x => some x | _ => none) (TsLean.JsSet.values xs))"))
  })

  it("any other iterable is refused TSL-E500", () => {
    const outcome = translateOne(
      { stmts: [{ k: "forOf", binding: "l:y", iterable: v("xs", tup(NUM)), body: [], label: null } as unknown as TsirStmt] },
      { types: TYPES, params: { xs: tup(NUM) } },
    ).outcome
    expect(outcome).toMatchObject({ status: "refused", code: "TSL-E500", detail: "`for…of` over a `tuple` value has no emission (arrays, sets, strings and maps only)" })
  })
})

describe("member reads: `length` rows and optional fields", () => {
  const field = (type: TsirType, name: string, result: TsirType, optionalChain = false): TsirExpr => e({ k: "field", obj: v("x", type), name, optionalChain }, result)
  const read = (type: TsirType, name: string, result: TsirType, optionalChain = false): readonly string[] => body(field(type, name, result, optionalChain), { x: type })

  it("`length` of an array or a string is its row; of a record, its field", () => {
    expect(read(arr(NUM), "length", NUM)).toEqual(["return (TsLean.Array.length x)"])
    expect(read(STR, "length", NUM)).toEqual(["return (TsLean.JsString.length x)"])
    expect(read({ k: "lit", value: "ab" } as TsirType, "length", NUM)).toEqual(["return (TsLean.JsString.length x)"])
    expect(read(ref("R"), "length", NUM)).toEqual(["return x.length"])
  })

  it("under an optional chain the row or the projection is mapped over the option", () => {
    expect(read(opt(arr(NUM)), "length", opt(NUM), true)).toEqual(["return (_root_.Option.map TsLean.Array.length x)"])
    expect(read(opt(STR), "length", opt(NUM), true)).toEqual(["return (_root_.Option.map TsLean.JsString.length x)"])
    expect(read(opt(ref("R")), "length", opt(NUM), true)).toEqual(["return (_root_.Option.map (fun o => o.length) x)"])
  })

  it("an optional field (declared `?` or of an option type) is bound under a chain, a required one mapped", () => {
    expect(read(opt(ref("R")), "k", opt(NUM), true)).toEqual(["return (_root_.Option.bind x (fun o => o.k))"])
    expect(read(opt(ref("R")), "m", opt(NUM), true)).toEqual(["return (_root_.Option.bind x (fun o => o.m))"])
    expect(read(opt(ref("R")), "a", opt(NUM), true)).toEqual(["return (_root_.Option.map (fun o => o.a) x)"])
  })

  it("an optional field read at its value type is unwrapped; a required one or one read as an option is read as is", () => {
    expect(read(ref("R"), "k", NUM)).toEqual(["let k_some_1 ← x.k.getDM (TsLean.failModel TsLean.ModelError.unsupported)", "return k_some_1"])
    expect(read(ref("R"), "m", NUM)).toEqual(["let m_some_1 ← x.m.getDM (TsLean.failModel TsLean.ModelError.unsupported)", "return m_some_1"])
    expect(read(ref("R"), "a", NUM)).toEqual(["return x.a"])
    expect(read(ref("R"), "k", opt(NUM))).toEqual(["return x.k"])
  })
})
