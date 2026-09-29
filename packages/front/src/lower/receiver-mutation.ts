import type { Diagnostic, Place, TsirExpr, TsirStmt } from "@ts-lean/tsir"
import { CODES } from "../diagnostics.ts"
import { mutatingMemberOf, parseBuiltinMember, returnsFreshContainer, type MutatingMember } from "../mutating-members.ts"
import { walkExpr, walkStmts } from "../tsir-walk.ts"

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
 * (`mutating-members.ts`, verified against ECMA-262) is accepted only when the
 * mutated operand is a FRESH TEMPORARY: an expression that allocates the value
 * the call mutates, so no name, parameter, field or other expression can
 * observe the update: an array literal (spread included), an object literal, a
 * `new Map()`/`new Set()`, the result of a built-in that allocates its result
 * (`slice`, `map`, `filter`, `concat`, `split`, `Object.keys`, …), and a chain
 * of returns-the-receiver mutators over one of those (`[...xs].sort().reverse()`).
 * That is what makes `[...new Set(xs)].sort()` (the canonical sorted-copy idiom)
 * and `Object.assign({ ...a }, b)` extract. A local that HOLDS a fresh value
 * (`const t = [...xs]; t.sort()`) is not tracked: it is a local receiver, the
 * shape that fixture has, and it is refused. Everything that is not provably
 * fresh is refused: a local, a parameter, a field or element reached through
 * either, a module constant, the result of a user call, a conditional with a
 * shared branch.
 *
 * Walked with the total visitor (`tsir-walk.ts`): a call inside a condition, a
 * loop header, a lambda body, an object field or a `genBlock` is seen as well
 * as one in a statement position. */

export interface ReceiverMutation {
  readonly call: TsirExpr
  readonly member: MutatingMember
  /** The mutated operand's expression, or `null` when the call carries none
   * (an instance member whose receiver the lowering did not keep). */
  readonly operand: TsirExpr | null
  /** How the operand is described in the message. */
  readonly what: string
}

/** Whether `expr` allocates the value it evaluates to, so that nothing else
 * can hold a reference to it. */
export function isFreshTemporary(expr: TsirExpr): boolean {
  switch (expr.k) {
    case "array":
    case "object":
    case "spreadUpdate":
    case "spreadMerge":
      return true
    case "assumeCast":
      return isFreshTemporary(expr.arg)
    case "cond":
      return isFreshTemporary(expr.then) && isFreshTemporary(expr.else)
    case "libCall": {
      // `new Map(…)` / `new Set(…)` allocate.
      if (expr.model.endsWith("#constructor")) return true
      if (returnsFreshContainer(expr.model)) return true
      return chainsFresh(expr.model, expr.receiver ?? undefined, expr.args)
    }
    case "extCall": {
      if (returnsFreshContainer(expr.ext)) return true
      return chainsFresh(expr.ext, expr.receiver, expr.args)
    }
    default:
      return false
  }
}

/** A mutator that returns its operand keeps a fresh operand fresh
 * (`[...xs].sort()` is the array it sorted). */
function chainsFresh(id: string, receiver: TsirExpr | undefined, args: readonly TsirExpr[]): boolean {
  const member = mutatingMemberOf(id)
  if (member === undefined || !member.returnsOperand) return false
  const operand = member.operand === "receiver" ? receiver : args[0]
  return operand !== undefined && isFreshTemporary(operand)
}

function describe(expr: TsirExpr, params: ReadonlySet<string>): string {
  switch (expr.k) {
    case "var": {
      const ref = String(expr.ref)
      const name = ref.slice(ref.indexOf(":") + 1).replace(/^.*#/, "")
      if (ref.startsWith("v:")) return `the module constant \`${name}\``
      return params.has(ref) ? `the parameter \`${name}\`` : `the local \`${name}\``
    }
    case "field":
      return `the field \`${expr.name}\` of ${describe(expr.obj, params)}`
    case "index":
      return `an element of ${describe(expr.arr, params)}`
    case "assumeCast":
      return describe(expr.arg, params)
    case "call":
    case "libCall":
    case "extCall":
      return "the result of a call"
    default:
      return "a value that is not a fresh temporary"
  }
}

/** Every receiver-mutating call in `root` whose mutated operand is not a fresh
 * temporary, in walk order. `params` are the ids of the function's parameters
 * (they only sharpen the message). */
export function findReceiverMutations(
  root: readonly TsirStmt[] | TsirExpr,
  params: ReadonlySet<string> = new Set(),
): ReceiverMutation[] {
  const found: ReceiverMutation[] = []
  const visit = (expr: TsirExpr): void => {
    if (expr.k !== "extCall" && expr.k !== "libCall") return
    const id = expr.k === "extCall" ? expr.ext : expr.model
    const member = mutatingMemberOf(id)
    if (member === undefined) return
    const args = expr.args
    const operand = member.operand === "receiver" ? (expr.receiver ?? null) : (args[0] ?? null)
    // An indirect invocation is refused whatever it is called on: the invoked function is not in the IR.
    if (member.indirect !== true && operand !== null && isFreshTemporary(operand)) return
    found.push({
      call: expr,
      member,
      operand,
      what: operand === null ? "a receiver the lowering did not keep" : describe(operand, params),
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
  const target = first.member.operand === "receiver" ? "its receiver" : "its first argument"
  const more = rest.length === 0 ? "" : ` (and ${rest.length} more in this declaration)`
  const parsed = parseBuiltinMember(first.call.k === "extCall" ? first.call.ext : first.call.k === "libCall" ? first.call.model : "")
  const label = parsed === undefined ? first.member.member : `${parsed.owner}${parsed.instance ? "#" : "."}${parsed.member}`
  const detail =
    first.member.indirect === true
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
 * Deciding that a given place is unaliased needs the escape analysis of
 * T-P3-02/T-P3-08, which is not wired. Until it is, every interior assignment
 * is refused; rebuild the value instead (`o = { ...o, n: 2 }`). */
export interface InteriorAssignment {
  readonly stmt: Extract<TsirStmt, { k: "assign" }>
  /** The place, rendered for the message (`o.n`, `xs[…]`, `b.items[…]`). */
  readonly place: string
}

function renderPlace(place: Place, names: ReadonlyMap<string, string>): string {
  switch (place.k) {
    case "local":
      return names.get(String(place.local)) ?? String(place.local).replace(/^.*[:#]/, "")
    case "field":
      return `${renderPlace(place.base, names)}.${place.name}`
    case "index":
      return `${renderPlace(place.base, names)}[…]`
  }
}

/** Every assignment whose target is not a whole local, in walk order. */
export function findInteriorAssignments(root: readonly TsirStmt[] | TsirExpr): InteriorAssignment[] {
  const found: InteriorAssignment[] = []
  const names = new Map<string, string>()
  const stmt = (s: TsirStmt): void => {
    if (s.k === "let") names.set(String(s.id), s.name)
    if (s.k === "assign" && s.target.k !== "local") found.push({ stmt: s, place: "" })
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
