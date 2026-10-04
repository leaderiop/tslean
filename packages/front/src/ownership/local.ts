import type {
  DeclId,
  LocalId,
  OwnershipFacts,
  TsirExpr,
  TsirFunction,
  TsirProgram,
  TsirStmt,
  TsirType,
} from "@ts-lean/tsir"
import { mutatingCallOf, mutatingMemberOf, parseBuiltinMember, returnsFreshContainer, type MutatingCall } from "../mutating-members.ts"
import { isFreshTemporary } from "../lower/receiver-mutation.ts"
import { exprParts, placeExprs, stmtParts, walkExpr, walkStmts, type TsirPart, type TsirVisitor } from "@ts-lean/tsir"

/** The ownership codes this analysis emits. They are registered
 * normatively in EL-COMP-008 (revision 1.6); the front-end `CODES` table
 * gains them when the analysis is wired into extraction (T-P3-08 —
 * `diagnostics.ts` is outside this task's touches). */
type OwnershipCode = "TSL-E300" | "TSL-E306"

/** Local mutation analysis and the live-iteration rule (T-P3-02).
 *
 * Implements the accepted core of spec 007 (EL-COMP-007): a `let` local and
 * arrays/objects **allocated in the same function that have not escaped**
 * are mutable (the translator emits `let mut` / functional updates); a
 * place whose root escaped is refused (TSL-E300, R-Escape); and a `for…of`
 * whose body can mutate the iterated array is refused (TSL-E306,
 * R-LiveIteration — JS iteration is live, the Lean `for` iterates a
 * snapshot). Parameter field mutation (directly, or through a `for...of`
 * binding over the parameter) is out of scope here: it is *marked* in
 * `pendingParams` for T-P3-05's backward functions.
 *
 * An escape has a position (T-P0-44; before, v0 was flow-insensitive): a
 * local is referenced in an escape position — returned NOT as the root of the
 * return expression, stored into another value (an assignment into a different
 * root, or a `let` binding of another name), captured by a lambda, or passed to
 * an external / unknown callee — and a mutation of it is refused when such an
 * escape CAN PRECEDE the mutation (spec 007 R-Escape): it comes earlier in
 * source (evaluation) order, or both sit in one repeated region (a loop's
 * condition, body and update, a `for...of` body, a function value's body) that
 * the local is not declared in: the back-edge runs the mutation again after the
 * escape (the E307 rule of T-P0-39). A value declared (allocated) inside the
 * region is a fresh value on every iteration: the back-edge does not reach it.
 * A function value's body runs at an unknown time after its creation: an escape
 * in it counts from the creation, a mutation in it from +infinity (whatever the
 * capture list says). Order is source order over both arms of a branch, which
 * over-approximates "some execution" (loud). The root move (`return out`)
 * transfers ownership at the return (nothing executes after it) — except a
 * `finally` block, which runs after the move: a mutation there is refused. A
 * rebinding of the local to another value and a store of a shared value into
 * it are ordered the same way. Reads that produce primitives (`out.length`,
 * `role.length`) do not make a local escape: a primitive cannot alias the
 * storage.
 *
 * A `for...of` binding over an iterable rooted at a local (`xs`, `p.items`,
 * `grid[i]`) names an ELEMENT of that local's storage (T-P0-44): a write through
 * it is a write below the root's slots, an escape of it is an escape of the
 * root's interior (also for the parameter-retention summary), and the binding
 * is never fresh — the same element may come round again. An element write
 * whose root is a parameter is marked pending (the parameter's interior,
 * T-P3-05's backward functions, `mutatesParams` of T-P0-40); one whose root is
 * a local array, a function value's parameter, or a binding over an iterable
 * with no local root (a call result, a copy) stays refused (TSL-E300), and so
 * does any write through a parameter that a rebinding to another value can
 * precede (reviewer of T-P0-44). A live view (`xs.values()`, `m.keys()`) is
 * the receiver's storage, not a copy: kept, it is a whole escape; iterated by a
 * `for...of`, it is live iteration over the receiver (TSL-E306).
 *
 * A call's RESULT type says nothing about what the call KEEPS (T-P0-39):
 * `arr.push(item)` returns a number and still stores the reference. Whether
 * an argument escapes is decided per callee, never from the result type
 * (spec 007 §3.4): an external escapes its arguments unless it is an ES
 * built-in of a known non-retaining owner (String, Math, Array reads, …, and
 * never a member of the mutating-member table), a user function
 * escapes the arguments for exactly those parameters its own body lets
 * escape (a fixpoint over the program, so retention is transitive), a local
 * function value is unknown. A call nested in a primitive-typed expression
 * (`arr.push(x) + 1`, `f(x) === 1`) or in the object of a field read is
 * examined the same way; only a primitive READ (`out.length`) is exempt.
 *
 * Mutating built-in calls (`arr.push(x)`, `map.set(k, v)`, `Object.assign(t, s)`)
 * are recognised from the ONE table of `mutating-members.ts` (T-P0-49), which
 * names the operand each member writes: the receiver the `extCall` / `libCall`
 * carries (T-P0-23), or a static's first argument. The call is a deep mutation
 * of the operand's root local, exactly like `root.f = v`: a parameter or loop
 * binding is marked pending, a local that escaped or is bound to another value
 * is refused (TSL-E300). Inside an array `for…of` body the operand's root
 * decides: the iterated array's own root is a live-iteration mutation
 * (TSL-E306), another tracked local is not, and an operand with no local root
 * (or an indirect invocation) cannot be attributed and is refused — the
 * conservative posture of spec 007 §12. Outside loops a write into an owned,
 * unescaped local is accepted (the builder pattern). A member that returns
 * its operand (`sort`, `set`, `add`, `Object.assign`) aliases the operand into
 * its result wherever the result is kept.
 *
 * A container's contents are tracked (T-P0-42): the locals (and values of
 * unknown origin: call results, module constants) stored into a local's
 * storage by its initializer, by a store into one of its places, by a
 * reassignment or by a mutating call. A write BELOW the local's own slots
 * (`w.inner.n = 5`, `arr[0].n = 5`, `w.inner.push(x)`) reaches such a value,
 * which another name holds too: refused (TSL-E300, spec 007 §2 "including the
 * values it contains by reference"). A `let` reassigned to anything but an
 * allocation is not locally allocated (spec 007 §1: EVERY reaching definition
 * allocates). */

export interface LocalMutationViolation {
  readonly decl: DeclId
  readonly code: OwnershipCode
  readonly message: string
}

export interface LocalMutationAnalysis {
  /** Per-function ownership classification (spec 007 §2): locally
   * allocated non-escaping locals are owned; parameters are borrowed
   * unless marked pending; non-move escapes are recorded. */
  readonly ownershipByFn: ReadonlyMap<DeclId, OwnershipFacts>
  /** Parameters whose interior is mutated (a field or element of theirs,
   * directly or through a `for...of` binding over them) — marked for T-P3-05's
   * backward-function translation, not refused here unless an escape of the
   * parameter can precede the write. */
  readonly pendingParams: ReadonlyMap<DeclId, readonly LocalId[]>
  /** The TSL-E300 / TSL-E306 refusals. */
  readonly violations: readonly LocalMutationViolation[]
}

const PRIMITIVE_TYPES: ReadonlySet<string> = new Set([
  "num",
  "bigint",
  "str",
  "bool",
  "undef",
  "null",
  "void",
  "lit",
])

