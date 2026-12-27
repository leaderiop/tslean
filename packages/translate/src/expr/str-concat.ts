import { pushAll, typeTable } from "@ts-lean/tsir"
import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { arg, bindMonadic, declsOf, ifThen } from "../emission.ts"
import type { Emission } from "../emission.ts"
import { decided, raw } from "../leandoc.ts"
import { jsStringTerm, leanStringLiteral } from "../print.ts"
import { refuse } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"
import { appended } from "./flat-chains.ts"

/* String concatenation, and the text of one part of it. */

/** The concatenation of strings and of what a template converts to one. */
export function emitStrConcat(expr: Extract<TsirExpr, { readonly k: "strConcat" }>, ctx: DeclarationScope): Emission {
  const bindings: string[] = []
  const parts = concatenated(expr).map((part) => {
    const e = ctx.emit.expr(part, ctx)
    pushAll(bindings, e.bindings)
    const s = stringPart(arg(e.doc), part.type, ctx)
    if (s === undefined) return refuse("TSL-E500", `a \`${part.type.k}\` value in a string concatenation has no exact ToString in the model`)
    if (s.monadic === undefined) return arg(raw(s.pure))
    const bound = bindMonadic("str", s.monadic, ctx)
    bindings.push(bound.binding)
    return `(TsLean.JsString.ofUtf16 ${bound.name})`
  })
  return { bindings, doc: raw(appended(parts)) }
}

/** The parts of a concatenation. One that starts with a concatenation (`a + b + c`) takes its parts for its own, which gives the
 * same term and one list for {@link joined} to split. */
function concatenated(expr: Extract<TsirExpr, { readonly k: "strConcat" }>): readonly TsirExpr[] {
  // From the last parts to the first. A template has any number of parts: they are never the arguments of one call.
  const groups: (readonly TsirExpr[])[] = []
  let e = expr
  for (;;) {
    const first = e.parts[0]
    if (first?.k !== "strConcat") return [...groups, e.parts].reverse().flat()
    groups.push(e.parts.slice(1))
    e = first
  }
}

/** A part of a string concatenation as a `JsString` (ECMA-262 §7.1.17
 * ToString): `pure` a pure `JsString` term, or `monadic` a `JsResult ε
 * String` term to bind first (a number: `JsNum.toJsString`, exact for an
 * integer and the named values, a model failure for the value-erased `frac`
 * and an unsafe integer — never a guessed string). */
export function stringPart(term: string, type: TsirType, ctx: DeclarationScope, entered: ReadonlySet<string> = new Set()): { readonly pure: string; readonly monadic?: undefined } | { readonly pure?: undefined; readonly monadic: string } | undefined {
  const str = jsStringTerm
  switch (type.k) {
    case "str":
      return { pure: term }
    case "num":
      return { monadic: `TsLean.JsNum.toJsString ${term}` }
    case "bool":
      return { pure: `(${ifThen(decided(raw(term)))} ${str("true")} else ${str("false")})` }
    case "bigint":
      return { pure: `(TsLean.JsString.ofUtf16 (_root_.Int.repr ${term}))` }
    case "lit":
      return typeof type.value === "string" ? { pure: term } : typeof type.value === "number" ? { monadic: `TsLean.JsNum.toJsString ${term}` } : stringPart(term, { k: "bool" }, ctx, entered)
    case "undef":
    case "void":
      return { pure: str("undefined") }
    case "null":
      return { pure: str("null") }
    case "option": {
      if (type.none === "both") return undefined
      const absent = type.none === "null" ? "null" : "undefined"
      // A fresh binder (T-P2-116), never a fixed `v` that could capture a source `v`.
      const payload = ctx.names.fresh("present")
      const some = stringPart(payload, type.some, ctx, entered)
      if (some === undefined) return undefined
      const present = some.monadic !== undefined ? some.monadic : `pure (${some.pure}).toString`
      if (some.monadic === undefined) return { pure: `(match ${term} with | some ${payload} => ${some.pure} | none => ${str(absent)})` }
      return { monadic: `(match ${term} with | some ${payload} => ${present} | none => pure ${leanStringLiteral(absent)})` }
    }
    case "ref": {
      // Through the declaration lens (T-VAL-08). An alias-only cycle, an unknown id, a record or a union has no string
      // part; `entered` (the refs already expanded) stops a type recursive through an alias and an option.
      if (entered.has(type.decl)) return undefined
      const resolved = typeTable(declsOf(ctx)).resolve(type)
      if (resolved.k === "decl") return resolved.decl.k === "enum" ? { pure: term } : undefined
      if (resolved.k === "type") return stringPart(term, resolved.ty, ctx, new Set([...entered, type.decl]))
      return undefined
    }
    default:
      return undefined
  }
}
