import { canonicalJson } from "@ts-lean/tsir"
import type { TsirExpr, TsirStmt, TsirType } from "@ts-lean/tsir"
import { builtinRef } from "@ts-lean/tsir/builtins"

/** The visited set of an explicit-stack walk (T-P0-75, spec 007 §5a).
 *
 * `fixtures/apps/iterative-role-names.ts` walks a role graph depth first with an explicit stack and a visited set keyed
 * on object identity:
 *
 * ```ts
 * const names = new Set<string>()
 * const seen = new Set<Role>()
 * const stack: Array<Role> = [self]
 * while (stack.length > 0) {
 *   const current = stack.pop()
 *   if (current === undefined) continue
 *   if (seen.has(current)) continue
 *   seen.add(current)
 *   names.add(current.name)
 *   for (const parent of current.inherits) stack.push(parent)
 * }
 * return names
 * ```
 *
 * A `Set` of records compares by reference in JavaScript and structurally in the model (R-Identity, `TSL-E304`), so it
 * is refused wherever it occurs. In this one shape the set changes nothing the function returns, so the lowering drops
 * it (the `let`, the `has` guard and the `add`) before the passes run, and the rest of the walk is extracted as written.
 * The argument, for a finite acyclic argument graph (every value the model has: a cyclic graph has no value, so no claim
 * and no DRT input reaches it, spec 007 §5a):
 *
 *  1. Without the set, the walk observes no identity, so it computes on the graph what it computes on the graph's
 *     unfolding (a tree), which is the model's value. It terminates there: every pushed value is an element of a field
 *     of the popped one (or of such an element), a strictly smaller value.
 *  2. With the set, a node reached again is skipped. The visit of a node is a function of the node alone: it adds to
 *     result sets of primitives (string or boolean elements, whose `add` of a present element is a no-op in JavaScript
 *     and in the model alike) values computed from the node, and pushes its successors. Because the stack is
 *     last-in-first-out and the graph is acyclic, when a node is popped again every node reachable from it has already
 *     been visited (its first visit pushed its successors above everything older, and all of them were popped since).
 *     The walk without the set therefore runs the walk with the set with redundant sub-walks inserted, each of which
 *     re-adds present elements only and leaves the stack as it found it. The result sets hold the same elements in the
 *     same insertion order; a call that throws in a redundant visit threw at the node's first visit, earlier.
 *
 * The recognizer is exact; anything else keeps the set and stays `TSL-E304`:
 *
 *  - `seen`: a top-level `const seen = new Set<T>()` of a non-primitive `T`, read exactly twice, by the guard and the
 *    mark below (no other read, write, capture or escape);
 *  - `stack`: a top-level `const` array local, read only by the loop's test, its `pop` and the visit's pushes;
 *  - the loop: a top-level unlabelled `while (stack.length > 0)` after both, whose body is exactly
 *    `const current = stack.pop(); if (current === undefined) continue; if (seen.has(current)) continue;
 *    seen.add(current);` and then the VISIT;
 *  - the visit: statements of three forms only, `out.add(e)` with `out` a top-level `Set` local of string or boolean
 *    elements declared before the loop, `stack.push(x)` with `x` a sub-value of `current`, and
 *    `for (const b of e) <visit statements>` (no `break`, `continue`, `return`, `throw`, `let`, assignment or other
 *    call statement); every `e` reads only `current`, the visit's `for…of` bindings, the parameters and module
 *    declarations (no other local, so no state the visit itself changes);
 *  - a sub-value of `current`: a chain of non-optional field reads from `current`, or a `for…of` binding whose iterable
 *    is one (a binding of such a binding included). */
export function elideVisitedSets(body: readonly TsirStmt[], params: ReadonlySet<string>): readonly TsirStmt[] {
  let out = body
  for (;;) {
    const walk = findVisitedSetWalk(out, params)
    if (walk === undefined) return out
    out = out.flatMap((s): TsirStmt[] => {
      if (s === walk.seenLet) return []
      if (s === walk.loop) return [{ ...walk.loop, body: walk.loop.body.filter((b) => b !== walk.guard && b !== walk.mark) }]
      return [s]
    })
  }
}

type Let = Extract<TsirStmt, { readonly k: "let" }>
type Loop = Extract<TsirStmt, { readonly k: "loop" }>

export interface VisitedSetWalk {
  readonly seenLet: Let
  readonly loop: Loop
  /** `if (seen.has(current)) continue` */
  readonly guard: TsirStmt
  /** `seen.add(current)` */
  readonly mark: TsirStmt
}