const isPrimitiveExpr = (expr: TsirExpr): boolean => {
  const type = (expr as { readonly type?: TsirType }).type
  return type !== undefined && PRIMITIVE_TYPES.has(type.k)
}

const isAllocation = (expr: TsirExpr): boolean => {
  if (expr.k === "array" || expr.k === "object" || expr.k === "spreadUpdate" || expr.k === "spreadMerge") return true
  if (expr.k === "libCall") return expr.model.endsWith("#constructor")
  return false
}

/** Writers that can leave one value in several slots of their operand
 * (T-P0-44): `fill(v)` stores `v` everywhere, `copyWithin` copies slots onto
 * slots. Names of members of the table in `mutating-members.ts`. */
const SLOT_DUPLICATING: ReadonlySet<string> = new Set(["fill", "copyWithin"])

const isFunctionValue = (expr: TsirExpr): boolean => (expr as { readonly type?: TsirType }).type?.k === "fn"

/** Collection owners whose iterator members return a LIVE view of the receiver's
 * storage, not a copy (reviewer of T-P0-44): a slot written after the view is
 * made is seen through it (`const it = xs.values(); xs[0] = 9; [...it]` is
 * `[9, …]`), and a loop over it is live iteration. */
const LIVE_VIEW_OWNERS: ReadonlySet<string> = new Set(["Array", "ReadonlyArray", "Map", "ReadonlyMap", "Set", "ReadonlySet"])
const LIVE_VIEW_MEMBERS: ReadonlySet<string> = new Set(["values", "keys", "entries"])

/** The local whose storage a live-view call (`xs.values()`, `p.m.keys()`) looks
 * into, or `undefined`. */
function liveViewRoot(expr: TsirExpr): LocalId | undefined {
  if ((expr.k !== "extCall" && expr.k !== "libCall") || expr.receiver === undefined || expr.receiver === null) return undefined
  const parsed = parseBuiltinMember(String(expr.k === "extCall" ? expr.ext : expr.model))
  if (parsed === undefined || !parsed.instance || !LIVE_VIEW_OWNERS.has(parsed.owner) || !LIVE_VIEW_MEMBERS.has(parsed.member)) return undefined
  return exprRoot(expr.receiver)
}

/** Whether a kept result of this receiver call reaches the receiver's own slots:
 * a live view, or `valueOf`, which returns an object receiver itself. */
function resultSharesReceiverSlots(expr: TsirExpr): boolean {
  if (liveViewRoot(expr) !== undefined) return true
  if (expr.k !== "extCall" && expr.k !== "libCall") return false
  const parsed = parseBuiltinMember(String(expr.k === "extCall" ? expr.ext : expr.model))
  return parsed !== undefined && parsed.instance && parsed.member === "valueOf"
}

/** ES built-in owners whose members never keep a reference to an argument,
 * except the members of the mutating-member table (`mutating-members.ts`). Callbacks they take run
 * synchronously; their bodies are walked like any other code. */
const NON_RETAINING_OWNERS: ReadonlySet<string> = new Set([
  "String",
  "Number",
  "Boolean",
  "BigInt",
  "Math",
  "JSON",
  "Array",
  "ReadonlyArray",
  "Map",
  "ReadonlyMap",
  "Set",
  "ReadonlySet",
])

/** `Object` statics that only read (`assign`, `defineProperty`,
 * `setPrototypeOf` store their arguments and are not listed). */
const NON_RETAINING_OBJECT_STATICS: ReadonlySet<string> = new Set([
  "keys",
  "values",
  "entries",
  "hasOwn",
  "getOwnPropertyNames",
  "isFrozen",
  "isSealed",
  "isExtensible",
])

/** Whether an external / library callee (`x:es/Array#prototype.push`,
 * `lib:es/Math#max`) may keep a reference to any of its arguments. Anything
 * that is not a known non-retaining ES built-in (a package export, a global,
 * a `Function#call`, `Reflect.*`) is an uncontracted hand-off. */
export function externalRetainsArgs(id: string): boolean {
  const match = /^es\/([A-Za-z]+)#(?:prototype\.)?(.+)$/.exec(id.replace(/^(?:x|lib):/, ""))
  if (match === null) return true
  // Static members hang off the constructor interface (`NumberConstructor#isFinite`,
  // `ObjectConstructor#keys`); `Math` / `JSON` are the namespace objects.
  const owner = (match[1] as string).replace(/Constructor$/, "")
  const member = match[2] as string
  // A member that writes an operand (`push`, `set`, `add`, `fill`, `splice`,
  // `getOrInsert`, …) may store any of its arguments into it: the table does
  // not record which arguments a writer keeps, so every one of them is kept.
  // (That over-approximates `sort`'s comparator and `delete`'s key: loud.)
  if (mutatingMemberOf(id) !== undefined) return true
  if (owner === "Object") return !NON_RETAINING_OBJECT_STATICS.has(member)
  return !NON_RETAINING_OWNERS.has(owner)
}

/** Whether argument `index` of a call to the user function `callee` is kept
 * by it, from the callee's own escape facts (a fixpoint, see
 * `analyzeLocalMutation`). An unknown callee keeps everything. */
type RetentionOracle = (callee: DeclId, index: number) => boolean

/** The local a place-shaped expression is rooted at. */
function exprRoot(expr: TsirExpr): LocalId | undefined {
  if (expr.k === "var") {
    const ref = String(expr.ref)
    return ref.startsWith("l:") ? (ref as LocalId) : undefined
  }
  if (expr.k === "field") return exprRoot(expr.obj)
  if (expr.k === "index") return exprRoot(expr.arr)
  return undefined
}

function placeRoot(place: unknown): LocalId | undefined {
  const view = place as { k: string; local?: string; base?: unknown } | undefined
  if (view === undefined) return undefined
  if (view.k === "local") return view.local as LocalId
  if (view.k === "field" || view.k === "index") return placeRoot(view.base)
  return undefined
}

const placeDepth = (place: unknown): number => {
  let depth = 0
  let cursor = place as { k: string; base?: unknown } | undefined
  while (cursor !== undefined && (cursor.k === "field" || cursor.k === "index")) {
    depth += 1
    cursor = cursor.base as { k: string; base?: unknown } | undefined
  }
  return depth
}

/** What a value's storage can hold by reference (T-P0-42): the locals whose
 * value, or a part of it, is stored in it, and whether it can hold a value of
 * unknown origin (a call result, a module constant, a `yield*`). A primitive
 * holds nothing; fresh storage built of fresh parts holds nothing. */
interface Contents {
  readonly locals: ReadonlySet<LocalId>
  readonly unknown: boolean
}

const NO_CONTENTS: Contents = { locals: new Set(), unknown: false }

function joinContents(all: readonly Contents[], unknown = false): Contents {
  const locals = new Set<LocalId>()
  for (const c of all) for (const l of c.locals) locals.add(l)
  return { locals, unknown: unknown || all.some((c) => c.unknown) }
}

/** The contents a value of `expr` brings into the storage it is stored in:
 * every local referenced (not through a primitive), the captures of a closure,
 * and "unknown" for anything whose origin the function cannot see. */
