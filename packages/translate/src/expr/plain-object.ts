import { unaliased } from "@ts-lean/tsir"
import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { declResolver } from "@ts-lean/tsir/builtins"
import { NARROW_FAIL } from "../convert.ts"
import { app, ident, raw } from "../leandoc.ts"
import type { LeanDoc } from "../leandoc.ts"
import { jsStringTerm } from "../print.ts"
import { refuse } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"
import { chainPayload } from "./declared-types.ts"
import type { MapType } from "./declared-types.ts"
import { arg, bindMonadic, declsOf, indentBlock, render } from "./emission.ts"
import type { Emission } from "./emission.ts"
import { emitExpr } from "./emit.ts"
import { chainOption } from "./optional-chain.ts"

/** `o[k]`, `o.k`, `o?.[k]`, `o?.k` of a string-keyed plain object (T-P2-158): `TsLean.JsMap.ownGetM`, the own value, a key
 * the object does not own `none` (`undefined`), and a key it does not own that `Object.prototype` defines (`toString`,
 * `constructor`, `__proto__`, …) a model failure. The read's type decides the result: an option-typed read (the
 * `noUncheckedIndexedAccess` type, an optional chain, a value type `V | undefined`) keeps the option, joined once when the
 * value is itself an option (one `undefined` in JavaScript); a read typed as the value (the flag off, where the front
 * kept it) narrows it, an absent key a model failure, never a wrong value. With `unwrap` false the option is kept for the
 * caller (`const x = o[k]`). A read at a type narrowed from the value type, and a value `V | null` (whose `null` the absent
 * `undefined` would join), are refused. An optional-chain receiver evaluates the key only when present. */
export function emitPlainObjectRead(receiver: TsirExpr, map: MapType, key: { readonly name: string } | { readonly expr: TsirExpr }, readType: TsirType, ctx: DeclarationScope, unwrap: boolean): Emission {
  const decls = declsOf(ctx)
  const value = unaliased(map.value, decls)
  if (value.k === "option" && value.none !== "undef") {
    return refuse("TSL-E500", "a property read of a string-keyed plain object whose values are `V | null` has no emission: `null` and the absent `undefined` would become one value")
  }
  const read = unaliased(readType, decls)
  const readPayload = read.k === "option" ? unaliased(read.some, decls) : read
  const valuePayload = value.k === "option" ? unaliased(value.some, decls) : value
  if (JSON.stringify(readPayload) !== JSON.stringify(valuePayload)) {
    return refuse("TSL-E500", "a property read of a string-keyed plain object at a type narrowed from its value type has no emission: the own-property read yields the value type")
  }
  const types = declResolver(decls)
  const obj = chainOption(emitExpr(receiver, ctx), receiver.type, types)
  const k: Emission = "name" in key ? { bindings: [], doc: raw(jsStringTerm(key.name)) } : emitExpr(key.expr, ctx)
  const lookup = (o: LeanDoc): string => `TsLean.JsMap.ownGetM ${arg(o)} ${arg(k.doc)}`
  let bindings: readonly string[]
  let found: string
  if (chainPayload(receiver.type, types) === undefined) {
    const own = bindMonadic("own", lookup(obj.doc), ctx)
    bindings = [...obj.bindings, ...k.bindings, own.binding]
    found = own.name
  } else {
    // `o?.[k]`: an absent receiver is an absent property, and the key is not evaluated (as `emitIndex` does).
    const present = ctx.names.fresh("present")
    const own = bindMonadic("own", "", ctx)
    bindings = [
      ...obj.bindings,
      `${own.binding}match ${render(obj.doc)} with`,
      `  | some ${present} => do`,
      ...indentBlock([...k.bindings, lookup(ident(present))], 4),
      "  | none => pure none",
    ]
    found = own.name
  }
  const option: LeanDoc = value.k === "option" ? app(ident("_root_.Option.join"), ident(found)) : ident(found)
  if (!unwrap || read.k === "option") return { bindings, doc: option }
  const some = bindMonadic("own_some", `${arg(option)}.getDM (${NARROW_FAIL})`, ctx)
  return { bindings: [...bindings, some.binding], doc: ident(some.name) }
}
