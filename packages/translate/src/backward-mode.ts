import type { Place, TsirExpr, TsirFunction } from "@ts-lean/tsir"
import { assertNever, refuse } from "./refusal.ts"
import type { ProgramIndex } from "./program.ts"
import type { DeclarationScope } from "./scope.ts"
import { mangleIdent } from "./names.ts"

/** Backward functions as a mode of the main emitter (T-OUT-03, ADR-EL-012, D-10 §9; spec 007 §4 R-UniqueParam, §8
 * R-ThrowPath).
 *
 * A function that writes into a parameter it uniquely owns is emitted as `def f … : JsResult (E × P) (R × P)`:
 * `R` is the result, `P` the tuple of the mutated parameters' values at the point of completion (parameter order), and
 * `E × P` the throw channel, because JavaScript preserves a partial mutation. A caller settles the call
 * (`TsLean.Backward.settle`), writes `P` back into every argument that is a place, and continues with the result (or
 * rethrows the error, with its own post-state when it is a backward function itself). A forward call that can throw,
 * made inside a backward function, is `TsLean.Backward.lift … post`.
 *
 * This module is the ONE place that decides the mode ({@link backwardModeOf}) and what a call writes back
 * ({@link writeBacksOf}): callee emission, caller emission and the oracle read it, never recompute it. */

type CallExpr = Extract<TsirExpr, { readonly k: "call" }>

/** The mode a function is emitted in. */
export type FunctionMode =
  /** No parameter is written: a forward `def`. */
  | { readonly k: "forward" }
  /** Every written parameter is proven uniquely owned and does not escape: the parameters, in parameter order. */
  | { readonly k: "backward"; readonly mutated: readonly string[] }
  /** A written parameter is not proven uniquely owned at every call site, or escapes: `TSL-E501`. */
  | { readonly k: "refused"; readonly detail: string }

/** The mode of `fn` (spec 007 §2: `mutatesParams` lists a parameter only when a place below it is written; §4: a
 * parameter satisfying R-UniqueParam is in `ownedLocals`; §3: an escaping one is in `escapingLocals`). */
export function backwardModeOf(fn: TsirFunction): FunctionMode {
  if (fn.effects.mutatesParams.length === 0) return { k: "forward" }
  const written = new Set(fn.effects.mutatesParams.map(String))
  const owned = new Set((fn.ownership?.ownedLocals ?? []).map(String))
  const escaping = new Set((fn.ownership?.escapingLocals ?? []).map(String))
  const params = fn.params.filter((p) => written.has(String(p.id)))
  const stray = [...written].filter((id) => !fn.params.some((p) => String(p.id) === id))
  if (stray.length > 0) return { k: "refused", detail: `its effect summary writes ${stray.map((id) => `\`${id}\``).join(", ")}, which is not a parameter` }
  for (const p of params) {
    const id = String(p.id)
    if (escaping.has(id)) return { k: "refused", detail: `writes its parameter \`${p.name}\` (${id}), which escapes (spec 007 §3): its update cannot be returned to one caller` }
  }
  for (const p of params) {
    const id = String(p.id)
    if (!owned.has(id)) return { k: "refused", detail: `writes its parameter \`${p.name}\` (${id}), which is not proven uniquely owned at every call site (spec 007 §4 R-UniqueParam)` }
  }
  return { k: "backward", mutated: params.map((p) => String(p.id)) }
}

/** The state a declaration emitted in backward mode carries through its emission. */
export interface BackwardState {
  /** The ids of the mutated parameters, in parameter order. */
  readonly mutated: readonly string[]
  /** The error type of the forward rule (`ε`, `TsLean.TslValue`, or the declared thrown type): `E` of `E × P`. */
  readonly errBase: string
  /** `P`: the mutated parameters' Lean types, as one product (`A`, `A × B`). */
  readonly postType: string
  /** Does `return v` of this frame leave the backward function? `false` inside a lambda: a lambda's `return` is its
   * own, but its `throw` still carries the post-state its enclosing function has at that point. */
  readonly returns: boolean
}

