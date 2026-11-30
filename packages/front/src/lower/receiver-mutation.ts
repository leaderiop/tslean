import { exprParts, placeExprs, stmtParts, walkExpr, walkStmts, type Diagnostic, type Place, type TsirExpr, type TsirStmt } from "@ts-lean/tsir"
import { CODES } from "../diagnostics.ts"
import { freshnessWitness, isFreshStorage, writeCallOf, type WriteCall } from "../value-sources.ts"
import { localSourceName } from "./context.ts"

/** Receiver mutation is never silently dropped (T-P0-47, TSL-E313).
 *
 * `groups.set(k, v)`, `out.push(x)`, `xs.sort()`, `Object.assign(target, …)`
 * change the value they are called on. The value semantics of the emitted Lean
 * has no such update: a local is an immutable `let`, a parameter is a value,
 * and the call lowers to an opaque external whose result is bound to `_`. The
 * mutation therefore vanishes, and the function means something else than the
 * TypeScript (the group-by-head fixture's grouping function could only return the empty map) while the module
 * still builds. Modelling the update is the backward-function work of T-P3-05 /
 * T-P3-08; until then the enclosing declaration is REFUSED.
 *
 * The rule is the sound minimum. A call to a receiver-mutating built-in
 * (the catalogue's `writes` fact, verified against ECMA-262) is accepted only when the
 * mutated operand is FRESH STORAGE (`isFreshStorage`, `value-sources.ts`): it allocates
 * the value the call mutates, or it IS (through a conditional, a logical operator, a
 * cast, or a mutator that returns its operand) fresh storage, so no name, parameter,
 * field or other expression can observe the update: an array literal (spread
 * included), an object literal, a `new Map()`/`new Set()`, the result of a built-in
 * that allocates its result (`slice`, `map`, `filter`, `concat`, `split`,
 * `Object.keys`, ...), `c ? [] : [1]`, `[] || [1]`, `[1] as number[]`, and a chain of
 * returns-the-receiver mutators over one of those (`[...xs].sort().reverse()`).
 * That is what makes `[...new Set(xs)].sort()` (the canonical sorted-copy idiom)
 * and `Object.assign({ ...a }, b)` extract. A local that HOLDS a fresh value
 * (`const t = [...xs]; t.sort()`) is not tracked: it is a local receiver, the
 * shape that fixture has, and it is refused. Everything that is not provably
 * fresh is refused: a local, a parameter, a field or element reached through
 * either, a module constant, the result of a user call, a conditional with a
 * shared branch; the message names the source (`freshnessWitness`).
 *
 * Walked with the total visitor (`@ts-lean/tsir` (`walk.ts`)): a call inside a condition, a
 * loop header, a lambda body, an object field or a `genBlock` is seen as well
 * as one in a statement position. */

export interface ReceiverMutation {
  readonly call: TsirExpr
  readonly write: WriteCall
  /** The mutated operand's expression, or `null` when the call carries none
   * (an instance member whose receiver the lowering did not keep). */
  readonly operand: TsirExpr | null
  /** How the operand is described in the message. */
  readonly what: string
}

/** Every receiver-mutating call in `root` whose mutated operand is not fresh
 * storage (`isFreshStorage`, `value-sources.ts`), in walk order. `params` are the ids of the function's parameters
 * (they only sharpen the message). */
export function findReceiverMutations(
  root: readonly TsirStmt[] | TsirExpr,
  params: ReadonlySet<string> = new Set(),
): ReceiverMutation[] {
  const found: ReceiverMutation[] = []
  const visit = (expr: TsirExpr): void => {
    const write = writeCallOf(expr)
    if (write === undefined) return
    const { operand } = write
    // An indirect invocation is refused whatever it is called on: the invoked function is not in the IR.
    if (write.indirect !== true && operand !== null && isFreshStorage(operand)) return
    found.push({
      call: expr,
      write,
      operand,
      what: operand === null ? "a receiver the lowering did not keep" : (freshnessWitness(operand, params) ?? "a fresh value"),
    })
  }
  if (Array.isArray(root)) walkStmts(root as readonly TsirStmt[], { expr: visit })
  else walkExpr(root as TsirExpr, { expr: visit })
  return found
}

