import { baseTypeOf, isUnknownType } from "@ts-lean/tsir"
import type { TsirExpr } from "@ts-lean/tsir"
import { declResolver } from "@ts-lean/tsir/builtins"
import { arg, bindMonadic, declsOf, indentBlock, render } from "../emission.ts"
import type { Emission } from "../emission.ts"
import { app, ident, lambda } from "../leandoc.ts"
import type { LeanDoc } from "../leandoc.ts"
import { refuse } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"
import { carrierAt, emitAbsentableRead } from "./absentable.ts"
import { chainPayload, isNumberPayload, mapReceiver, plainObjectOf, presentType, receiverTuple, typeName } from "./declared-types.ts"
import { absentElement, chainOption, elementOptionOf, flattenOption, withNilsOf } from "./optional-chain.ts"
import { emitPlainObjectRead } from "./plain-object.ts"
import { emitTupleRead } from "./tuple.ts"

/** `a[i]` / `s[i]` (T-BLT-13): the bracket read is a property lookup, so it is
 * `TsLean.Array.getIndex` / `TsLean.JsString.get` (pure `Option`: a negative,
 * fractional, `NaN`, infinite or out-of-range index is `undefined`), never the
 * `.at()` models (a negative index counts from the end there; their rows are in `facade.ts`).
 * The read is pure, so it binds nothing itself; the operands keep their own
 * bindings. With `unwrap` the option is narrowed to the element type the
 * front-end assigned; without it the option is kept (`const x = a[i]; if (x ===
 * undefined) …` compares the option itself). */
export function emitIndex(expr: Extract<TsirExpr, { readonly k: "index" }>, ctx: DeclarationScope, unwrap: boolean): Emission {
  const tuple = receiverTuple(expr.arr.type, ctx)
  if (tuple !== undefined) return emitTupleRead(expr, tuple, ctx, unwrap)
  // `o[k]` of a string-keyed plain object (the `map` marked `plain`) is its own-property read (T-P2-158). An ES `Map` (no
  // marker) has no element read (T-P2-143): `getIndex` on a `JsMap` does not elaborate.
  const plainObject = plainObjectOf(expr.arr.type, ctx)
  if (plainObject !== undefined) return emitPlainObjectRead(expr.arr, plainObject, { expr: expr.index }, expr.type, ctx, unwrap)
  if (mapReceiver(expr.arr.type, ctx)) {
    return refuse("TSL-E500", "an element read `[…]` of an ES `Map` value has no emission: a `Map` holds its entries apart from its properties (`get` reads an entry)")
  }
  const types = declResolver(declsOf(ctx))
  const arr = chainOption(ctx.emit.expr(expr.arr, ctx), expr.arr.type, types)
  const idx = ctx.emit.expr(expr.index, ctx)
  // `v[k]` of an `unknown` value the checker narrowed to an object, at a string key (T-P0-45): its own property
  // (`TsLean.Unknown.getProp`); a key it does not own reads the prototype chain, a model failure.
  if (isUnknownType(expr.arr.type)) {
    const bound = bindMonadic("prop", `TsLean.Unknown.getProp ${arg(arr.doc)} ${arg(idx.doc)}`, ctx)
    return carrierAt({ bindings: [...arr.bindings, ...idx.bindings, bound.binding], doc: ident(bound.name) }, expr.type, ctx)
  }
  // `o?.a[i]`: the receiver is the chain's `T | undefined` (the checker accepts
  // the plain `[i]` only because the chain short-circuits). An absent receiver
  // is an absent element, and the index is not evaluated (T-BLT-10). Either nil of a `T | null | undefined` is that absent
  // receiver (`chainOption`, T-P6-207).
  const payload = chainPayload(expr.arr.type, types)
  const chained = payload !== undefined
  const receiver = baseTypeOf(payload ?? expr.arr.type, declsOf(ctx))
  // Only a string and an array have elements, at a number: a key of anything else, or a string key, names a property, which a
  // type predicate may claim (`x["z"]`, T-P6-244).
  if (!["str", "array"].includes(receiver.k) || !isNumberPayload(presentType(expr.index.type, ctx))) {
    const key = expr.index.k === "lit" ? JSON.stringify(expr.index.value) : "…"
    return refuse("TSL-E500", `the read \`[${key}]\` of a \`${typeName(receiver, ctx)}\` has no emission: a string and an array are read at a number, and nothing else is read by a key`)
  }
  const fn = receiver.k === "str" ? "TsLean.JsString.get" : "TsLean.Array.getIndex"
  // `xs: (W | undefined)[]`: `getIndex` is `Option (Option W)`, and an element `undefined` and an index out of range are
  // one JavaScript value, so the read is joined here, once, for the plain, the chained and the effectful form below. An element
  // `null` stays another value: the read is then a `TsLean.Nilable`, in which an absent receiver is `undefined` too.
  const elementOption = elementOptionOf(expr.arr.type, types, "an array index read")
  const element = (a: LeanDoc, i: LeanDoc): LeanDoc => flattenOption(app(ident(fn), a, i), elementOption)
  let bindings: readonly string[]
  let read: LeanDoc
  if (!chained) {
    bindings = [...arr.bindings, ...idx.bindings]
    read = element(arr.doc, idx.doc)
  } else if (idx.bindings.length === 0) {
    const present = ctx.names.fresh("present")
    bindings = arr.bindings
    const at = lambda([present], element(ident(present), idx.doc))
    const absent = absentElement(elementOption)
    read = absent === "none" ? app(ident("_root_.Option.bind"), arr.doc, at) : app(ident("_root_.Option.elim"), arr.doc, ident(absent), at)
  } else {
    // The index has bindings (it can fail): they run only on a present receiver.
    const present = ctx.names.fresh("present")
    const at = bindMonadic("idx", "", ctx)
    bindings = [
      ...arr.bindings,
      `${at.binding}match ${render(arr.doc)} with`,
      `  | some ${present} => do`,
      ...indentBlock([...idx.bindings, `pure ${arg(element(ident(present), idx.doc))}`], 4),
      `  | none => pure ${absentElement(elementOption)}`,
    ]
    read = ident(at.name)
  }
  return emitAbsentableRead(expr, withNilsOf({ bindings, doc: read }, elementOption, expr.type, !unwrap, types, ctx), ctx, unwrap)
}