/** A built-in member, matched through the catalogue's id parser (`builtinRef`, the only parser of ES ids, D-03 §2):
 * the spelled owner, the member and its placement, so `ReadonlyArray`'s or a static member never matches. */
interface Member {
  readonly owner: string
  readonly member: string
  readonly placement: "instance" | "value"
}

const POP: Member = { owner: "Array", member: "pop", placement: "instance" }
const PUSH: Member = { owner: "Array", member: "push", placement: "instance" }
const SET_HAS: Member = { owner: "Set", member: "has", placement: "instance" }
const SET_ADD: Member = { owner: "Set", member: "add", placement: "instance" }
const UNDEFINED: Member = { owner: "undefined", member: "value", placement: "value" }

function names(id: string, m: Member): boolean {
  const ref = builtinRef(id)
  return ref !== undefined && ref.spelledOwner === m.owner && ref.member === m.member && ref.placement === m.placement
}

/** The first walk of the shape above in the top-level statements `body`, or `undefined`. Exported for the tests. */
export function findVisitedSetWalk(body: readonly TsirStmt[], params: ReadonlySet<string>): VisitedSetWalk | undefined {
  const text = canonicalJson(body)
  for (const [loopAt, loop] of body.entries()) {
    if (loop.k !== "loop") continue
    const walk = matchLoop(body.slice(0, loopAt), loop, text, params)
    if (walk !== undefined) return walk
  }
  return undefined
}

function matchLoop(before: readonly TsirStmt[], loop: Loop, text: string, params: ReadonlySet<string>): VisitedSetWalk | undefined {
  if (loop.kind !== "while" || loop.label !== null || loop.init.length > 0 || loop.update.length > 0) return undefined
  const stack = lengthPositive(loop.cond)
  if (stack === undefined) return undefined
  const lets = new Map<string, Let>()
  for (const s of before) if (s.k === "let") lets.set(String(s.id), s)
  const stackLet = lets.get(stack)
  if (stackLet === undefined || stackLet.mutable || stackLet.type.k !== "array") return undefined
  const [take, undef, guard, mark, ...visit] = loop.body
  // `const current = stack.pop()`
  if (take === undefined || take.k !== "let" || take.mutable || take.init === null || !isCall(take.init, POP, stack, 0)) return undefined
  const current = String(take.id)
  // `if (current === undefined) continue`
  if (undef === undefined || !isContinueIf(undef) || undef.k !== "if") return undefined
  const test = undef.cond
  if (test.k !== "eq" || test.negate || localOf(test.l) !== current || test.r.k !== "libConst" || !names(String(test.r.model), UNDEFINED)) return undefined
  // `if (seen.has(current)) continue`
  if (guard === undefined || guard.k !== "if" || !isContinueIf(guard)) return undefined
  const has = guard.cond
  if (has.k !== "extCall" || !names(String(has.ext), SET_HAS) || has.args.length !== 1 || localOf(has.args[0]) !== current) return undefined
  const seen = localOf(has.receiver)
  if (seen === undefined) return undefined
  const seenLet = lets.get(seen)
  if (seenLet === undefined || seenLet.mutable || seenLet.type.k !== "set" || isPrimitiveElement(seenLet.type.elem)) return undefined
  if (seenLet.init === null || seenLet.init.k !== "libCall" || seenLet.init.form !== "Set.new" || seenLet.init.args.length > 0) return undefined
  // `seen.add(current)`
  if (mark === undefined || mark.k !== "expr" || !isCall(mark.expr, SET_ADD, seen, 1) || localOf((mark.expr as { readonly args: readonly TsirExpr[] }).args[0]) !== current) return undefined
  // `seen` is read by the guard and the mark only (its `let` is the third occurrence); `stack` by the test, the pop
  // and the visit's pushes only (its `let` is one more).
  if (occurrences(text, seen) !== 3) return undefined
  const outputs = new Set<string>()
  // (`seen` holds records and `stack` is an array: neither is one.)
  for (const [id, s] of lets) if (!s.mutable && s.type.k === "set" && isPrimitiveElement(s.type.elem)) outputs.add(id)
  const pushes = { n: 0 }
  const scope: Scope = { current, stack, outputs, params, subValues: new Set(), readable: new Set([current]) }
  if (!visit.every((s) => visitStmt(s, scope, pushes))) return undefined
  if (occurrences(text, stack) !== 3 + pushes.n) return undefined
  return { seenLet, loop, guard, mark }
}

