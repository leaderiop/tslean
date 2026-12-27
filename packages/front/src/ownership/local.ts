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
import { builtinCallOf } from "@ts-lean/tsir/builtins"
import { everyRoot, isFreshStorage, isUniquelyOwned, isWritableStorage, leavesWritable, NO_FRESH_RESULTS, returnedLocal, valueRoots, valueShape, writeCallOf, type FreshResults, type WriteCall } from "../value-sources.ts"
import { PRIMITIVE_KINDS, exprParts, placeExprs, settle, stmtParts, walkExpr, walkStmts, type TsirPart, type TsirVisitor } from "@ts-lean/tsir"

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
 * capture list says). Two events in different arms of one `if` / `switch` never
 * run in one pass of it (T-P0-63): only a repeated region or a function value
 * around the branch (the cases above) orders them. The root move (`return out`)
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
 * a local array is checked like a write below that array's slots (T-P0-63):
 * accepted when the array was allocated here, holds no value twice and nothing
 * shared, and no escape of it or of an element can precede the write. One whose
 * root is a function value's parameter, or a binding over an iterable with no
 * local root (a call result, a copy), stays refused (TSL-E300), and so does any
 * write through a parameter that a rebinding to another value can precede
 * (reviewer of T-P0-44), a reassignment to an allocation included (`p = { n: 0 }`,
 * `p = { ...p }`: the write no longer reaches the caller's argument, T-P3-16);
 * such a write leaves the parameter not pending. A live view (`xs.values()`, `m.keys()`) is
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
 * are recognised from the catalogue's `writes` fact (`@ts-lean/tsir/builtins`; T-P0-49, T-BLT-02), which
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
 * allocates).
 *
 * Slots are told apart where that is sound (T-P0-63). A store fills the field
 * of the root it names (`w.a = p`, a literal's fields; an element or a whole-value
 * writer fills any slot), and a write below one field reaches only the stores
 * into that field. A part read (`const e = o.a`, `xs[i]`) escapes only what is
 * below that slot: a write into the root's own slots or below another field is
 * not seen through it. That needs the root's slots to hold distinct values, so a
 * part read of a parameter, a binding, or a local that may hold one value twice
 * (a self store, `fill`, `copyWithin`) is a whole escape. A rebuild from the
 * root's own value (`out = [...out, x]`, `o = { ...o, b: x }`) carries each old
 * slot over once: it is not a self store. */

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

const isPrimitiveExpr = (expr: TsirExpr): boolean => {
  const type = (expr as { readonly type?: TsirType }).type
  return type !== undefined && PRIMITIVE_KINDS.has(type.k)
}

/** The node kinds whose value is built of their operands: `scanExpr` reads their sources. */
const isValueBuilder = (expr: TsirExpr): boolean =>
  expr.k === "cond" || expr.k === "logic" || expr.k === "assumeCast" || expr.k === "array" || expr.k === "object" ||
  expr.k === "spreadUpdate" || expr.k === "spreadMerge" || expr.k === "lambda"

const isFunctionValue = (expr: TsirExpr): boolean => (expr as { readonly type?: TsirType }).type?.k === "fn"

/** "Locally allocated" (spec 007 §1) is `isFreshStorage` (`value-sources.ts`) of a value with slots a write can reach. A function
 * value is fresh storage too (a closure holds its captures), but it has no slots: no write through a local reaches it, and a
 * local naming it is not an owned container, so it never makes its local allocated. */
const allocatesStorage = (expr: TsirExpr, fresh: FreshResults = NO_FRESH_RESULTS): boolean => isFreshStorage(expr, fresh) && !isFunctionValue(expr)

/** Whether a kept result of this receiver call reaches the receiver's own slots:
 * a live view (`xs.values()`), or `valueOf`, which returns an object receiver
 * itself (a returns-operand mutator hands the operand over instead, which the
 * caller handles as an alias). */
function sharesReceiverSlots(expr: TsirExpr): boolean {
  if (expr.k !== "extCall" && expr.k !== "libCall") return false
  const identity = writeCallOf(expr)?.returnsOperand !== true
  return valueShape(expr).sources.some((source) => source.k === "view" || (identity && source.k === "is" && source.of === expr.receiver))
}

/** The local whose storage a live-view call (`xs.values()`, `p.m.keys()`) looks
 * into, or `undefined`. */