/** The TSL-E313 refusal of the first offending call in `root`, or `undefined`
 * when there is none. */
export function refuseReceiverMutation(
  root: readonly TsirStmt[] | TsirExpr,
  params: ReadonlySet<string> = new Set(),
): Diagnostic | undefined {
  const [first, ...rest] = findReceiverMutations(root, params)
  if (first === undefined) return undefined
  const registered = CODES["TSL-E313"]
  const target = first.write.target === "receiver" ? "its receiver" : "its first argument"
  const more = rest.length === 0 ? "" : ` (and ${rest.length} more in this declaration)`
  const { ref } = first.write
  const label = `${ref.spelledOwner}${ref.placement === "instance" ? "#" : "."}${ref.member}`
  const detail =
    first.write.indirect === true
      ? `\`${label}\` invokes a function value the IR does not carry, so a receiver-mutating callee (\`xs.push.call(xs, 1)\`) or a callee that writes its arguments would vanish; the value semantics cannot carry that update${more}`
      : `\`${label}\` mutates ${target}, ${first.what}; the value semantics cannot carry that update, so the caller and any later read would see the value from before the call${more}`
  return {
    code: "TSL-E313",
    category: "error",
    message: `${registered.title}: ${detail}`,
    span: first.call.span,
    hint: registered.hint,
  }
}

/** An interior assignment (`o.n = v`, `xs[i] = v`, `xs.length = 0`, and their
 * compound forms) changes a value other names may hold (T-P0-47 reviewer
 * finding, TSL-E314).
 *
 * The emission is a rebinding of the ROOT name: `o := { o with n := v }`. A
 * `const` or a parameter cannot be rebound, so today Lean rejects the module
 * (loud). A `let` local CAN, and then the update reaches only that name:
 * `let o = {n: 1}; const p = o; o.n = 2; return p.n` is `2` in JavaScript and
 * `1` in the emitted Lean, which builds; the same for an element
 * (`const b = a; a[0] = 9; b[0]`), a closure that reads the local
 * (`const f = () => o.n; o.n = 5; f()`), a `let` initialised from a parameter,
 * and every nested place (`o.items[0] = 1` under an earlier `const e = o.items`).
 * Deciding that a given place is unaliased in general needs the escape analysis
 * of T-P3-02/T-P3-08, which is not wired. Until it is, every interior assignment
 * is refused (rebuild the value instead: `o = { ...o, n: 2 }`) except the one
 * syntactic shape {@link admittedInteriorAssignments} proves unaliased (T-P0-48). */
export interface InteriorAssignment {
  readonly stmt: Extract<TsirStmt, { k: "assign" }>
  /** The place, rendered for the message (`o.n`, `xs[…]`, `b.items[…]`). */
  readonly place: string
}

function renderPlace(place: Place, names: ReadonlyMap<string, string>): string {
  switch (place.k) {
    case "local":
      return names.get(String(place.local)) ?? localSourceName(place.local)
    case "field":
      return `${renderPlace(place.base, names)}.${place.name}`
    case "index":
      return `${renderPlace(place.base, names)}[…]`
  }
}

type AssignStmt = Extract<TsirStmt, { k: "assign" }>

/** A plain, writable record allocation reached WITHOUT passing through any call (T-P0-48 review F1): an object
 * literal, a spread literal (`{ ...q, n: 2 }`, `{ ...a, ...b }`), or a conditional or cast whose every arm is one.
 * `isFreshStorage` is not enough: it follows the returned operand of a call (`Object.freeze({ n: 1 })` returns
 * its operand), so it answers "fresh and unaliased", not "writable"; a frozen object's field write throws a
 * `TypeError` in a module (strict mode) while the emitted rebinding succeeds. Every `call`, `libCall` and
 * `extCall` result is therefore refused here, whatever its result relation. */