/** The error type a thrown value is encoded at (`E`, not `E × P`). */
export const thrownErrName = (ctx: DeclarationScope): string => ctx.backward?.errBase ?? ctx.errName

/** The mutated parameters' current values as one term (`p`, `(p, q)`): the post-state at this point. */
export function postTerm(backward: BackwardState, ctx: DeclarationScope): string {
  const names = backward.mutated.map((id) => mangleIdent(ctx.lean.local(id)))
  return names.length === 1 ? names[0]! : `(${names.join(", ")})`
}

/** `(value, post)`: the value as a completion of the backward function. */
export const withPost = (value: string, backward: BackwardState, ctx: DeclarationScope): string => `(${value}, ${postTerm(backward, ctx)})`

/** The module function a call names, when it is emitted in backward mode: its parameters' ids and which of them are
 * mutated (parameter order). `undefined` for a local callee, a callee the program does not contain, a forward one,
 * and one that is refused (the caller is then refused with it, `TSL-E507`). */
export function backwardCallee(callee: string, program: ProgramIndex): { readonly fn: TsirFunction; readonly mutated: readonly number[] } | undefined {
  if (!callee.startsWith("v:")) return undefined
  const declaration = program.declaration(callee)
  if (declaration === undefined || declaration.kind !== "function") return undefined
  const fn = declaration.node as TsirFunction
  const mode = backwardModeOf(fn)
  if (mode.k !== "backward") return undefined
  return { fn, mutated: mode.mutated.map((id) => fn.params.findIndex((p) => String(p.id) === id)) }
}

/** The place an argument expression denotes: a local or a field chain of one. `null` for an expression that is not
 * a place (a fresh allocation, a literal, a call result: nobody can observe its update). An element of an array
 * (`a[i]`) or an optional chain is a place the emission cannot write back to: `TSL-E500`, as for an index write. */
function placeOf(expr: TsirExpr): Place | null {
  switch (expr.k) {
    case "var":
      return String(expr.ref).startsWith("l:") ? { k: "local", local: expr.ref as Extract<Place, { readonly k: "local" }>["local"] } : null
    case "field": {
      const base = placeOf(expr.obj)
      if (base === null) return null
      if (expr.optionalChain) return refuse("TSL-E500", "a backward call writes back through an optional chain (`o?.a`), which has no emission")
      return { k: "field", base, name: expr.name }
    }
    case "index": {
      if (placeOf(expr.arr) === null) return null
      return refuse("TSL-E500", "a backward call writes back to an array element (`xs[i]`), which has no emission")
    }
    default:
      return null
  }
}

/** What a call writes back, one entry per mutated parameter of its callee (parameter order): the place the argument at
 * that position is, or `null` when it is not a place. Empty for a call of a forward (or local) callee. */
export function writeBacksOf(call: CallExpr, program: ProgramIndex): readonly (Place | null)[] {
  const callee = backwardCallee(String(call.callee), program)
  if (callee === undefined) return []
  return callee.mutated.map((position) => {
    const argument = call.args[position]
    return argument === undefined ? null : placeOf(argument)
  })
}

/** The calls of the subtree `node`. A lambda's body is skipped unless `intoLambdas`: the walks over the statements of a
 * block (the locals a loop carries, a `try` assigns) stop at a lambda, which its own emission scans. */
export function callsOf(node: unknown, intoLambdas = false, out: CallExpr[] = []): readonly CallExpr[] {
  if (Array.isArray(node)) {
    for (const item of node) callsOf(item, intoLambdas, out)
    return out
  }
  if (typeof node !== "object" || node === null) return out
  const record = node as Readonly<Record<string, unknown>>
  if (record.k === "lambda" && !intoLambdas) return out
  if (record.k === "call" && "callee" in record) out.push(record as unknown as CallExpr)
  for (const [key, value] of Object.entries(record)) if (key !== "type" && key !== "span") callsOf(value, intoLambdas, out)
  return out
}

/** The root local of a place. */
export function placeRootId(place: Place): string {
  switch (place.k) {
    case "local":
      return String(place.local)
    case "field":
    case "index":
      return placeRootId(place.base)
    default:
      return assertNever(place, "place")
  }
}
