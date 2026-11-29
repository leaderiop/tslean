import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirType } from "../src/schema.ts"
import { BUILTIN_FLOW_FACTS, builtinRef, builtinRow, declResolver, deriveLibCallForm, memberResultOf, ownResultOf, selectForm } from "../src/builtins/index.ts"

/** T-BLT-31 (C03.38, D-03 §3): a member call on the payload of an optional chain. The form is selected on the payload,
 * the member's own result is `memberResultOf`'s (row plus types, never "strip `undefined` off the chain type"), and the
 * flow facts type the call's arguments from the payload. */

const NUM: TsirType = { k: "num" }
const BOOL: TsirType = { k: "bool" }
const STR: TsirType = { k: "str" }
const UNDEF: TsirType = { k: "undef" }
const opt = (some: TsirType): TsirType => ({ k: "option", some, none: "undef" })
const arr = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: false })
const fn = (params: readonly TsirType[], result: TsirType): TsirType => ({ k: "fn", params, result, throws: null }) as TsirType
const SPAN = { file: "t.ts", start: 0, end: 0, line: 1, column: 1 }
const types = declResolver(new Map())
const v = (ref: string, type: TsirType): TsirExpr => ({ k: "var", ref, type, span: SPAN }) as unknown as TsirExpr
const lambda = (type: TsirType): TsirExpr => ({ k: "lambda", params: [], body: v("l:b", NUM), captures: [], type, span: SPAN }) as unknown as TsirExpr

type LibCall = Extract<TsirExpr, { readonly k: "libCall" }>
const libCall = (member: string, form: string | null, receiver: TsirType, args: readonly TsirExpr[], type: TsirType, owner = "Array"): LibCall =>
  ({ k: "libCall", model: `lib:es/${owner}#prototype.${member}`, form, receiver: v("l:o", receiver), args, type, span: SPAN }) as unknown as LibCall
const refOf = (owner: string, member: string) => builtinRef(`lib:es/${owner}#prototype.${member}` as never)!

describe("selectForm and deriveLibCallForm agree on a payload receiver", () => {
  it.each([
    ["includes", "Array.includes:num", arr(NUM), [v("l:x", NUM)], opt(BOOL), "Array"],
    ["slice", "Array.slice", arr(NUM), [v("l:x", NUM)], opt(arr(NUM)), "Array"],
    ["map", "Array.map", arr(NUM), [lambda(fn([NUM], NUM))], opt(arr(NUM)), "Array"],
    ["find", "Array.find", arr(NUM), [lambda(fn([NUM], BOOL))], opt(NUM), "Array"],
    ["has", "Set.has", { k: "set", elem: STR } as TsirType, [v("l:k", STR)], opt(BOOL), "Set"],
    ["split", "String.split", STR, [v("l:s", STR)], opt(arr(STR)), "String"],
  ] as const)("%s on `P | undefined` derives %s, the form the payload call selects", (member, form, payload, args, chainType, owner) => {
    const call = libCall(member, form, opt(payload), args, chainType, owner)
    const derived = deriveLibCallForm(call, types)
    expect(derived).toMatchObject({ k: "form", form: { id: form } })
    const ref = refOf(owner, member)
    const onPayload = selectForm(builtinRow(ref), { receiver: payload, args: args.map((a) => (a as { type: TsirType }).type), result: memberResultOf({ ref }, payload, args.map((a) => (a as { type: TsirType }).type), chainType, types) }, types)
    expect(onPayload).toMatchObject({ k: "form", form: { id: form } })
    // the option itself is no receiver any form accepts
    expect(selectForm(builtinRow(ref), { receiver: opt(payload), args: args.map((a) => (a as { type: TsirType }).type), result: chainType }, types).k).toBe("unmodelled")
  })
})