function isPlainRecordAllocation(expr: TsirExpr): boolean {
  switch (expr.k) {
    case "object":
    case "spreadUpdate":
    case "spreadMerge":
      return true
    case "cond":
      return isPlainRecordAllocation(expr.then) && isPlainRecordAllocation(expr.else)
    case "assumeCast":
      return isPlainRecordAllocation(expr.arg)
    default:
      return false
  }
}

/** The interior assignments of `root` that need no refusal (T-P0-48): a DEPTH-1 FIELD place `o.f` (plain or
 * compound) whose root `o` is
 *
 * - declared by a `let` (`mutable`) of a record type (`ref`), initialised by a plain record allocation that
 *   passes through no call ({@link isPlainRecordAllocation}: an object literal, a spread literal, a conditional
 *   or cast of these; never a call result such as `Object.freeze({ n: 1 })`, whose fields are read-only);
 * - used only in the function body (or lambda body) that declares it: no lambda captures it, and no
 *   occurrence lies in another lambda or a `genBlock`;
 * - otherwise used only as the base of a field or index READ (`o.f`, `o[k]`), as the root of another
 *   such depth-1 field assignment, and as the whole operand of `return o`.
 *
 * Every other occurrence (a bare `o` bound, passed, stored, captured, compared or iterated, a whole-local
 * rebinding `o = …`, a deeper or index place rooted at `o`) can make a second name hold the value, so the
 * root is not admitted and all its interior assignments stay TSL-E314. Then no other name, element,
 * closure or callee can observe `o`, and the emitted rebinding `o := { o with f := v }` IS the JavaScript
 * update. An index place stays refused whatever its root: the translator has no emission for it
 * (`packages/translate/src/stmt.ts`, TSL-E500), and an array's `length` is no record field. */
export function admittedInteriorAssignments(root: readonly TsirStmt[] | TsirExpr): ReadonlySet<AssignStmt> {
  /** A frame is the body a local lives in: the root, a lambda body, a `genBlock` body. */
  type Frame = object
  const declared = new Map<string, Frame>()
  const occurrences: { readonly local: string; readonly frame: Frame }[] = []
  const candidates: { readonly stmt: AssignStmt; readonly local: string; readonly frame: Frame }[] = []
  const bad = new Set<string>()
  const localRef = (expr: TsirExpr): string | undefined =>
    expr.k === "var" && String(expr.ref).startsWith("l:") ? String(expr.ref) : undefined
  const placeRoot = (place: Place): string => (place.k === "local" ? String(place.local) : placeRoot(place.base))
  const visitStmts = (stmts: readonly TsirStmt[], frame: Frame): void => {
    for (const s of stmts) visitStmt(s, frame)
  }
  const visitParts = (parts: readonly (TsirExpr | readonly TsirStmt[])[], frame: Frame, blockFrame: () => Frame): void => {
    for (const part of parts) {
      if (Array.isArray(part)) visitStmts(part as readonly TsirStmt[], blockFrame())
      else visitExpr(part as TsirExpr, frame)
    }
  }
  const visitStmt = (s: TsirStmt, frame: Frame): void => {
    switch (s.k) {
      case "let":
        if (s.mutable && s.type.k === "ref" && s.init !== null && isPlainRecordAllocation(s.init)) declared.set(String(s.id), frame)
        if (s.init !== null) visitExpr(s.init, frame)
        return
      case "assign": {
        const target = s.target
        if (target.k === "field" && target.base.k === "local") {
          candidates.push({ stmt: s, local: String(target.base.local), frame })
        } else {
          // A whole-local rebinding, a deeper or an index place: the root is not admitted.
          bad.add(placeRoot(target))
          for (const e of placeExprs(target)) visitExpr(e, frame)
        }
        visitExpr(s.value, frame)
        return
      }
      case "return": {
        const returned = s.value === null ? undefined : localRef(s.value)
        if (returned !== undefined) {
          occurrences.push({ local: returned, frame })
          return
        }
        break
      }
      case "genBlock":
        visitStmts(s.body, {})
        return
      default:
        break
    }
    // Nested statement blocks (`if`, loops, `try`, `switch`) run in the same body.
    visitParts(stmtParts(s), frame, () => frame)
  }
  const visitExpr = (e: TsirExpr, frame: Frame): void => {
    const bare = localRef(e)
    if (bare !== undefined) {
      bad.add(bare)
      return
    }
    if (e.k === "field" || e.k === "index") {
      const base = localRef(e.k === "field" ? e.obj : e.arr)
      if (base !== undefined) {
        occurrences.push({ local: base, frame })
        if (e.k === "index") visitExpr(e.index, frame)
        return
      }
    }
    if (e.k === "lambda") {
      for (const captured of e.captures) bad.add(String(captured))
      const body: Frame = {}
      if (Array.isArray(e.body)) visitStmts(e.body as readonly TsirStmt[], body)
      else visitExpr(e.body as TsirExpr, body)
      return
    }
    // Any other statement block held by an expression runs in a body of its own. None exists today (only a
    // lambda holds a block, `FIELD_SHAPES.expr`; pinned by `receiver-mutation.test.ts`), so this is the safe default.
    visitParts(exprParts(e), frame, () => ({}))
  }
  if (Array.isArray(root)) visitStmts(root as readonly TsirStmt[], {})
  else visitExpr(root as TsirExpr, {})
  for (const { local, frame } of [...occurrences, ...candidates]) {
    if (declared.get(local) !== frame) bad.add(local)
  }
  return new Set(candidates.filter((c) => declared.has(c.local) && !bad.has(c.local)).map((c) => c.stmt))
}