function contentsOf(expr: TsirExpr): Contents {
  if (isPrimitiveExpr(expr)) return NO_CONTENTS
  const parts = (): Contents[] => exprParts(expr).filter((p) => !Array.isArray(p)).map((p) => contentsOf(p as TsirExpr))
  switch (expr.k) {
    case "var": {
      const ref = String(expr.ref)
      if (ref.startsWith("l:")) return { locals: new Set([ref as LocalId]), unknown: false }
      // A module-level value: a function is not storage; anything else is shared.
      return (expr as { readonly type?: { readonly k: string } }).type?.k === "fn" ? NO_CONTENTS : { locals: new Set(), unknown: true }
    }
    case "lit":
      return NO_CONTENTS
    case "libConst":
      return { locals: new Set(), unknown: true }
    case "lambda":
      return { locals: new Set(expr.captures), unknown: false }
    case "libCall":
    case "extCall": {
      const id = expr.k === "extCall" ? expr.ext : expr.model
      // A built-in that allocates its result holds (a copy of) its operands' parts.
      if (id.endsWith("#constructor") || returnsFreshContainer(id)) return joinContents(parts())
      return joinContents(parts(), true)
    }
    case "call":
    case "yieldStar":
      return joinContents(parts(), true)
    default:
      return joinContents(parts())
  }
}

/** Whether a value of `expr` may hold, by reference, a value another name (or
 * the outside) also holds: a local, a closure's capture, a call result, a
 * module constant (T-P0-42 contents). R-UniqueParam asks it of a fresh literal
 * argument (reviewer of T-P0-44): `touch({ inner: a })` hands the callee `a`. */
export function holdsSharedValue(expr: TsirExpr): boolean {
  const held = contentsOf(expr)
  return held.locals.size > 0 || held.unknown
}

/** Field / index steps from an operand expression to its root local. */
function operandDepth(expr: TsirExpr): number {
  if (expr.k === "field") return 1 + operandDepth(expr.obj)
  if (expr.k === "index") return 1 + operandDepth(expr.arr)
  return 0
}

/** A region of the body that changes what "precedes" means (T-P0-44): a
 * REPEATED region (a loop's condition, body and update; a `for...of` body) runs
 * again after its own later statements; a function value's body runs at an
 * unknown time after its creation (`at`), any number of times; a finalizer runs
 * after the `return`s of its `try` body and handler. Compared by identity. */
interface Frame {
  readonly role: "repeat" | "lambda" | "finally"
  readonly at: number
}

/** One occurrence of a node in evaluation order: its position (operands before
 * the node; a function value at its creation, before its body) and the frames
 * around it, outermost first. A node shared by several positions has several. */
interface Occurrence {
  readonly at: number
  readonly frames: readonly Frame[]
}

/** The evaluation-order map of a function body (T-P0-44). */
interface Timeline {
  readonly occurrences: ReadonlyMap<object, readonly Occurrence[]>
  /** The frames around each local's declaration: a `let` inside a repeated
   * region is a fresh binding on every pass; a `for...of` binding is declared
   * OUTSIDE its body (its element may come round again), a parameter outside
   * everything. */
  readonly declared: ReadonlyMap<LocalId, readonly Frame[]>
  /** `return x` of a bare local inside a `try` body or handler whose finalizer
   * runs after the move. */
  readonly moves: ReadonlyArray<{ readonly local: LocalId; readonly finalizers: ReadonlySet<Frame> }>
}

/** Loop kinds whose body runs before the first test. */
const BODY_FIRST_LOOPS: ReadonlySet<string> = new Set(["doWhile"])

function timeline(fn: TsirFunction): Timeline {
  let clock = 0
  const occurrences = new Map<object, Occurrence[]>()
  const declared = new Map<LocalId, readonly Frame[]>()
  const moves: { local: LocalId; finalizers: ReadonlySet<Frame> }[] = []
  const note = (node: object, frames: readonly Frame[]): number => {
    const at = clock++
    const list = occurrences.get(node) ?? []
    list.push({ at, frames })
    occurrences.set(node, list)
    return at
  }
  const declare = (local: LocalId, frames: readonly Frame[]): void => {
    // A local declared twice (a shared subtree) keeps its outermost frames.
    const known = declared.get(local)
    if (known === undefined || frames.length < known.length) declared.set(local, frames)
  }
  const block = (statements: readonly TsirStmt[], frames: readonly Frame[], finals: readonly Frame[]): void => {
    for (const statement of statements) stmt(statement, frames, finals)
  }
  const part = (p: TsirPart, frames: readonly Frame[], finals: readonly Frame[]): void => {
    if (Array.isArray(p)) block(p as readonly TsirStmt[], frames, finals)
    else expr(p as TsirExpr, frames, finals)
  }
  const stmt = (statement: TsirStmt, frames: readonly Frame[], finals: readonly Frame[]): void => {
    switch (statement.k) {
      case "let":
        if (statement.init !== null) expr(statement.init, frames, finals)
        declare(statement.id, frames)
        break
      case "forOf": {
        // The iterable runs once; the binding is declared outside the body.
        expr(statement.iterable, frames, finals)
        declare(statement.binding, frames)
        block(statement.body, [...frames, { role: "repeat", at: clock }], finals)
        break
      }
      case "loop": {
        // `init` runs once; condition, body and update repeat.
        block(statement.init, frames, finals)
        const inner: readonly Frame[] = [...frames, { role: "repeat", at: clock }]
        // A `do...while` runs its body before the first test.
        const bodyFirst = BODY_FIRST_LOOPS.has(statement.kind)
        if (bodyFirst) block(statement.body, inner, finals)
        if (statement.cond !== null) expr(statement.cond, inner, finals)
        if (!bodyFirst) block(statement.body, inner, finals)
        block(statement.update, inner, finals)
        break
      }
      case "try": {
        const finalizer: Frame | undefined = statement.finalizer === null ? undefined : { role: "finally", at: clock }
        const guarded = finalizer === undefined ? finals : [...finals, finalizer]
        block(statement.body, frames, guarded)
        if (statement.catchBinding !== null) declare(statement.catchBinding, frames)
        if (statement.handler !== null) block(statement.handler, frames, guarded)
        if (statement.finalizer !== null && finalizer !== undefined) block(statement.finalizer, [...frames, finalizer], finals)
        break
      }
      case "return": {
        if (statement.value === null) break
        expr(statement.value, frames, finals)
        const bare = statement.value.k === "var" ? exprRoot(statement.value) : undefined
        if (bare !== undefined && finals.length > 0) moves.push({ local: bare, finalizers: new Set(finals) })
        break
      }
      default:
        for (const p of stmtParts(statement)) part(p, frames, finals)
    }
    note(statement, frames)
  }
  const expr = (node: TsirExpr, frames: readonly Frame[], finals: readonly Frame[]): void => {
    if (node.k === "lambda") {
      // Created here; its body runs later, possibly many times, and a `return`
      // in it leaves the function value, not the enclosing `try`.
      const inner: readonly Frame[] = [...frames, { role: "lambda", at: note(node, frames) }]
      for (const param of node.params) declare(param.id, inner)
      part(node.body as TsirPart, inner, [])
      return
    }
    for (const p of exprParts(node)) part(p, frames, finals)
    note(node, frames)
  }
  for (const param of fn.params) declare(param.id, [])
  block(fn.body, [], [])
  return { occurrences, declared, moves }
}

/** The node an event happens at (T-P0-44). */
interface Anchored {
  readonly anchor: object
}

