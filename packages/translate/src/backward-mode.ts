import type { Place, TsirExpr, TsirFunction, TsirStmt } from "@ts-lean/tsir"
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
  const places = callee.mutated.map((position) => {
    const argument = call.args[position]
    return argument === undefined ? null : placeOf(argument)
  })
  refuseOverlap(places)
  return places
}

/** The names from the root local down: `o.inner.v` is `[o, inner, v]`. */
function placePath(place: Place): readonly string[] {
  switch (place.k) {
    case "local":
      return [String(place.local)]
    case "field":
      return [...placePath(place.base), place.name]
    case "index":
      return placePath(place.base)
    default:
      return assertNever(place, "place")
  }
}

/** Two write-back places of one call that are the same place, or one inside the other (`f(c, c)`, `f(o, o.inner)`):
 * both post-states are written back in turn and the later overwrites the earlier, where JavaScript has one object that
 * both updates reached (`a.n += 1; b.n += 10` on one object is 11, not 10). R-UniqueParam (spec 007 §4) forbids such a
 * call site, and a producer that does not enforce it is caught here, the last line (TSL-E500). */
function refuseOverlap(places: readonly (Place | null)[]): void {
  const paths = places.flatMap((place) => (place === null ? [] : [placePath(place)]))
  for (let i = 0; i < paths.length; i++) {
    for (let j = i + 1; j < paths.length; j++) {
      const a = paths[i]!
      const b = paths[j]!
      const shared = Math.min(a.length, b.length)
      if (a.slice(0, shared).every((name, k) => name === b[k])) {
        const spell = (path: readonly string[]): string => `\`${[path[0]!.replace(/^l:/, ""), ...path.slice(1)].join(".")}\``
        refuse("TSL-E500", `a call of a backward function passes overlapping places (${spell(a)} and ${spell(b)}) at two of its mutated positions: the two post-states would overwrite one another (spec 007 §4 R-UniqueParam)`)
      }
    }
  }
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

/* ------------------------------------------------------------------ *
 * A lambda that carries the post-state it was created with
 * ------------------------------------------------------------------ */

/** Does evaluating `node` (lambda bodies included) write a mutated parameter, by an assignment to a place below it or
 * by a call of a backward function writing it back? The roots written are added to `out`. */
function writtenRoots(node: unknown, mutated: ReadonlySet<string>, program: ProgramIndex, out: Set<string> = new Set()): Set<string> {
  if (Array.isArray(node)) {
    for (const item of node) writtenRoots(item, mutated, program, out)
    return out
  }
  if (typeof node !== "object" || node === null) return out
  const record = node as Readonly<Record<string, unknown>>
  if (record.k === "assign" && "target" in record) {
    const root = placeRootId(record.target as Place)
    if (mutated.has(root)) out.add(root)
  } else if (record.k === "call" && "callee" in record) {
    for (const place of writeBacksOf(record as unknown as CallExpr, program)) {
      if (place !== null && mutated.has(placeRootId(place))) out.add(placeRootId(place))
    }
  }
  for (const [key, value] of Object.entries(record)) if (key !== "type" && key !== "span") writtenRoots(value, mutated, program, out)
  return out
}

/** Does a lambda's body (a nested lambda's too) end in a JavaScript throw that the emission pairs with the enclosing
 * backward function's post-state: a `throw`, or a call of a function that throws (`lift`, or a backward one
 * settled and rethrown with the caller's post-state)? */
function throwsWithPost(lambdaNode: unknown, program: ProgramIndex): boolean {
  const found = (node: unknown): boolean => {
    if (Array.isArray(node)) return node.some(found)
    if (typeof node !== "object" || node === null) return false
    const record = node as Readonly<Record<string, unknown>>
    if (record.k === "throw" && "value" in record) return true
    // A backward callee can only rethrow when it throws itself: that one test decides both.
    if (record.k === "call" && "callee" in record && String(record.callee).startsWith("v:") && program.throws(String(record.callee))) return true
    return Object.entries(record).some(([key, value]) => key !== "type" && key !== "span" && found(value))
  }
  return found(lambdaNode)
}

const STATEMENT_KINDS: ReadonlySet<string> = new Set(["let", "assign", "expr", "if", "switch", "forOf", "loop", "break", "continue", "return", "throw", "try", "genBlock"])

/** A non-empty list of statements (a block of a compound statement), as opposed to an expression position. */
const isStatementList = (value: unknown): value is readonly TsirStmt[] =>
  Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === "object" && item !== null && STATEMENT_KINDS.has((item as { readonly k: string }).k))