function liveViewedLocal(expr: TsirExpr): LocalId | undefined {
  const view = valueShape(expr).sources.find((source) => source.k === "view")
  return view === undefined ? undefined : exprRoot(view.of)
}

/** Whether an external / library callee (`x:es/Array#prototype.push`,
 * `lib:es/Math#max`) may keep a reference to any of its arguments: the catalogue
 * row's `retainsArgs` fact. A member that writes an operand (`push`, `set`, `add`,
 * `fill`, `splice`, `getOrInsert`, …) may store any of its arguments into it and
 * retains every one of them (that over-approximates `sort`'s comparator and
 * `delete`'s key: loud). Anything that is not an ES built-in (a package export, an
 * `x:effect/…` model) is an uncontracted hand-off: it retains. */
function callRetainsArgs(expr: Extract<TsirExpr, { readonly k: "extCall" | "libCall" }>): boolean {
  const call = builtinCallOf(expr)
  return call === undefined || call.row.facts.retainsArgs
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

/** The contents a value of `expr` brings into the storage it is stored in: every
 * local its value is, is part of, views or holds (`valueRoots` of
 * `value-sources.ts`), the captures of a closure, and "unknown" for anything
 * whose origin the function cannot see. An operand that is only READ (a `cond`
 * test, an index key, a `when` test) brings nothing: it is not a source of the value. */
function valueContents(expr: TsirExpr, fresh: FreshResults = NO_FRESH_RESULTS): Contents {
  const roots = valueRoots(expr, fresh)
  return { locals: everyRoot(roots), unknown: roots.opaque }
}

/** Field / index steps from an operand expression to its root local. */
function operandDepth(expr: TsirExpr): number {
  if (expr.k === "field") return 1 + operandDepth(expr.obj)
  if (expr.k === "index") return 1 + operandDepth(expr.arr)
  return 0
}

/** The first step below a root (T-P0-63): a field name, or `null` for an element
 * (an index key) or a step the analysis does not name. */
type Slot = string | null

/** The first step of a place-shaped expression (`o.a.b` is `a`, `xs[0].n` is `null`). */
function exprStep(expr: TsirExpr): Slot {
  for (let cursor = expr; ; ) {
    const inner = cursor.k === "field" ? cursor.obj : cursor.k === "index" ? cursor.arr : undefined
    if (inner === undefined) return null
    if (inner.k === "var") return cursor.k === "field" ? cursor.name : null
    cursor = inner
  }
}

/** The first step of an assignment target (`o.a.n = v` is `a`). */
function placeStep(place: unknown): Slot {
  for (let cursor = place as { k: string; name?: string; base?: unknown } | undefined; cursor !== undefined; ) {
    const base = cursor.base as { k: string } | undefined
    if (cursor.k !== "field" && cursor.k !== "index") return null
    if (base?.k === "local") return cursor.k === "field" ? (cursor.name ?? null) : null
    cursor = base as typeof cursor
  }
  return null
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
  /** The branch arms around it, outermost first (T-P0-63): two occurrences
   * in different arms of one `if` / `switch` never run in one pass of it. */
  readonly arms: readonly Arm[]
}

/** One arm of a branch statement: `then` is 0 and `else` 1; a `switch` case is
 * its index and `default` the number of cases (TSIR cases never fall through). */
interface Arm {
  readonly branch: object
  readonly arm: number
}

/** Whether two arm paths diverge at one branch statement (T-P0-63). */
function exclusiveArms(a: readonly Arm[], b: readonly Arm[]): boolean {
  for (let index = 0; index < Math.min(a.length, b.length); index += 1) {
    const [x, y] = [a[index] as Arm, b[index] as Arm]
    if (x.branch !== y.branch) return false
    if (x.arm !== y.arm) return true
  }
  return false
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
  let arms: readonly Arm[] = []
  const inArm = (branch: object, arm: number, run: () => void): void => {
    const outer = arms
    arms = [...outer, { branch, arm }]
    run()
    arms = outer
  }
  const note = (node: object, frames: readonly Frame[]): number => {
    const at = clock++
    const list = occurrences.get(node) ?? []
    list.push({ at, frames, arms })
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
      case "if":
        // The test runs once; exactly one arm follows it (T-P0-63).
        expr(statement.cond, frames, finals)
        inArm(statement, 0, () => block(statement.then, frames, finals))
        inArm(statement, 1, () => block(statement.else, frames, finals))
        break
      case "switch":
        // Literal cases, none falling through: exactly one body runs.
        expr(statement.scrutinee, frames, finals)
        statement.cases.forEach((c, index) => inArm(statement, index, () => block(c.body, frames, finals)))
        if (statement.default !== null) {
          const fallback = statement.default
          inArm(statement, statement.cases.length, () => block(fallback, frames, finals))
        }
        break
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
  readonly escapes: ReadonlyArray<{ readonly local: LocalId; readonly interior: boolean; readonly part?: Slot } & Anchored>
  /** Deep mutation sites: assign targets rooted at a local with a
   * field/index step, and calls of the mutating-member table whose operand is
   * rooted at a local (T-P0-49). */
  readonly deepMutations: ReadonlyArray<{ readonly root: LocalId; readonly via: "assign" | "call"; readonly depth: number; readonly step: Slot } & Anchored>
  /** What each local's storage can hold by reference (T-P0-42): the values
   * stored into it by its initializer, by stores into its places, by
   * reassignments and by mutating calls. Flow-insensitive. */
  readonly contents: ReadonlyMap<LocalId, Contents>
  /** The same stores, each at its node (T-P0-44) and the field of the root it
   * fills (T-P0-63; `null`: any slot). A store through a `for...of` binding is
   * also a store into the local its chain iterates, at any slot (review of
   * T-P0-63: `for (const it of xs) it.a = p` makes `xs` hold `p`). */
  readonly stores: ReadonlyArray<{ readonly root: LocalId; readonly value: Contents; readonly path: Slot } & Anchored>
  /** Locals whose storage may hold one value in two slots, or itself (a store of
   * the local's own value or part into it, `fill`, `copyWithin`): a part of
   * one may be any part of it (T-P0-63). */
  readonly selfStored: ReadonlySet<LocalId>
  /** Whole-local reassignments to a value that is not an allocation, and every
   * whole-parameter reassignment, an allocation included (T-P3-16): after it the
   * parameter no longer names the caller's argument. */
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

function collect(fn: TsirFunction, retains: RetentionOracle, excluded?: ExcludedArgument, fresh: FreshResults = NO_FRESH_RESULTS): Facts {
  // A call of a user function with a fresh result (T-P6-75) allocates what it returns and holds nothing: a local it
  // initialises is locally allocated (spec 007 §1), and a value it is stored into holds nothing from it.
  const contentsOf = (expr: TsirExpr): Contents => valueContents(expr, fresh)
  const locals = new Set<LocalId>()
  const allocated = new Set<LocalId>()
  const escaped = new Set<LocalId>()
  const escapes: { local: LocalId; anchor: object; interior: boolean; part?: Slot }[] = []
  /** `interior`: only values the local holds escape (an element, a copy's
   * contents), not the local's own storage: a write into its own slots
   * (`xs.push(y)`, `xs[0] = y`) is not seen by the other holder. `part`: the
   * value read is a part of the local (`o.a`, `xs[i]`, T-P0-63), what is below
   * that slot escapes; `escapeFinding` widens it to the whole local when the
   * local's slots may share a value. */
  const escape = (local: LocalId, anchor: object, interior = false, part?: Slot): void => {
    escaped.add(local)
    escapes.push(part === undefined ? { local, anchor, interior } : { local, anchor, interior, part })
  }
  const deepMutations: { root: LocalId; via: "assign" | "call"; depth: number; step: Slot; anchor: object }[] = []
  const contents = new Map<LocalId, Contents>()
  const stores: { root: LocalId; value: Contents; path: Slot; anchor: object }[] = []
  const selfStored = new Set<LocalId>()
  const store = (root: LocalId, value: Contents, anchor: object, path: Slot = null): void => {
    record(root, value, anchor, path)
    // A store through a `for...of` binding (`it.a = p`, `row.push(p)`) fills an
    // element of the local its chain iterates: a store into that local, below one
    // of its elements, whose slot is not named (review of T-P0-63). Bindings are
    // known here: a loop's is set before its body is walked, and mutating calls
    // are recorded after the whole scan.
    const seen = new Set<LocalId>([root])
    let target = root
    for (let element = elementOf.get(target); element !== undefined && !seen.has(element.root); element = elementOf.get(target)) {
      target = element.root
      seen.add(target)
    }
    if (target !== root) record(target, value, anchor, null)
  }
  const record = (root: LocalId, value: Contents, anchor: object, path: Slot): void => {
    const own = new Set([...value.locals].filter((l) => l !== root))
    // A value built from the root's own parts (`w.b = w.a`, `xs.push(xs[0])`,
    // `out = [...out, out[0]]`) may put one held value in two of its slots: a
    // write through one is seen through the other (T-P0-44), like an outside
    // value. It fills no one slot: the source slot is shared too (T-P0-63).
    const self = value.locals.has(root)
    if (self) selfStored.add(root)
    if (own.size === 0 && !value.unknown && !self) return
    const held: Contents = { locals: own, unknown: value.unknown || self }
    contents.set(root, joinContents([contents.get(root) ?? NO_CONTENTS, held]))
    stores.push({ root, value: held, path: self ? null : path, anchor })
  }
  /** The stores of an allocation into `root` (T-P0-63): an object literal fills
   * each field with its own value; a rebuild from the root's own value
   * (`out = [...out, x]`, `o = { ...o, b: x }`) carries the old slots over, each
   * once, and adds the rest; anything else fills unnamed slots. */
  const storeAllocation = (root: LocalId, value: TsirExpr, anchor: object): void => {
    const isRoot = (expr: TsirExpr): boolean => expr.k === "var" && String(expr.ref) === root
    if (value.k === "object" || (value.k === "spreadUpdate" && isRoot(value.base))) {
      for (const f of value.fields) store(root, contentsOf(f.value), anchor, f.name)
      return
    }
    if (value.k === "array") {
      const spreads = value.items.filter((item) => item.k === "spread" && isRoot(item.value))
      if (spreads.length === 1) {
        store(root, joinContents(value.items.filter((item) => !spreads.includes(item)).map((item) => contentsOf(item.value))), anchor)
        return
      }
    }
    store(root, contentsOf(value), anchor)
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
    // A local, or a place rooted at one (`o.a`, `xs[i]`, `p.items[0]`): the value is the root's value, or a
    // part of it, so every root `valueRoots` reports escapes with it. A non-primitive read hands out a value
    // the root HOLDS (primitive reads returned above): `const e = o.a` aliases `o`'s interior, so a later
    // `o.a.n = 7` is seen through `e` (T-P3-08; a value built inside the root's own initializer,
    // `let o = { a: { n: 1 } }`, is not escaped by its own construction). The index key and any call in the
    // place are still examined (`store(item).inner`, `xs[f(y)]`). A part of a value that is not a place of a
    // local (`find(xs).inner`, `pick(o)[0]`) is kept, so whatever that value may alias is kept with it (T-P0-44).
    if (expr.k === "var" || ((expr.k === "field" || expr.k === "index") && exprRoot(expr) !== undefined)) {
      // A part (`o.a`, `xs[i]`) hands out what is below one slot of its root (T-P0-63).
      const placed = exprRoot(expr)
      const part = expr.k === "var" ? undefined : exprStep(expr)
      for (const root of everyRoot(valueRoots(expr))) if (root !== except) escape(root, anchor ?? expr, false, root === placed ? part : undefined)
      if (expr.k !== "var") scanCalls(expr, except)
      return
    }
    if (expr.k === "field") {
      scanExpr(expr.obj, except)
      return
    }
    if (expr.k === "index") {
      scanExpr(expr.arr, except)
      scanCalls(expr.index, except)
      return
    }
    // Whether the translator models the call (`libCall`) or not (`extCall`) does not change what the member does: both are
    // read through the same catalogue row (T-P2-138). A library model that is no ES built-in (`pkg:`) is scanned below.
    if (expr.k === "extCall" || (expr.k === "libCall" && builtinCallOf(expr) !== undefined)) {
      // A receiver rooted at a local is read, not stored: its own storage is
      // not aliased (exactly like `out.length`). A kept non-primitive result
      // may still hold what the receiver holds (`xs.find(p)`, `m.get(k)`,
      // `xs.slice()`, `m.values()`): the receiver's interior escapes when the
      // call returns (T-P0-44). Any other receiver expression (a call result, a
      // lambda-bearing chain) is scanned like an argument.
      const call = writeCallOf(expr)
      if (expr.receiver !== undefined && expr.receiver !== null) {
        const receiverRoot = exprRoot(expr.receiver)
        if (receiverRoot === undefined) scanExpr(expr.receiver, except)
        else {
          // The calls in the receiver's index keys still run and may keep their arguments (`ts[f(y)]?.slice(0)`).
          scanCalls(expr.receiver, except)
          // A kept live view (`xs.values()`) or `xs.valueOf()` sees the receiver's own slots; a primitive receiver
          // (`s.split(".")`) holds no storage a result could keep.
          if (!resultDiscarded && !isPrimitiveExpr(expr.receiver) && receiverRoot !== except && call?.returnsOperand !== true) escape(receiverRoot, expr, !sharesReceiverSlots(expr))
        }
      }
      // A writer that returns its operand (`arr.sort()`, `m.set(k, v)`,
      // the catalogue's `returnsOperand`) hands the operand ITSELF to
      // whoever holds the result: `const y = arr.sort()` aliases `arr` (T-P0-49),
      // from the moment the call returns (after its own write).
      // Only a result the statement discards creates no alias.
      if (!resultDiscarded && call?.returnsOperand === true && call.operand !== null) scanExpr(call.operand, except, false, expr)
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
    // A value built of other values: the operands its `valueShape` says the value IS (a conditional's arms, a
    // logical expression's operands, a cast's argument) or HOLDS (an item, a field, a spread source) escape
    // with it; a closure's captures escape at its creation. An operand that is only READ (a `cond` or `when`
    // test, an index key) is a source of nothing: the calls in it run, nothing in it is kept.
    if (isValueBuilder(expr)) {
      const sourced = new Set<TsirExpr>()
      for (const source of valueShape(expr).sources) {
        if (source.k === "captured") {
          if (source.local !== except) escape(source.local, expr)
        } else if (source.k === "is" || source.k === "held") {
          sourced.add(source.of)
          scanExpr(source.of, except)
        }
      }
      for (const part of exprParts(expr)) {
        if (Array.isArray(part)) walk(part as readonly TsirStmt[])
        else if (!sourced.has(part as TsirExpr)) {
          // A function value's expression body is its result, kept like any value.
          if (expr.k === "lambda") scanExpr(part as TsirExpr, except)
          else scanCalls(part as TsirExpr, except)
        }
      }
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
      keepsArgs = callRetainsArgs(expr)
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
        if (allocatesStorage(statement.init, fresh)) {
          allocated.add(statement.id)
          allocatedInit.add(statement.id)
          storeAllocation(statement.id, statement.init, statement)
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
          const step = placeStep(statement.target)
          deepMutations.push({ root, via: "assign", depth, step, anchor: statement })
          store(root, contentsOf(statement.value), statement, step)
        } else {
          reassigned.add(root)
          if (allocatesStorage(statement.value, fresh)) {
            storeAllocation(root, statement.value, statement)
            // A parameter reassigned to a fresh value is rebound all the same: a
            // later write reaches that value, not the caller's argument (T-P3-16).
            if (params.includes(root)) rebinds.push({ root, anchor: statement })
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
        const viewed = liveViewedLocal(statement.iterable)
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
        // non-primitive local returned, frozen as it leaves or not, is no escape.
        if (returnedLocal(statement.value) === undefined) scanExpr(statement.value, undefined)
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
      const call = writeCallOf(expr)
      if (call === undefined) return
      const root = mutatedLocalOf(call)
      if (root === undefined) {
        // An operand with no local root (`pick(item).push(1)`): the written value
        // may be, or be part of, any local that flows into the operand. Each is
        // written below its own slots (the indirect invocation is R-External).
        // A fresh temporary (`[...new Set([...a, ...b])].sort()`) is written, not
        // what it was built from.
        if (call.indirect === true || call.operand === null || isFreshStorage(call.operand)) return
        for (const reached of contentsOf(call.operand).locals) {
          deepMutations.push({ root: reached, via: "call", depth: 2, step: null, anchor: expr })
        }
        return
      }
      // Writing the operand's own storage is one step below its value: `xs.push(x)`
      // is like `xs[i] = x`, `w.inner.push(x)` like `w.inner[i] = x`.
      const operand = call.operand as TsirExpr
      const step = operandDepth(operand) > 0 ? exprStep(operand) : null
      deepMutations.push({ root, via: "call", depth: operandDepth(operand) + 1, step, anchor: expr })
      // The call may store any other operand into the operand's storage; a
      // writer that puts one value in several slots (`fill`) or copies slots
      // onto slots (`copyWithin`) makes the operand hold one value twice.
      const stored = joinContents(exprParts(expr).filter((p) => !Array.isArray(p) && p !== call.operand).map((p) => contentsOf(p as TsirExpr)))
      if (call.duplicatesSlots === true) selfStored.add(root)
      store(root, call.duplicatesSlots ? { locals: stored.locals, unknown: true } : stored, expr, step)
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
    selfStored,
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
  // Exclusive arms of one branch never both run in one pass of it (T-P0-63): only
  // a repeated region or a function value around the branch runs it again.
  if (since < until && !exclusiveArms(before.arms, write.arms)) return true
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
 * (the receiver, or a static's first argument, per the catalogue's `writes` fact), or
 * `undefined` when the write cannot be attributed to a local: no operand (a
 * receiver the lowering did not keep), an operand with no local root (a call
 * result), or an indirect invocation (`f.call(xs, …)`: the invoked function
 * is not in the IR, so what it writes is unknown). */
function mutatedLocalOf(call: WriteCall): LocalId | undefined {
  if (call.indirect === true || call.operand === null) return undefined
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
      const call = writeCallOf(expr)
      if (call === undefined) return
      // A fresh temporary (`[...xs].sort()`) is a copy nothing else holds: it
      // is not the iterated array (T-P3-08: this refused `sortedCopyInLoop`
      // once the pass ran in extraction). An indirect invocation stays refused.
      if (call.indirect !== true && call.operand !== null && isFreshStorage(call.operand)) return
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
 * adds parameters, so it terminates, and a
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
  const facts = new Map<DeclId, Facts>()
  settle(byId.keys(), (id, reads) => {
    const own = collect(byId.get(id)!, (callee, index) => {
      reads(callee)
      return oracle(callee, index)
    })
    facts.set(id, own)
    const set = retained.get(id) ?? new Set<number>()
    const before = set.size
    byId.get(id)!.params.forEach((param, index) => { if (own.escaped.has(param.id)) set.add(index) })
    retained.set(id, set)
    return set.size > before
  })
  return { facts, oracle }
}

/** The `return` statements of a function's own body: every nested block of a statement, never a function value's
 * body (its `return` leaves the lambda). */
function ownReturns(body: readonly TsirStmt[]): Extract<TsirStmt, { readonly k: "return" }>[] {
  const out: Extract<TsirStmt, { readonly k: "return" }>[] = []
  const visit = (statements: readonly TsirStmt[]): void => {
    for (const statement of statements) {
      if (statement.k === "return") out.push(statement)
      for (const part of stmtParts(statement)) if (Array.isArray(part)) visit(part as readonly TsirStmt[])
    }
  }
  visit(body)
  return out
}

/** The user functions whose every call result is fresh storage the caller alone holds (T-P6-75, spec 007 §1 *Fresh
 * result*): every `return` of the function's own body hands back
 *
 * - a uniquely owned value (`isUniquelyOwned`: `new Date(t)`, `new Date(d)`, `{ n: 1 }`, `[]`), where a call of a
 *   function of the set counts as one (`return fromISO(s)`), or `undefined` (`return;`); or
 * - a local the function owns and only returns, frozen or sealed as it leaves or not (`returnedLocal`): locally allocated (every definition fresh storage), with no escape
 *   anywhere in the body (no store into another value, module state or a parameter, no capture, no binding to another
 *   name, no `throw`, no retaining call) and holding nothing another name reaches (no local, parameter or value of
 *   unknown origin stored into it), so the callee keeps no reference to what it returns, on any path.
 *
 * The greatest fixpoint: start from every candidate and drop a function while one of its returns fails under the current
 * set. A recursive function is kept only when every return is fresh assuming its recursive calls are: an induction on
 * the depth of the calls that return, so a function that never returns (`f() { return f() }`) is vacuously in the set.
 * A function outside the program (an external, a function refused at extraction), a function value (`l:` callee) and a
 * module constant holding one are never in it: their bodies are not here to judge. `retains` is the program's
 * retention summary (`retentionFixpoint`). */
export function freshResults(functions: readonly TsirFunction[], retains: RetentionOracle): ReadonlySet<string> {
  // An async function's result is a promise, not the value it returns. (A generator block, `Effect.gen`, is a lambda's
  // body: `ownReturns` never reads its `return`, and the function's own `return` hands out the library call's result.)
  const candidates = new Map(functions.filter((fn) => !fn.effects.async).map((fn) => [String(fn.id), fn] as const))
  const fresh = new Set(candidates.keys())
  // Monotone in the set (a larger set only makes more values fresh, more locals allocated and fewer escapes): what leaves it, in
  // whatever order, does not come back.
  settle(candidates.keys(), (id, reads) => {
    if (!fresh.has(id)) return false
    const fn = candidates.get(id)!
    const known: FreshResults = { has: (callee) => { reads(callee); return fresh.has(callee) } }
    let facts: Facts | undefined
    const ownedOnlyReturned = (value: TsirExpr): boolean => {
      const local = returnedLocal(value)?.local
      if (local === undefined) return false
      facts ??= collect(fn, retains, undefined, known)
      const held = facts.contents.get(local)
      // A parameter is never locally allocated; a local holding one value twice holds a value of unknown origin.
      return facts.allocated.has(local) && !facts.escaped.has(local) && (held === undefined || (held.locals.size === 0 && !held.unknown))
    }
    if (ownReturns(fn.body).every((r) => r.value === null || isUniquelyOwned(r.value, known) || ownedOnlyReturned(r.value))) return false
    return fresh.delete(id)
  })
  return fresh
}

/** {@link freshResults} of a whole program, over its own retention summary: what the parameter-mutation refinement reads
 * (`refineMutationEffects`, `effects.ts`). */
export function programFreshResults(program: TsirProgram): ReadonlySet<string> {
  const functions = program.modules.flatMap((m) => m.functions)
  return freshResults(functions, retentionFixpoint(functions).oracle)
}

/** The functions of `fresh` ({@link freshResults}) whose every result the caller can still extend and write (T-P6-294):
 * every value a `return` hands back is `isWritableStorage`, where a returned local is every value the body gives it
 * (`const o = Object.seal([1]); return o` is not in the set, `mk()` of a callee that seals is not either), and what restricts
 * it as it leaves must leave it writable (`return Object.freeze(out)` of an array does not, T-P6-299). A local the body
 * restricts in place anywhere else (`Object.seal(o)`) needs no test: that call writes a local, which the lowering refuses.
 * The greatest fixpoint, as in {@link freshResults}: a smaller set makes fewer values writable. */
export function writableResults(functions: readonly TsirFunction[], fresh: ReadonlySet<string>): ReadonlySet<string> {
  const returned = new Map(functions
    .filter((fn) => fresh.has(String(fn.id)))
    .map((fn) => [String(fn.id), ownReturns(fn.body).flatMap((r) => (r.value === null ? [] : valuesOf(fn.body, r.value)))] as const))
  const writable = new Set(returned.keys())
  settle(returned.keys(), (id, reads) => {
    const known: FreshResults = { has: (callee) => { reads(callee); return writable.has(callee) } }
    return writable.has(id) && !returned.get(id)!.every((value) => isWritableStorage(value, known)) && writable.delete(id)
  })
  return writable
}

/** The values `expr` can be, `expr` being what a `return` hands out: every initialiser and whole assignment of a local that is
 * returned as writable as it was, else `expr` itself. */
function valuesOf(body: readonly TsirStmt[], expr: TsirExpr): readonly TsirExpr[] {
  const returned = returnedLocal(expr)
  if (returned === undefined || !leavesWritable(returned.restricting)) return [expr]
  const local = String(returned.local)
  const values: TsirExpr[] = []
  walkStmts(body, {
    stmt: (s) => {
      if (s.k === "let" && String(s.id) === local && s.init !== null) values.push(s.init)
      if (s.k === "assign" && s.target.k === "local" && String(s.target.local) === local) values.push(s.value)
    },
  })
  return values
}

/** {@link writableResults} of a whole program: the fact the lowering's builder rule is re-judged by
 * (`provisionalBuilderRefusals`, `lower/receiver-mutation.ts`, from `extract.ts`). */
export function programWritableResults(program: TsirProgram): ReadonlySet<string> {
  return writableResults(program.modules.flatMap((m) => m.functions), programFreshResults(program))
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
  const writes = occurrences.get(mutation.anchor) ?? [{ at: Number.POSITIVE_INFINITY, frames: [], arms: [] }]
  const precedes = (local: LocalId, anchors: readonly object[]): boolean => {
    const home = declared.get(local) ?? []
    return anchors.some((anchor) =>
      (occurrences.get(anchor) ?? [{ at: -1, frames: [], arms: [] }]).some((before) => writes.some((write) => canPrecede(before, write, home))),
    )
  }
  /** Whether the slots of `local` hold distinct values (T-P0-63): it is allocated
   * here by every definition and nothing stored one value in two of its slots
   * or the local in itself. A parameter's, a binding's or a catch binding's
   * slots may be one value (`f({ a: s, b: s })`): a part of it may be any part. */
  const distinctSlots = (local: LocalId): boolean => facts.allocated.has(local) && !facts.selfStored.has(local)
  /** The escapes of `local` a write `depth` steps below it, under slot `step`, can reach. */
  const escapesOf = (local: LocalId, below: number, step: Slot = null): object[] =>
    facts.escapes
      .filter((e) => {
        if (e.local !== local) return false
        if (e.part === undefined || !distinctSlots(local)) return !e.interior || below >= 2
        // A part read reaches what is below its slot: not the root's own slots, nor another field.
        return below >= 2 && (e.part === null || step === null || e.part === step)
      })
      .map((e) => e.anchor)

  // Resolve element bindings to the local whose storage they name.
  const chain: LocalId[] = []
  const chainDepth: number[] = []
  let root = mutation.root
  let depth = mutation.depth
  let step = mutation.step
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
    // An element of the iterated value: which slot of the root is not named.
    step = null
  }

  // A parameter's interior is written: pending for T-P3-05 whatever the verdict,
  // unless a rebinding of the parameter can precede the write, which then does
  // not write the caller's argument (T-P3-16).
  const isParam = attributed && facts.params.includes(root)
  const rebound = facts.rebinds.filter((r) => r.root === root).map((r) => r.anchor)
  const paramRebound = isParam && precedes(root, rebound)
  if (isParam && !paramRebound) pending.add(root)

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

  if (isParam) {
    // A parameter rebound to another value before the write (`o = p; o.n = 1`)
    // writes THAT value, which its own holder observes, not the caller's
    // argument the backward function would update (reviewer of T-P0-44). A
    // reassignment to an allocation (`p = { n: 0 }`, `p = { ...p }`) too: the
    // write reaches the fresh value, or only the part of the argument it kept,
    // while the backward function would hand back the whole new value (T-P3-16).
    if (paramRebound) return `mutation of parameter ${root} after it was rebound to another value (an allocation, or a value allocated elsewhere): the write does not reach the caller's argument (spec 007 R-Escape)`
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
  if (!facts.locals.has(root)) {
    return chain.length > 0 ? `mutation of ${mutation.root} through a name bound to a value allocated elsewhere (spec 007 R-Escape)` : undefined // captures: T-P3-06
  }
  // An element of a local array (T-P0-63) is written below the array's slots: the
  // array's own checks follow. It is accepted when the array was allocated here,
  // no escape of the array or of an element can precede the write, and nothing
  // stored one value twice or a shared value into it (the held-contents rule below).
  if (!facts.allocatedInit.has(root) || precedes(root, rebound)) {
    return `mutation of ${chain.length > 0 ? mutation.root : root} through a name bound to a value allocated elsewhere (spec 007 R-Escape)`
  }
  if (precedes(root, escapesOf(root, depth, step))) return `mutation of ${root} after the value escaped (spec 007 R-Escape)`
  // A write BELOW the root's own slots (`w.inner.n = 5`, `arr[0].n = 5`,
  // `w.inner.push(x)`) reaches a value the root holds by reference; when
  // that value came from another name or from outside the function before the
  // write, the other holder observes it (spec 007 §2: no escape of the rooted
  // value, "including the values it contains by reference", T-P0-42).
  if (depth < 2) return undefined
  // A store under another field of the root is not below this write (T-P0-63).
  const below = (path: Slot): boolean => path === null || step === null || path === step
  const held = joinContents(facts.stores.filter((st) => st.root === root && below(st.path) && precedes(root, [st.anchor])).map((st) => st.value))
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
  const retention = retentionFixpoint(functions)
  // A local initialised by a call of a function with a fresh result is locally allocated (T-P6-75): the facts are
  // collected again under that set when it is not empty. The retention summary stays the one computed without it, a
  // superset (a fresh result only removes what a value is known to hold, never adds an escape).
  const fresh = freshResults(functions, retention.oracle)
  const factsByFn = fresh.size === 0 ? retention.facts : new Map(functions.map((fn) => [fn.id, collect(fn, retention.oracle, undefined, fresh)] as const))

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
        const call = writeCallOf(expr)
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