interface Facts {
  /** Every local bound in the function: `let`s, `for…of` bindings and catch
   * bindings. */
  readonly locals: Set<LocalId>
  /** Locals whose binding is an allocation in this function and whose every
   * reassignment allocates (spec 007 §1): flow-insensitive, for the facts. */
  readonly allocated: Set<LocalId>
  /** Locals whose `let` initializer allocates; their later rebindings to
   * other values are `rebinds`, ordered (T-P0-44). */
  readonly allocatedInit: ReadonlySet<LocalId>
  /** Parameters, for the pending classification. */
  readonly params: ReadonlyArray<LocalId>
  /** Locals with at least one non-move escape (flow-insensitive: the facts
   * and the retention summary). */
  readonly escaped: Set<LocalId>
  /** Every escape at the node it happens at. An escape of a `for...of`
   * binding (or of a built-in's callback parameter) is an INTERIOR escape of
   * the locals its values come from: only a write below their own slots
   * reaches what escaped. */
  readonly escapes: ReadonlyArray<{ readonly local: LocalId; readonly interior: boolean } & Anchored>
  /** Deep mutation sites: assign targets rooted at a local with a
   * field/index step, and calls of the mutating-member table whose operand is
   * rooted at a local (T-P0-49). */
  readonly deepMutations: ReadonlyArray<{ readonly root: LocalId; readonly via: "assign" | "call"; readonly depth: number } & Anchored>
  /** What each local's storage can hold by reference (T-P0-42): the values
   * stored into it by its initializer, by stores into its places, by
   * reassignments and by mutating calls. Flow-insensitive. */
  readonly contents: ReadonlyMap<LocalId, Contents>
  /** The same stores, each at its node (T-P0-44). */
  readonly stores: ReadonlyArray<{ readonly root: LocalId; readonly value: Contents } & Anchored>
  /** Whole-local reassignments to a value that is not an allocation. */
  readonly rebinds: ReadonlyArray<{ readonly root: LocalId } & Anchored>
  /** Every for-of whose iterable is rooted at a local. */
  readonly forOfs: ReadonlyArray<{ readonly root: LocalId; readonly body: readonly TsirStmt[] }>
  /** Each `for...of` binding over an iterable rooted at a local: that local and
   * the field / index steps from it to the iterated value. */
  readonly elementOf: ReadonlyMap<LocalId, { readonly root: LocalId; readonly depth: number }>
  /** Every `for...of` binding, and the locals given a new value by a
   * whole-local assignment (a rebound binding no longer names the element). */
  readonly loopBindings: ReadonlySet<LocalId>
  readonly reassigned: ReadonlySet<LocalId>
  /** The parameters of every function value (lambda) in the body (reviewer
   * amendment to T-P0-43): a write rooted at one writes the storage of whatever
   * the function value is called with. */
  readonly lambdaParams: ReadonlySet<LocalId>
  readonly timeline: Timeline
}

/** A call site whose own argument reference to `local` is not an escape: the
 * uniqueness query of R-UniqueParam (T-P0-43) asks whether the local escaped
 * ANYWHERE ELSE. */
interface ExcludedArgument {
  readonly site: TsirExpr
  readonly local: LocalId
}