/** Every assignment whose target is not a whole local, in walk order, except the
 * unaliased ones {@link admittedInteriorAssignments} admits. */
export function findInteriorAssignments(root: readonly TsirStmt[] | TsirExpr): InteriorAssignment[] {
  const found: InteriorAssignment[] = []
  const names = new Map<string, string>()
  const admitted = admittedInteriorAssignments(root)
  const stmt = (s: TsirStmt): void => {
    if (s.k === "let") names.set(String(s.id), s.name)
    if (s.k === "assign" && s.target.k !== "local" && !admitted.has(s)) found.push({ stmt: s, place: "" })
  }
  if (Array.isArray(root)) walkStmts(root as readonly TsirStmt[], { stmt })
  else walkExpr(root as TsirExpr, { stmt })
  return found.map((f) => ({ stmt: f.stmt, place: renderPlace(f.stmt.target, names) }))
}

/** The TSL-E314 refusal of the first interior assignment in `root`. */
export function refuseInteriorAssignment(root: readonly TsirStmt[] | TsirExpr): Diagnostic | undefined {
  const [first, ...rest] = findInteriorAssignments(root)
  if (first === undefined) return undefined
  const registered = CODES["TSL-E314"]
  const more = rest.length === 0 ? "" : ` (and ${rest.length} more in this declaration)`
  return {
    code: "TSL-E314",
    category: "error",
    message: `${registered.title}: \`${first.place}\` is assigned in place; the emitted Lean rebinds only the root name, so another name, an element or a closure holding the same value would keep the value from before the assignment${more}`,
    span: first.stmt.value.span,
    hint: registered.hint,
  }
}

/** Both refusals of an in-place update the value semantics cannot carry. */
export function refuseInPlaceMutation(
  root: readonly TsirStmt[] | TsirExpr,
  params: ReadonlySet<string> = new Set(),
): Diagnostic | undefined {
  return refuseReceiverMutation(root, params) ?? refuseInteriorAssignment(root)
}