describe("memberResultOf: the member's own result, from the row and the types", () => {
  it.each([
    ["Array", "find"],
    ["Array", "findLast"],
    ["Array", "at"],
    ["Array", "pop"],
    ["Array", "shift"],
    ["Map", "get"],
    ["String", "at"],
  ])("%s#%s returns an option for every instantiation: the chain's type is the member's (flatten)", (owner, member) => {
    expect(ownResultOf(refOf(owner, member))).toBe("option")
    expect(memberResultOf({ ref: refOf(owner, member) }, arr(NUM), [], opt(NUM))).toEqual(opt(NUM))
  })

  it("reduce answers its accumulator: a `number` seed is wrapped, a `number | undefined` one is the member's own option", () => {
    const ref = refOf("Array", "reduce")
    expect(ownResultOf(ref)).toBe("seed")
    expect(memberResultOf({ ref }, arr(NUM), [fn([NUM, NUM], NUM), NUM], opt(NUM))).toEqual(NUM)
    // `reduce<number | undefined>((acc, x) => (acc === undefined ? x : acc + x), undefined)`: the callback returns
    // `number`, the accumulator is `number | undefined`, and so is the chain: NOT the stripped `number`.
    expect(memberResultOf({ ref }, arr(NUM), [fn([opt(NUM), NUM], NUM), UNDEF], opt(NUM))).toEqual(opt(NUM))
    // no callback type: the seed's
    expect(memberResultOf({ ref }, arr(NUM), [NUM, opt(NUM)], opt(NUM))).toEqual(opt(NUM))
  })

  it("every other row's result is the chain's payload; a `void` chain is the member's own", () => {
    expect(ownResultOf(refOf("Array", "includes"))).toBe("plain")
    expect(memberResultOf({ ref: refOf("Array", "includes") }, arr(NUM), [NUM], opt(BOOL))).toEqual(BOOL)
    expect(memberResultOf({ ref: refOf("Set", "has") }, { k: "set", elem: STR } as TsirType, [STR], opt(BOOL))).toEqual(BOOL)
    expect(memberResultOf({ ref: refOf("String", "split") }, STR, [STR], opt(arr(STR)))).toEqual(arr(STR))
    expect(memberResultOf({ ref: refOf("Array", "forEach") }, arr(NUM), [], { k: "void" })).toEqual({ k: "void" })
  })
})

/** The leading parameters and the result of a callback's calling type (the row passes more parameters than these). */
const calling = (t: TsirType | undefined, n: number) => (t?.k === "fn" ? { params: t.params.slice(0, n), result: t.result } : t)

describe("parameterTypes types the arguments of a call on a chain's payload", () => {
  it("a `map` callback is called at the payload's element", () => {
    const call = libCall("map", "Array.map", opt(arr(NUM)), [lambda(fn([NUM], STR))], opt(arr(STR)))
    const [cb] = BUILTIN_FLOW_FACTS.parameterTypes(call)!
    expect(calling(cb, 1)).toEqual({ params: [NUM], result: STR })
  })

  it("a `reduce` callback's accumulator is the member's result, not the chain's", () => {
    // `o?.a.reduce((acc, x) => acc + x, 0)`: chain `number | undefined`, member `number`
    const call = libCall("reduce", "Array.reduce", opt(arr(NUM)), [lambda(fn([NUM, NUM], NUM)), v("l:z", NUM)], opt(NUM))
    const [cb, seed] = BUILTIN_FLOW_FACTS.parameterTypes(call)!
    expect(calling(cb, 2)).toEqual({ params: [NUM, NUM], result: NUM })
    expect(seed).toEqual(NUM)
    // `o?.a.reduce<number | undefined>(…, undefined)`: the accumulator is the option
    const optional = libCall("reduce", "Array.reduce", opt(arr(NUM)), [lambda(fn([opt(NUM), NUM], NUM)), v("l:u", UNDEF)], opt(NUM))
    const [ocb, oseed] = BUILTIN_FLOW_FACTS.parameterTypes(optional)!
    expect(calling(ocb, 2)).toEqual({ params: [opt(NUM), NUM], result: opt(NUM) })
    expect(oseed).toEqual(opt(NUM))
  })

  it("a plain receiver is typed as before (no chain: the call's type is the member's)", () => {
    const call = libCall("reduce", "Array.reduce", arr(NUM), [lambda(fn([NUM, NUM], NUM)), v("l:z", NUM)], NUM)
    const [cb, seed] = BUILTIN_FLOW_FACTS.parameterTypes(call)!
    expect(calling(cb, 2)).toEqual({ params: [NUM, NUM], result: NUM })
    expect(seed).toEqual(NUM)
  })
})