function collect(fn: TsirFunction, retains: RetentionOracle, excluded?: ExcludedArgument): Facts {
  const locals = new Set<LocalId>()
  const allocated = new Set<LocalId>()
  const escaped = new Set<LocalId>()
  const escapes: { local: LocalId; anchor: object; interior: boolean }[] = []
  /** `interior`: only values the local holds escape (an element, a copy's
   * contents), not the local's own storage: a write into its own slots
   * (`xs.push(y)`, `xs[0] = y`) is not seen by the other holder. */
  const escape = (local: LocalId, anchor: object, interior = false): void => {
    escaped.add(local)
    escapes.push({ local, anchor, interior })
  }
  const deepMutations: { root: LocalId; via: "assign" | "call"; depth: number; anchor: object }[] = []
  const contents = new Map<LocalId, Contents>()
  const stores: { root: LocalId; value: Contents; anchor: object }[] = []
  const store = (root: LocalId, value: Contents, anchor: object): void => {
    const own = new Set([...value.locals].filter((l) => l !== root))
    // A value built from the root's own parts (`w.b = w.a`, `xs.push(xs[0])`,
    // `out = [...out, x]`) may put one held value in two of its slots: a write
    // through one is seen through the other (T-P0-44), like an outside value.
    const self = value.locals.has(root)
    if (own.size === 0 && !value.unknown && !self) return
    const held: Contents = { locals: own, unknown: value.unknown || self }
    contents.set(root, joinContents([contents.get(root) ?? NO_CONTENTS, held]))
    stores.push({ root, value: held, anchor })
  }
  /** Locals reassigned (a whole-local assignment) to something that does not
   * allocate: not every reaching definition allocates (spec 007 §1). */
  const reboundElsewhere = new Set<LocalId>()
  const rebinds: { root: LocalId; anchor: object }[] = []
  const reassigned = new Set<LocalId>()
  const forOfs: { root: LocalId; body: readonly TsirStmt[] }[] = []
  const elementOf = new Map<LocalId, { root: LocalId; depth: number }>()
  const elementSources = new Map<LocalId, readonly LocalId[]>()
  const params = fn.params.map((p) => p.id)
  const loopBindings = new Set<LocalId>()

  const isCall = (expr: TsirExpr): expr is Extract<TsirExpr, { k: "call" | "extCall" | "libCall" }> =>
    expr.k === "call" || expr.k === "extCall" || expr.k === "libCall"

  /** One expression scan: records every local that flows by reference out
   * of `expr` as an escape (skipping `except` — a store into a place's
   * own root reads itself), and notes receiver-mutating method calls.
   * A primitive-typed READ (`out.length`, a `num`, an `eq`) cannot alias
   * storage, so it escapes nothing itself; the calls nested in it still run
   * and are examined by `scanCalls` / `scanCall` (T-P0-39: a call's result
   * type does not say what the call keeps). `anchor` overrides the node a
   * rooted operand escapes at (a writer that returns its operand aliases it
   * when it returns, T-P0-44). */
  const scanExpr = (expr: TsirExpr, except: LocalId | undefined, resultDiscarded = false, anchor?: object): void => {
    if (isPrimitiveExpr(expr)) {
      if (isCall(expr)) scanCall(expr, except)
      else scanCalls(expr, except)
      return
    }
    if (expr.k === "var") {
      const ref = String(expr.ref)
      if (ref.startsWith("l:") && ref !== except) escape(ref as LocalId, anchor ?? expr)
      return
    }
    if (expr.k === "field" || expr.k === "index") {
      // A non-primitive read hands out a value the root HOLDS (primitive reads
      // returned above): `const e = o.a` aliases `o`'s interior, so a later
      // `o.a.n = 7` is seen through `e` (T-P3-08; the old comment assumed the
      // read value had escaped when it was stored, which is false for a value
      // built inside the root's own initializer: `let o = { a: { n: 1 } }`).
      // The root escapes like the value itself would. The object / array /
      // index sub-expressions still run: a call in them is examined
      // (`store(item).inner`).
      const root = exprRoot(expr)
      if (root !== undefined) {
        if (root !== except) escape(root, anchor ?? expr)
        scanCalls(expr, except)
        return
      }
      // A part of a value that is not a place of a local (`find(xs).inner`,
      // `pick(o)[0]`): the part is kept, so whatever that value may alias is
      // kept with it (T-P0-44).
      if (expr.k === "field") scanExpr(expr.obj, except)
      else {
        scanExpr(expr.arr, except)
        scanCalls(expr.index, except)
      }
      return
    }
    if (expr.k === "extCall") {
      // A receiver rooted at a local is read, not stored: its own storage is
      // not aliased (exactly like `out.length`). A kept non-primitive result
      // may still hold what the receiver holds (`xs.find(p)`, `m.get(k)`,
      // `xs.slice()`, `m.values()`): the receiver's interior escapes when the
      // call returns (T-P0-44). Any other receiver expression (a call result, a
      // lambda-bearing chain) is scanned like an argument.
      const call = mutatingCallOf(expr)
      if (expr.receiver !== undefined) {
        const receiverRoot = exprRoot(expr.receiver)
        if (receiverRoot === undefined) scanExpr(expr.receiver, except)
        // A kept live view (`xs.values()`) or `xs.valueOf()` sees the receiver's own slots.
        else if (!resultDiscarded && receiverRoot !== except && call?.member.returnsOperand !== true) escape(receiverRoot, expr, !resultSharesReceiverSlots(expr))
      }
      // A writer that returns its operand (`arr.sort()`, `m.set(k, v)`,
      // `mutating-members.ts` `returnsOperand`) hands the operand ITSELF to
      // whoever holds the result: `const y = arr.sort()` aliases `arr` (T-P0-49),
      // from the moment the call returns (after its own write).
      // Only a result the statement discards creates no alias.
      if (!resultDiscarded && call?.member.returnsOperand === true && call.operand !== null) scanExpr(call.operand, except, false, expr)
      for (const arg of expr.args) scanExpr(arg, except)
      return
    }
    if (expr.k === "call") {
      // A local function value is an unknown callee (T-P3-06 refines);
      // its arguments may be captured or mutated in any way.
      const unknownCallee = String(expr.callee).startsWith("l:")
      expr.args.forEach((arg, index) => {
        // The queried call's own argument: not an escape when the callee keeps
        // nothing and the result is dropped (a kept result may BE the argument).
        if (resultDiscarded && isExcludedArgument(expr, arg, index)) return
        scanExpr(arg, unknownCallee ? undefined : except)
      })
      if (!unknownCallee) return
    }
    if (expr.k === "lambda") {
      for (const captured of expr.captures) {
        if (captured !== except) escape(captured, expr)
      }
      if (Array.isArray(expr.body)) walk(expr.body as readonly TsirStmt[])
      else scanExpr(expr.body as TsirExpr, except)
      return
    }
    scanChildren(expr, except)
  }

  /** A call whose result does not carry its arguments onward (a primitive
   * result, or the operand of a comparison / read): an argument escapes
   * exactly when the callee keeps it. The rest of the operands are scanned
   * for the calls they contain. */
  function scanCall(expr: Extract<TsirExpr, { k: "call" | "extCall" | "libCall" }>, except: LocalId | undefined): void {
    let retained: (index: number) => boolean
    let keepsArgs: boolean
    if (expr.k === "call") {
      const callee = String(expr.callee)
      const unknownCallee = !callee.startsWith("v:")
      retained = (index) => unknownCallee || retains(callee as DeclId, index)
      keepsArgs = unknownCallee
    } else {
      keepsArgs = externalRetainsArgs(String(expr.k === "extCall" ? expr.ext : expr.model))
      retained = () => keepsArgs
    }
    const receiver = expr.k === "call" ? undefined : expr.receiver
    if (receiver !== undefined && receiver !== null) {
      // The container a mutating method stores into is read, not aliased:
      // only a receiver with no local root is scanned like an argument.
      if (keepsArgs && exprRoot(receiver) === undefined) scanExpr(receiver, except)
      else scanCalls(receiver, except)
    }
    expr.args.forEach((arg, index) => {
      if (isExcludedArgument(expr, arg, index)) return
      if (retained(index)) scanExpr(arg, except)
      else scanCalls(arg, except)
    })
  }

  /** Whether `arg` is the queried local passed at the queried call site to a
   * same-program parameter the callee does not keep. */
  function isExcludedArgument(call: TsirExpr, arg: TsirExpr, index: number): boolean {
    if (excluded === undefined || call !== excluded.site || call.k !== "call") return false
    if (arg.k !== "var" || String(arg.ref) !== excluded.local) return false
    const callee = String(call.callee)
    return callee.startsWith("v:") && !retains(callee as DeclId, index)
  }

  /** Examine an expression only for the calls it contains: every operand of
   * a read-shaped node runs, nothing is aliased by the node itself. */
  function scanCalls(node: TsirExpr, except: LocalId | undefined): void {
    if (isCall(node)) {
      scanCall(node, except)
      return
    }
    for (const part of exprParts(node)) {
      if (Array.isArray(part)) walk(part as readonly TsirStmt[])
      else scanCalls(part as TsirExpr, except)
    }
  }

  /** Descend into every expression-shaped child (total: object/spread fields,
   * spread sources and array items included; see `@ts-lean/tsir` (`walk.ts`)). */
  function scanChildren(node: TsirExpr, except: LocalId | undefined): void {
    for (const part of exprParts(node)) {
      if (Array.isArray(part)) walk(part as readonly TsirStmt[])
      else scanExpr(part as TsirExpr, except)
    }
  }

  const walk = (statements: readonly TsirStmt[]): void => {
    for (const statement of statements) visit(statement)
  }

  const allocatedInit = new Set<LocalId>()
  const visit = (statement: TsirStmt): void => {
    if (statement.k === "let") {
      locals.add(statement.id)
      if (statement.init !== null) {
        if (isAllocation(statement.init)) {
          allocated.add(statement.id)
          allocatedInit.add(statement.id)
          store(statement.id, contentsOf(statement.init), statement)
        }
        // A binding of another name aliases its initializer: whatever
        // flows by reference into the init is now stored in this
        // binding.
        scanExpr(statement.init, undefined)
      }
      return
    }
    if (statement.k === "assign") {
      const root = placeRoot(statement.target)
      if (root !== undefined) {
        const depth = placeDepth(statement.target)
        if (depth > 0) {
          deepMutations.push({ root, via: "assign", depth, anchor: statement })
          store(root, contentsOf(statement.value), statement)
        } else {
          reassigned.add(root)
          if (isAllocation(statement.value)) {
            store(root, contentsOf(statement.value), statement)
          } else {
            reboundElsewhere.add(root)
            rebinds.push({ root, anchor: statement })
          }
        }
        // Storage into the local's OWN place reads itself (the except);
        // a store into another root makes the value's locals escape.
        scanExpr(statement.value, root)
      }
      // An index expression inside the place (`a[f(x)] = v`) is evaluated
      // like any other operand.
      for (const index of placeExprs(statement.target)) scanExpr(index, undefined)
      return
    }
    if (statement.k === "forOf") {
      locals.add(statement.binding)
      loopBindings.add(statement.binding)
      const root = exprRoot(statement.iterable)
      if (root !== undefined) {
        forOfs.push({ root, body: statement.body })
        elementOf.set(statement.binding, { root, depth: operandDepth(statement.iterable) })
        // Iterating a place of a local reads it: the only aliases the loop
        // creates are its binding's, which name the root's elements (T-P0-44).
        // An index expression in the place still runs.
        scanCalls(statement.iterable, undefined)
      } else {
        // A live view of a local (`xs.values()`, `m.keys()`): the loop
        // consumes it, so it aliases the receiver's storage only while the
        // loop runs — live iteration over the receiver (reviewer of T-P0-44).
        const viewed = liveViewRoot(statement.iterable)
        if (viewed !== undefined) {
          forOfs.push({ root: viewed, body: statement.body })
          escape(viewed, statement.iterable, true)
          // An index expression in the receiver's place still runs.
          scanCalls(statement.iterable, undefined)
        }
        // Any other iterable expression is scanned like an operand. Its
        // elements may still be those of locals (`xs.slice()`, `m.values()`):
        // an escape of the binding is one of theirs.
        else scanExpr(statement.iterable, undefined)
        const sources = [...contentsOf(statement.iterable).locals]
        if (sources.length > 0) elementSources.set(statement.binding, sources)
      }
      walk(statement.body)
      return
    }
    if (statement.k === "return") {
      if (statement.value !== null) {
        // The root move: `return out` transfers ownership (nothing
        // executes after the return but a finalizer, see `timeline`), so a
        // bare non-primitive local return is not an escape.
        const bare = statement.value.k === "var" ? exprRoot(statement.value) : undefined
        if (bare === undefined) scanExpr(statement.value, undefined)
      }
      return
    }
    if (statement.k === "expr") {
      // The value of an expression statement is dropped: a writer that returns
      // its operand (`m.set(k, v);`) aliases nothing through its result.
      scanExpr(statement.expr, undefined, true)
      return
    }
    // A catch binding names the thrown value, allocated wherever it was thrown.
    if (statement.k === "try" && statement.catchBinding !== null) locals.add(statement.catchBinding)
    // `throw`, and every compound statement: each expression
    // position (conditions, discriminants, values) is scanned, each block
    // walked, in evaluation order.
    for (const part of stmtParts(statement)) {
      if (Array.isArray(part)) walk(part as readonly TsirStmt[])
      else scanExpr(part as TsirExpr, undefined)
    }
  }

  walk(fn.body)

  // A call of the mutating-member table writes its operand in place: a deep
  // mutation of the operand's root, exactly like an assignment into a field or
  // element of it (spec 007 §3 R-Escape, §4 R-UniqueParam). One total walk
  // after the scan, so every `for...of` binding is known.
  walkStmts(fn.body, {
    expr: (expr) => {
      const call = mutatingCallOf(expr)
      if (call === undefined) return
      const root = mutatedLocalOf(call)
      if (root === undefined) {
        // An operand with no local root (`pick(item).push(1)`): the written value
        // may be, or be part of, any local that flows into the operand. Each is
        // written below its own slots (the indirect invocation is R-External).
        // A fresh temporary (`[...new Set([...a, ...b])].sort()`) is written, not
        // what it was built from.
        if (call.member.indirect === true || call.operand === null || isFreshTemporary(call.operand)) return
        for (const reached of contentsOf(call.operand).locals) {
          deepMutations.push({ root: reached, via: "call", depth: 2, anchor: expr })
        }
        return
      }
      // Writing the operand's own storage is one step below its value: `xs.push(x)`
      // is like `xs[i] = x`, `w.inner.push(x)` like `w.inner[i] = x`.
      deepMutations.push({ root, via: "call", depth: operandDepth(call.operand as TsirExpr) + 1, anchor: expr })
      // The call may store any other operand into the operand's storage; a
      // writer that puts one value in several slots (`fill`) or copies slots
      // onto slots (`copyWithin`) makes the operand hold one value twice.
      const stored = joinContents(exprParts(expr).filter((p) => !Array.isArray(p) && p !== call.operand).map((p) => contentsOf(p as TsirExpr)))
      store(root, SLOT_DUPLICATING.has(call.member.member) ? { locals: stored.locals, unknown: true } : stored, expr)
    },
  })
  for (const local of reboundElsewhere) allocated.delete(local)

  // A built-in's callback is handed the values of its receiver and arguments
  // (`xs.forEach((x) => ...)`, `xs.reduce((acc, x) => ..., init)`): its
  // parameters name them like a `for...of` binding does. A function value that
  // is not a literal there (`xs.forEach(keep)`) may keep any of them: their
  // interior escapes (T-P0-44).
  walkStmts(fn.body, {
    expr: (expr) => {
      if (expr.k !== "extCall" && expr.k !== "libCall") return
      const parts = exprParts(expr).filter((p): p is TsirExpr => !Array.isArray(p))
      const values = parts.filter((p) => p.k !== "lambda" && !isFunctionValue(p))
      const sources = [...joinContents(values.map(contentsOf)).locals]
      if (sources.length === 0) return
      for (const p of parts) {
        if (p.k === "lambda") for (const param of p.params) elementSources.set(param.id, sources)
        else if (isFunctionValue(p)) for (const source of sources) escape(source, expr, true)
      }
    },
  })

  // An escape of a `for...of` binding is an escape of the interior of the
  // locals its elements come from (T-P0-44): `for (const it of xs)
  // bag.push(it)` publishes `xs`'s elements, and so does iterating a copy
  // (`xs.slice()`) or a view (`m.values()`), or a callback's parameter.
  // Transitive over nested bindings.
  for (const event of [...escapes]) {
    const seen = new Set<LocalId>([event.local])
    const work = [event.local]
    for (let local = work.pop(); local !== undefined; local = work.pop()) {
      const element = elementOf.get(local)
      for (const source of element !== undefined ? [element.root] : (elementSources.get(local) ?? [])) {
        if (seen.has(source)) continue
        seen.add(source)
        escape(source, event.anchor, true)
        work.push(source)
      }
    }
  }

  const lambdaParams = new Set<LocalId>()
  walkStmts(fn.body, {
    expr: (expr) => {
      if (expr.k === "lambda") for (const param of expr.params) lambdaParams.add(param.id)
    },
  })
  return {
    lambdaParams,
    locals,
    allocated,
    allocatedInit,
    params,
    escaped,
    escapes,
    deepMutations,
    forOfs,
    elementOf,
    loopBindings,
    reassigned,
    contents,
    stores,
    rebinds,
    timeline: timeline(fn),
  }
}

