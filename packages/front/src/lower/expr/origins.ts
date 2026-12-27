import { builtinRefOfOrigin, builtinRow, constructorOriginName, globalOriginName } from "@ts-lean/tsir/builtins"
import { isEsGlobalAt } from "../../origin.ts"
import { SyntaxKind, certain } from "../../tsapi.ts"
import type { Node } from "../../tsapi.ts"
import { isErrorClassShape, programClassOf, recordClassShape } from "../../types.ts"
import type { LowerContext } from "../context.ts"

/* The library constructor or global function a callee names, by symbol. */

/** The ES constructor a `new X` target names: `X` is a bare identifier that is the library's own
 * global by symbol (a local `Map` is an ordinary class, T-P0-54), and the origin is the constructor
 * row of the global (`X`'s `constructor` member). `resolveOrigin` gives a bare global no origin (it has no parent symbol), so
 * the constructor origin is built here, from the symbol's name and never from the spelling. */
export function esConstructorOrigin(ctx: LowerContext, target: Node): { readonly k: "lib"; readonly name: string } | undefined {
  const name = esGlobalName(ctx, target)
  return name === undefined ? undefined : { k: "lib", name: constructorOriginName(name) }
}

/** The constructor row `new C(…)` runs when `C` is an error class of the program (T-P6-06, `recordClassShape`): a class that
 * extends `Error` or a NativeError, directly or through other such classes, and adds nothing to the instance. Its
 * implicit (or only forwarding) constructor runs the native constructor's steps with the native prototype's `name`
 * (ECMA-262 §20.5.1.1, §10.2.1.3 step 6.a: a derived class's constructor calls its base's), so the call is the native
 * constructor's call and builds the same modelled error value. `undefined` for any other callee. */
export function errorClassConstructorOrigin(ctx: LowerContext, callee: Node): { readonly k: "lib"; readonly name: string } | undefined {
  if (callee.kind !== SyntaxKind.Identifier) return undefined
  const symbol = certain(() => ctx.adapter.symbolAt(callee))
  if (symbol === undefined) return undefined
  const program = programClassOf(ctx, certain(() => ctx.adapter.canonicalSymbol(symbol)))
  if (program === undefined) return undefined
  const shape = recordClassShape(program.file, program.declaration, ctx)
  return isErrorClassShape(shape) ? { k: "lib", name: constructorOriginName(shape.error) } : undefined
}

/** The name of the ES library global a bare identifier is, by its symbol (`isEsGlobalAt`), never by its spelling; `undefined`
 * for any other node (a local, an import, a member access). */
export function esGlobalName(ctx: LowerContext, target: Node): string | undefined {
  if (target.kind !== SyntaxKind.Identifier || !isEsGlobalAt(ctx.adapter, target)) return undefined
  const symbol = certain(() => ctx.adapter.symbolAt(target))
  if (symbol === undefined) return undefined
  const canonical = certain(() => ctx.adapter.canonicalSymbol(symbol))
  return ctx.adapter.symbolName(canonical)
}

/** The global function a bare callee names (`parseInt(s)`, `String(n)`, T-P6-18): the callee is an identifier that is the
 * library's own global by symbol (a local or imported `parseInt` is an ordinary function, ADR-EL-005), and the origin is
 * the row of the global object named by the symbol's name, never by the spelling. Only a row the catalogue gives a form
 * is reached: every other global binding (`encodeURI`, `Date()`, …) keeps its `TSL-E213` refusal. `resolveOrigin` gives
 * a global function no origin (it has no parent symbol), so the origin is built here. */
export function esGlobalFunctionOrigin(ctx: LowerContext, callee: Node): { readonly k: "lib"; readonly name: string } | undefined {
  const name = esGlobalName(ctx, callee)
  if (name === undefined) return undefined
  const origin = { k: "lib" as const, name: globalOriginName(name) }
  const ref = builtinRefOfOrigin(origin)
  return ref !== undefined && builtinRow(ref).forms.length > 0 ? origin : undefined
}