/** The outermost lambdas of an expression position (a nested lambda is decided with the one around it). */
function lambdasIn(node: unknown, out: unknown[] = []): readonly unknown[] {
  if (Array.isArray(node)) {
    for (const item of node) lambdasIn(item, out)
    return out
  }
  if (typeof node !== "object" || node === null) return out
  const record = node as Readonly<Record<string, unknown>>
  if (record.k === "lambda") {
    out.push(record)
    return out
  }
  for (const [key, value] of Object.entries(record)) if (key !== "type" && key !== "span") lambdasIn(value, out)
  return out
}

/** A lambda inside a backward function throws with the post-state the function had where the lambda was BUILT: Lean
 * captures the value then. JavaScript keeps the mutation made after the closure is created and before it is called, so
 * a lambda that ends in a throw is refused (`TSL-E500`) when a mutated parameter can be written between its creation and
 * a call: a write in a statement that follows it (in the block or an enclosing one), in the same statement, or anywhere
 * in a loop that also creates it. A lambda that cannot throw captures nothing of the post-state; one built after the
 * last write is exact. Over-approximate by design (a write before the lambda in a loop body, or in the same `try`, also
 * refuses it): a refusal is the sound minimum. */
export function refuseLateWriteLambdas(fn: TsirFunction, mutated: readonly string[], program: ProgramIndex): void {
  const roots = new Set(mutated)
  const nameOf = (id: string): string => `\`${fn.params.find((p) => String(p.id) === id)?.name ?? id}\``
  const check = (expr: unknown, later: ReadonlySet<string>): void => {
    for (const lambda of lambdasIn(expr)) {
      if (!throwsWithPost(lambda, program)) continue
      if (later.size === 0) continue
      refuse(
        "TSL-E500",
        `a lambda that can throw is built inside a backward function before a write to its mutated parameter ${[...later].map(nameOf).join(", ")}: the throw would carry the post-state at the lambda's creation, not the one JavaScript has when it is called`,
      )
    }
  }
  const block = (stmts: readonly TsirStmt[], later: ReadonlySet<string>): void => {
    // `after[i]`: the roots written by the statements that follow stmts[i] in this block, and after the block.
    const after: Set<string>[] = []
    let running = new Set(later)
    for (let i = stmts.length - 1; i >= 0; i--) {
      after[i] = running
      running = new Set([...running, ...writtenRoots(stmts[i], roots, program)])
    }
    stmts.forEach((stmt, i) => statement(stmt, after[i]!))
  }
  const statement = (stmt: TsirStmt, later: ReadonlySet<string>): void => {
    // Within the statement itself anything may be written after the lambda is built (its own body included): its own
    // writes count. A nested block is a loop's, a `try`'s, a `switch`'s: it may run again, or after the lambda is built,
    // so the statement's writes count there too; a branch of an `if` runs once, and `block` sees the writes after the
    // lambda inside it.
    const here = new Set([...later, ...writtenRoots(stmt, roots, program)])
    const headers: unknown[] = []
    const blocks: (readonly TsirStmt[])[] = []
    for (const [key, value] of Object.entries(stmt)) {
      if (key === "cases") {
        for (const c of value as readonly { readonly match: unknown; readonly body: readonly TsirStmt[] }[]) {
          headers.push(c.match)
          blocks.push(c.body)
        }
      } else if (isStatementList(value)) blocks.push(value)
      else headers.push(value)
    }
    check(headers, here)
    for (const list of blocks) block(list, stmt.k === "if" ? later : here)
  }
  block(fn.body, new Set())
}