/** Whether an event at `before` can precede one at `write` for a value of the
 * local declared inside `declared` (T-P0-44): earlier in evaluation order, or
 * sharing a repeated region the local is not declared in (the back-edge). A
 * function value's body entered after the declaration runs at an unknown time
 * after its creation: an event in it counts from the creation, a write in it
 * from +infinity. */
function canPrecede(before: Occurrence, write: Occurrence, declared: readonly Frame[]): boolean {
  const later = (frame: Frame): boolean => frame.role === "lambda" && !declared.includes(frame)
  const since = before.frames.find(later)?.at ?? before.at
  const until = write.frames.some(later) ? Number.POSITIVE_INFINITY : write.at
  if (since < until) return true
  return before.frames.some((frame) => frame.role !== "finally" && !declared.includes(frame) && write.frames.includes(frame))
}

/** The module-level declaration a place-shaped operand is rooted at
 * (`shared`, `table.rows`), when it is not a function. */
function moduleRoot(expr: TsirExpr): string | undefined {
  if (expr.k === "var") {
    const ref = String(expr.ref)
    const type = (expr as { readonly type?: { readonly k: string } }).type
    return ref.startsWith("v:") && type?.k !== "fn" ? ref : undefined
  }
  if (expr.k === "field") return moduleRoot(expr.obj)
  if (expr.k === "index") return moduleRoot(expr.arr)
  return undefined
}