interface Scope {
  readonly current: string
  readonly stack: string
  readonly outputs: ReadonlySet<string>
  readonly params: ReadonlySet<string>
  /** The visit's `for…of` bindings that hold a strict sub-value of `current` (never `current` itself). */
  readonly subValues: ReadonlySet<string>
  /** The locals a visit expression may read: `current` and the visit's `for…of` bindings. */
  readonly readable: ReadonlySet<string>
}

function visitStmt(s: TsirStmt, scope: Scope, pushes: { n: number }): boolean {
  if (s.k === "expr") {
    const call = s.expr
    if (call.k !== "extCall" || call.args.length !== 1) return false
    const receiver = localOf(call.receiver)
    if (receiver === undefined) return false
    if (names(String(call.ext), SET_ADD) && scope.outputs.has(receiver)) return pure(call.args[0]!, scope)
    if (names(String(call.ext), PUSH) && receiver === scope.stack && isSubValue(call.args[0]!, scope)) {
      pushes.n++
      return true
    }
    return false
  }
  if (s.k === "forOf") {
    if (s.label !== null || !pure(s.iterable, scope)) return false
    const binding = String(s.binding)
    const inner: Scope = {
      ...scope,
      readable: new Set([...scope.readable, binding]),
      subValues: isSubValue(s.iterable, scope) ? new Set([...scope.subValues, binding]) : scope.subValues,
    }
    return s.body.every((b) => visitStmt(b, inner, pushes))
  }
  return false
}

/** A STRICT sub-value of `current`: a chain of non-optional field reads from `current` or from a binding that holds
 * one, or such a binding itself. `current` is not: pushing it back would walk it forever in the model, where the
 * JavaScript walk skips it. */
function isSubValue(e: TsirExpr, scope: Scope): boolean {
  if (e.k === "field") return !e.optionalChain && (isSubValue(e.obj, scope) || localOf(e.obj) === scope.current)
  const local = localOf(e)
  return local !== undefined && scope.subValues.has(local)
}

/** Reads no local but `current`, the visit's bindings and the parameters (no state the walk changes), and yields no
 * generator step. Calls are admitted: a call is a function of its arguments in the model, and the extraction refuses
 * one that writes state the model does not run (T-P2-56). */
function pure(e: TsirExpr, scope: Scope): boolean {
  const text = canonicalJson(e)
  if (text.includes('"k":"yieldStar"')) return false
  for (const match of text.matchAll(/"(l:[^"]*)"/g)) {
    const id = match[1]!
    if (!scope.readable.has(id) && !scope.params.has(id)) return false
  }
  return true
}

/** `<local>.length > 0`: the local's id. */
function lengthPositive(cond: TsirExpr | null): string | undefined {
  if (cond === null || cond.k !== "num" || cond.op !== "gt" || cond.args.length !== 2) return undefined
  const [length, zero] = cond.args as [TsirExpr, TsirExpr]
  if (zero.k !== "lit" || zero.value !== 0 || length.k !== "field" || length.name !== "length" || length.optionalChain) return undefined
  return localOf(length.obj)
}

function isCall(e: TsirExpr, ext: Member, receiver: string, arity: number): boolean {
  return e.k === "extCall" && names(String(e.ext), ext) && localOf(e.receiver) === receiver && e.args.length === arity
}

/** `if (…) continue` with no `else`. */
function isContinueIf(s: TsirStmt): boolean {
  if (s.k !== "if" || s.else.length > 0 || s.then.length !== 1) return false
  const only = s.then[0]!
  return only.k === "continue" && only.label === null
}

function localOf(e: TsirExpr | null | undefined): string | undefined {
  return e !== null && e !== undefined && e.k === "var" && String(e.ref).startsWith("l:") ? String(e.ref) : undefined
}

/** A string or boolean element: its `add` of a present element is a no-op in JavaScript and in the model, with no
 * failure (a number element is not: the model's comparison of two fractional numbers fails, `TsLean.JsSet.addM`). */
function isPrimitiveElement(type: TsirType): boolean {
  if (type.k === "str" || type.k === "bool") return true
  return type.k === "lit" && (typeof type.value === "string" || typeof type.value === "boolean")
}

/** How many times the local id occurs in the JSON text of the body (a reference, a capture, a place, its `let`). */
function occurrences(text: string, id: string): number {
  return text.split(JSON.stringify(id)).length - 1
}