/** The local a mutating-table call writes (T-P0-49): the root of its operand
 * (the receiver, or a static's first argument, `mutating-members.ts`), or
 * `undefined` when the write cannot be attributed to a local: no operand (a
 * receiver the lowering did not keep), an operand with no local root (a call
 * result), or an indirect invocation (`f.call(xs, …)`: the invoked function
 * is not in the IR, so what it writes is unknown). */
function mutatedLocalOf(call: MutatingCall): LocalId | undefined {
  if (call.member.indirect === true || call.operand === null) return undefined
  return exprRoot(call.operand)
}

/** Whether the statement list contains a call of the mutating-member table
 * (ext or library call) that can hit the array iterated by the loop rooted at
 * `loopRoot`. The written operand is attributed to its root local (spec 007
 * §12): another tracked local cannot be the iterated array (the same
 * name-based aliasing rule the index-write check uses; a local bound to another
 * value is refused by the escape rule, TSL-E300); the iterated array's own root
 * is a live-iteration mutation; a write that cannot be attributed
 * ({@link mutatedLocalOf}) stays refused. */
function hasMutatingCall(body: readonly TsirStmt[], loopRoot: LocalId): boolean {
  let found = false
  walkStmts(body, {
    expr: (expr) => {
      if (found) return
      const call = mutatingCallOf(expr)
      if (call === undefined) return
      // A fresh temporary (`[...xs].sort()`) is a copy nothing else holds: it
      // is not the iterated array (T-P3-08: this refused `sortedCopyInLoop`
      // once the pass ran in extraction). An indirect invocation stays refused.
      if (call.member.indirect !== true && call.operand !== null && isFreshTemporary(call.operand)) return
      const root = mutatedLocalOf(call)
      if (root === undefined || root === loopRoot) found = true
    },
  })
  return found
}

function mutatesRootIn(root: LocalId, body: readonly TsirStmt[]): boolean {
  let found = false
  walkStmts(body, {
    stmt: (statement) => {
      if (statement.k === "assign" && placeDepth(statement.target) > 0 && placeRoot(statement.target) === root) found = true
    },
  })
  return found
}

/** Per-function facts, with parameter retention resolved to a fixpoint.
 *
 * A parameter is RETAINED by its function when the function's own body lets
 * it escape (stored, captured, handed to a retaining call, bound to another
 * name). Callers consult that summary for calls whose result is primitive
 * (T-P0-39). The iteration starts from "nothing is retained" and only ever
 * adds parameters, so it terminates after at most `#params + 1` rounds and a
 * recursive read-only function is not made retaining by its own recursion. A
 * callee outside the program keeps every argument. */
function retentionFixpoint(functions: readonly TsirFunction[]): { readonly facts: Map<DeclId, Facts>; readonly oracle: RetentionOracle } {
  const byId = new Map<DeclId, TsirFunction>()
  for (const fn of functions) byId.set(fn.id, fn)
  const retained = new Map<DeclId, Set<number>>()
  const oracle: RetentionOracle = (callee, index) => {
    const target = byId.get(callee)
    if (target === undefined || index >= target.params.length) return true
    return retained.get(callee)?.has(index) === true
  }
  for (;;) {
    const facts = new Map<DeclId, Facts>()
    let changed = false
    for (const fn of functions) {
      const own = collect(fn, oracle)
      facts.set(fn.id, own)
      const set = retained.get(fn.id) ?? new Set<number>()
      fn.params.forEach((param, index) => {
        if (own.escaped.has(param.id) && !set.has(index)) {
          set.add(index)
          changed = true
        }
      })
      retained.set(fn.id, set)
    }
    if (!changed) return { facts, oracle }
  }
}

/** The TSL-E300 finding of one deep mutation, or `undefined` (T-P0-44: every
 * rule is "can precede", see `canPrecede`). A write through a `for...of` binding
 * over a place of a local is a write of that local's interior; a parameter
 * reached that way (or directly) is added to `pending`. */
function escapeFinding(
  facts: Facts,
  mutation: Facts["deepMutations"][number],
  pending: Set<LocalId>,
): string | undefined {
  const { occurrences, declared, moves } = facts.timeline
  // A node the timeline missed is taken at its most conservative position.
  const writes = occurrences.get(mutation.anchor) ?? [{ at: Number.POSITIVE_INFINITY, frames: [] }]
  const precedes = (local: LocalId, anchors: readonly object[]): boolean => {
    const home = declared.get(local) ?? []
    return anchors.some((anchor) =>
      (occurrences.get(anchor) ?? [{ at: -1, frames: [] }]).some((before) => writes.some((write) => canPrecede(before, write, home))),
    )
  }
  /** The escapes of `local` a write `depth` steps below it can reach. */
  const escapesOf = (local: LocalId, below: number): object[] =>
    facts.escapes.filter((e) => e.local === local && (!e.interior || below >= 2)).map((e) => e.anchor)

  // Resolve element bindings to the local whose storage they name.
  const chain: LocalId[] = []
  const chainDepth: number[] = []
  let root = mutation.root
  let depth = mutation.depth
  let attributed = true
  while (facts.loopBindings.has(root) && !chain.includes(root)) {
    chain.push(root)
    chainDepth.push(depth)
    const element = facts.elementOf.get(root)
    if (element === undefined || facts.reassigned.has(root)) {
      attributed = false
      break
    }
    root = element.root
    depth += element.depth + 1
  }

  // A parameter's interior is written: pending for T-P3-05 whatever the verdict.
  const isParam = attributed && facts.params.includes(root)
  if (isParam) pending.add(root)

  // `return x` moved the value out; a finalizer still runs after it.
  for (const name of attributed ? [...chain, root] : chain) {
    const moved = moves.some((move) => move.local === name && writes.some((write) => write.frames.some((frame) => move.finalizers.has(frame))))
    if (moved) return `mutation of ${name} in a finally block after \`return\` moved it out (spec 007 R-Escape)`
  }
  // An element binding is never fresh: the loop may reach the same element
  // again, after its publication in an earlier pass.
  for (const [index, binding] of chain.entries()) {
    if (precedes(binding, escapesOf(binding, chainDepth[index] as number))) {
      return `mutation through ${binding}, an element another holder may already reach: it escaped before the write, or in an earlier pass of its loop (spec 007 R-Escape)`
    }
  }
  if (!attributed) return `mutation of ${mutation.root} through a name bound to a value allocated elsewhere (spec 007 R-Escape)`

  const rebound = facts.rebinds.filter((r) => r.root === root).map((r) => r.anchor)
  if (isParam) {
    // A parameter rebound to another value before the write (`o = p; o.n = 1`)
    // writes THAT value, which its own holder observes, not the caller's
    // argument the backward function would update (reviewer of T-P0-44).
    if (precedes(root, rebound)) return `mutation of parameter ${root} after it was rebound to a value allocated elsewhere (spec 007 R-Escape)`
    // Uniqueness at the call sites is T-P3-05's; the escape rule is not
    // (spec 007 §3 counterexample: `result.push(o); o.timeout = 0` with `o` a
    // parameter): a write that a store / capture / retaining call of the
    // parameter can precede is refused.
    if (precedes(root, escapesOf(root, depth))) return `mutation of parameter ${root} after it escaped (spec 007 R-Escape)`
    return undefined
  }
  // A write through a function value's own parameter (`aa.forEach((a) => {
  // a.push(9) })`, `const f = (a) => { a.push(1) }; f(inner)`) writes the
  // storage of the value the callback is CALLED with: an element of the
  // host's receiver, the receiver itself (`forEach`'s third argument), or
  // anything a function value is handed. JavaScript mutates the caller's
  // value; the model passes the callback a value, so the write is lost to
  // every other holder (reviewer amendment to T-P0-43; v0 refuses a lambda
  // that mutates its parameter, T-P3-05 / T-P3-06, as TSL-E230 does at
  // lowering for an assignment). Parameter mutation through callbacks is
  // in `mutatesParams` (T-P0-40).
  if (facts.lambdaParams.has(root)) {
    return `mutation through ${root}, a parameter of a function value: it writes the value the function is called with, which the caller still holds (spec 007 R-Escape)`
  }
  // An element of a local array: the elements' own sharing (a value stored
  // twice, `fill`, a copy's elements) is not tracked per element: loud.
  if (chain.length > 0) return `mutation of ${mutation.root} through a name bound to a value allocated elsewhere (spec 007 R-Escape)`
  if (!facts.locals.has(root)) return undefined // captures: T-P3-06
  if (!facts.allocatedInit.has(root) || precedes(root, rebound)) {
    return `mutation of ${root} through a name bound to a value allocated elsewhere (spec 007 R-Escape)`
  }
  if (precedes(root, escapesOf(root, depth))) return `mutation of ${root} after the value escaped (spec 007 R-Escape)`
  // A write BELOW the root's own slots (`w.inner.n = 5`, `arr[0].n = 5`,
  // `w.inner.push(x)`) reaches a value the root holds by reference; when
  // that value came from another name or from outside the function before the
  // write, the other holder observes it (spec 007 §2: no escape of the rooted
  // value, "including the values it contains by reference", T-P0-42).
  if (depth < 2) return undefined
  const held = joinContents(facts.stores.filter((st) => st.root === root && precedes(root, [st.anchor])).map((st) => st.value))
  if (held.locals.size === 0 && !held.unknown) return undefined
  const from = held.locals.size > 0 ? [...held.locals].sort().join(", ") : "a value from outside the function"
  return `mutation through ${root} reaches a value it holds by reference (${from}): the other holder observes the write (spec 007 R-Escape)`
}

/** Analyze every function of the program. Pure and order-stable. */
export function analyzeLocalMutation(program: TsirProgram): LocalMutationAnalysis {
  const ownershipByFn = new Map<DeclId, OwnershipFacts>()
  const pendingParams = new Map<DeclId, LocalId[]>()
  const violations: LocalMutationViolation[] = []

  const functions = program.modules.flatMap((m) => m.functions)
  const factsByFn = retentionFixpoint(functions).facts

  for (const module of program.modules) {
    for (const fn of module.functions) {
      const facts = factsByFn.get(fn.id) as Facts

      // Live iteration (spec 007 §7): the iterated array must not be
      // structurally mutated by its own loop body, and a receiver-
      // mutating method call in the body cannot be attributed (and so
      // cannot be excluded) — refused.
      for (const loop of facts.forOfs) {
        const structural = mutatesRootIn(loop.root, loop.body)
        const unattributable = hasMutatingCall(loop.body, loop.root)
        if (structural || unattributable) {
          violations.push({
            decl: fn.id,
            code: "TSL-E306",
            message: `live iteration: the for-of over ${loop.root} can be mutated by its own body — JS iteration is live, the model iterates a snapshot`,
          })
        }
      }

      // Escape rule (spec 007 §3): a deep mutation that an escape of its root
      // can precede is refused; a mutation through a name bound to another
      // value is refused (the storage belongs to that value's owner).
      const pending = new Set<LocalId>()
      for (const mutation of facts.deepMutations) {
        const finding = escapeFinding(facts, mutation, pending)
        if (finding !== undefined) violations.push({ decl: fn.id, code: "TSL-E300", message: finding })
      }

      const owned: LocalId[] = []
      for (const local of facts.locals) {
        if (facts.allocated.has(local) && !facts.escaped.has(local)) {
          owned.push(local)
        }
      }
      // Disjoint from `escapingLocals` (spec 007 §2): a parameter the body
      // stores or hands to a retaining call is escaping, not borrowed.
      const borrowed: LocalId[] = facts.params.filter((p) => !pending.has(p) && !facts.escaped.has(p))
      ownershipByFn.set(fn.id, {
        ownedLocals: owned,
        borrowedLocals: borrowed,
        escapingLocals: [...facts.escaped],
      })
      if (pending.size > 0) pendingParams.set(fn.id, [...pending])
    }
  }

  // A module-level value written in place (`shared.push(4)` in a function, or
  // in another constant's initializer): every function of the program reads
  // the same value, so it has escaped by definition (spec 007 §3.2, a place
  // whose lifetime exceeds the local scope). The per-function facts never see
  // it (its root is not a local); T-P3-08 found it with the lowering's
  // TSL-E313 turned off.
  const moduleWrites = (decl: DeclId, visit: (visitor: TsirVisitor) => void): void => {
    visit({
      expr: (expr) => {
        const call = mutatingCallOf(expr)
        if (call === undefined || call.operand === null) return
        const root = moduleRoot(call.operand)
        if (root === undefined) return
        violations.push({
          decl,
          code: "TSL-E300",
          message: `mutation of the module-level value ${root}, which every caller shares (spec 007 R-Escape)`,
        })
      },
    })
  }
  for (const module of program.modules) {
    for (const fn of module.functions) moduleWrites(fn.id, (visitor) => walkStmts(fn.body, visitor))
    for (const constant of module.constants) moduleWrites(constant.id as DeclId, (visitor) => walkExpr(constant.value, visitor))
  }

  // One refusal per function, rule and rooted value: a value written by several
  // sites after its escape (`Object.assign(o, …)` then `o.n = 5`) is one finding.
  const seen = new Set<string>()
  const unique = violations.filter((v) => {
    const key = `${v.decl}\u0000${v.code}\u0000${v.message}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  return { ownershipByFn, pendingParams, violations: unique }
}

/** What R-UniqueParam needs to know about a last-use argument (T-P0-43). */
export interface ArgumentOwnership {
  /** The local escaped somewhere other than this call's own argument position:
   * bound to another name, stored into a container, captured, handed to a
   * retaining callee, or kept by this very callee or through the call's result. */
  readonly escapedElsewhere: boolean
  /** Every definition of the local allocates in the caller (spec 007 §1). */
  readonly allocated: boolean
  /** The local is a parameter of the caller (its owner is the caller's caller). */
  readonly isParam: boolean
  /** The local's storage holds, by reference, a value another name (or the
   * outside) also holds (T-P0-42 contents): `const w = { inner: x }` holds `x`
   * (reviewer amendment to T-P0-43). */
  readonly holdsShared: boolean
}

/** The escape and allocation facts of a local at one call site, over the whole
 * program's retention summaries (computed once). Pure. */
export function argumentOwnershipOracle(program: TsirProgram): (fn: TsirFunction, local: LocalId, site: TsirExpr) => ArgumentOwnership {
  const { oracle } = retentionFixpoint(program.modules.flatMap((m) => m.functions))
  return (fn, local, site) => {
    const facts = collect(fn, oracle, { site, local })
    const held = facts.contents.get(local)
    return {
      escapedElsewhere: facts.escaped.has(local),
      allocated: facts.allocated.has(local),
      isParam: fn.params.some((p) => p.id === local),
      holdsShared: held !== undefined && (held.locals.size > 0 || held.unknown),
    }
  }
}
