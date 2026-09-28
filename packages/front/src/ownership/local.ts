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
 * snapshot). Parameter and loop-binding field mutation is out of scope
 * here: it is *marked* in `pendingParams` for T-P3-05's backward functions.
 *
 * Escape is flow-insensitive in v0 (task instruction): a local that is
 * referenced in any non-move escape position — returned NOT as the root of
 * the return expression, stored into another value (an assignment into a
 * different root, or a `let` binding of another name), captured by an
 * escaping lambda, or passed to an external / unknown callee — loses local
 * mutability everywhere in the function. The one flow-shape the analysis
 * keeps is the root move: `return out` transfers ownership at the return
 * (nothing executes after it), so a builder may be filled right up to the
 * move — the accumulate-then-return shape the qadi local builders use
 * (see the test fixture's doc comment for the corpus provenance). Reads that
 * produce primitives (`out.length`, `role.length`) do not make a local
 * escape: a primitive cannot alias the storage.
 *
 * Receiver-mutating method calls (`arr.push(x)`, `map.set(k, v)`) are
 * `extCall`s that carry their receiver (T-P0-23). Inside an array `for…of`
 * body the receiver's root local decides: the iterated array's own root is a
 * live-iteration mutation (TSL-E306), another tracked local is not, and a
 * receiver with no local root cannot be attributed and is refused — the
 * conservative posture of spec 007 §12. Outside loops such a call is
 * accepted (it is the builder pattern this task exists to accept). A
 * receiver-mutating call is not yet a deep mutation of the receiver's root
 * (pending parameters, escape checks): that is T-P3 work. */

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
  /** Parameters (and loop bindings) whose fields are mutated — marked for
   * T-P3-05's backward-function translation, not refused here. */
  readonly pendingParams: ReadonlyMap<DeclId, readonly LocalId[]>
  /** The TSL-E300 / TSL-E306 refusals. */
  readonly violations: readonly LocalMutationViolation[]
}

/** Receiver-mutating built-in method names, matched against the last
 * segment of an ext id (`x:es/Array#prototype.push` → `push`). The
 * registry currently models none of these; the names fix the mutation
 * capability when the ext id is all the analysis can see. */
const MUTATING_METHODS: ReadonlySet<string> = new Set([
  "push",
  "pop",
  "shift",
  "unshift",
  "splice",
  "sort",
  "reverse",
  "fill",
  "copyWithin",
  "set",
  "add",
  "delete",
  "clear",
])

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

interface Facts {
  /** Every local bound in the function: `let`s and `for…of` bindings. */
  readonly locals: Set<LocalId>
  /** Locals whose binding is an allocation in this function. */
  readonly allocated: Set<LocalId>
  /** Parameters, for the pending classification. */
  readonly params: ReadonlyArray<LocalId>
  /** Locals with at least one non-move escape. */
  readonly escaped: Set<LocalId>
  /** Deep mutation sites: assign targets rooted at a local with a
   * field/index step. */
  readonly deepMutations: ReadonlyArray<{ readonly root: LocalId; readonly statement: TsirStmt }>
  /** Every for-of whose iterable is rooted at a local. */
  readonly forOfs: ReadonlyArray<{ readonly root: LocalId; readonly body: readonly TsirStmt[] }>
  /** Field/index mutations rooted at a parameter or loop binding. */
  readonly pendingRoots: Set<LocalId>
}

function collect(fn: TsirFunction): Facts {
  const locals = new Set<LocalId>()
  const allocated = new Set<LocalId>()
  const escaped = new Set<LocalId>()
  const deepMutations: { root: LocalId; statement: TsirStmt }[] = []
  const forOfs: { root: LocalId; body: readonly TsirStmt[] }[] = []
  const pendingRoots = new Set<LocalId>()
  const params = fn.params.map((p) => p.id)
  const paramSet = new Set(params)
  const loopBindings = new Set<LocalId>()

  /** One expression scan: records every local that flows by reference out
   * of `expr` into `escaped` (skipping `except` — a store into a place's
   * own root reads itself), and notes receiver-mutating method calls.
   * Primitive-typed sub-expressions cannot alias storage and are skipped,
   * so reads like `out.length` or `role.length` never escape their
   * roots. */
  const scanExpr = (expr: TsirExpr, except: LocalId | undefined): void => {
    if (isPrimitiveExpr(expr)) return
    if (expr.k === "var") {
      const ref = String(expr.ref)
      if (ref.startsWith("l:") && ref !== except) escaped.add(ref as LocalId)
      return
    }
    if (expr.k === "field" || expr.k === "index") {
      // A read position cannot create a new alias: whatever the chain
      // reads was stored into its owner at an earlier store, where it
      // already escaped.
      return
    }
    if (expr.k === "extCall") {
      // A receiver rooted at a local is a read of that local (no alias is
      // created, exactly like `out.length`); any other receiver expression
      // (a call result, a lambda-bearing chain) is scanned like an argument.
      if (expr.receiver !== undefined && exprRoot(expr.receiver) === undefined) scanExpr(expr.receiver, except)
      for (const arg of expr.args) scanExpr(arg, except)
      return
    }
    if (expr.k === "call") {
      // A local function value is an unknown callee (T-P3-06 refines);
      // its arguments may be captured or mutated in any way.
      const unknownCallee = String(expr.callee).startsWith("l:")
      for (const arg of expr.args) scanExpr(arg, unknownCallee ? undefined : except)
      if (!unknownCallee) return
    }
    if (expr.k === "lambda") {
      for (const captured of expr.captures) {
        if (captured !== except) escaped.add(captured)
      }
      if (Array.isArray(expr.body)) walk(expr.body as readonly TsirStmt[])
      else scanExpr(expr.body as TsirExpr, except)
      return
    }
    scanChildren(expr, except)
  }

  /** Descend into every expression-shaped child, including children held
   * in wrapper objects without a `k` (TSIR `ExprField` is `{name, value}`). */
  function scanChildren(node: object, except: LocalId | undefined): void {
    for (const value of Object.values(node)) {
      if (value === null || typeof value !== "object") continue
      if (Array.isArray(value)) {
        for (const item of value) {
          if (item === null || typeof item !== "object") continue
          if ("k" in item) scanExpr(item as TsirExpr, except)
          else scanChildren(item, except)
        }
      } else if ("k" in value) {
        scanExpr(value as TsirExpr, except)
      } else {
        scanChildren(value, except)
      }
    }
  }

  const walk = (statements: readonly TsirStmt[]): void => {
    for (const statement of statements) {
      if (statement.k === "let") {
        locals.add(statement.id)
        if (statement.init !== null) {
          if (isAllocation(statement.init)) allocated.add(statement.id)
          // A binding of another name aliases its initializer: whatever
          // flows by reference into the init is now stored in this
          // binding.
          scanExpr(statement.init, undefined)
        }
        continue
      }
      if (statement.k === "assign") {
        const root = placeRoot(statement.target)
        if (root !== undefined) {
          const depth = placeDepth(statement.target)
          if (depth > 0) {
            deepMutations.push({ root, statement })
            if (paramSet.has(root) || loopBindings.has(root)) pendingRoots.add(root)
          }
          // Storage into the local's OWN place reads itself (the except);
          // a store into another root makes the value's locals escape.
          scanExpr(statement.value, root)
        }
        continue
      }
      if (statement.k === "forOf") {
        locals.add(statement.binding)
        loopBindings.add(statement.binding)
        const root = exprRoot(statement.iterable)
        if (root !== undefined) forOfs.push({ root, body: statement.body })
        walk(statement.body)
        continue
      }
      if (statement.k === "return") {
        if (statement.value !== null) {
          // The root move: `return out` transfers ownership (nothing
          // executes after the return), so a bare non-primitive local
          // return is not an escape.
          const bare = statement.value.k === "var" ? exprRoot(statement.value) : undefined
          if (bare === undefined) scanExpr(statement.value, undefined)
        }
        continue
      }
      if (statement.k === "expr") {
        scanExpr(statement.expr, undefined)
        continue
      }
      if (statement.k === "throw") {
        scanExpr(statement.value, undefined)
        continue
      }
      for (const nested of nestedBlocks(statement)) walk(nested)
    }
  }

  walk(fn.body)
  return {
    locals,
    allocated,
    params,
    escaped,
    deepMutations,
    forOfs,
    pendingRoots,
  }
}

function nestedBlocks(statement: TsirStmt): readonly (readonly TsirStmt[])[] {
  if (statement.k === "if") return [statement.then, statement.else]
  if (statement.k === "loop" || statement.k === "forOf") return [statement.body]
  if (statement.k === "try") {
    return [statement.body, statement.handler ?? [], statement.finalizer ?? []]
  }
  if (statement.k === "switch") {
    return [...statement.cases.map((c) => c.body), statement.default ?? []]
  }
  if (statement.k === "genBlock") return [statement.body]
  return []
}

/** Whether the statement list contains a receiver-mutating ext-call that can
 * hit the array iterated by the loop rooted at `loopRoot`. The receiver is
 * attributed to its root local (spec 007 §12): another tracked local cannot
 * be the iterated array (the same name-based aliasing rule the index-write
 * check uses); the iterated array's own root is a live-iteration mutation; a
 * receiver with no local root (a call result), or a receiver-less call from a
 * document that predates `extCall.receiver`, cannot be attributed and stays
 * refused. */
function hasMutatingExtCall(body: readonly TsirStmt[], loopRoot: LocalId): boolean {
  let found = false
  const scan = (expr: TsirExpr): void => {
    if (found) return
    if (expr.k === "extCall") {
      const last = expr.ext.slice(expr.ext.lastIndexOf(".") + 1)
      if (MUTATING_METHODS.has(last)) {
        const root = expr.receiver === undefined ? undefined : exprRoot(expr.receiver)
        if (root === undefined || root === loopRoot) {
          found = true
          return
        }
      }
    }
    for (const value of Object.values(expr)) {
      if (found) return
      if (Array.isArray(value)) {
        for (const item of value) {
          if (found) return
          if (item !== null && typeof item === "object" && "k" in item) scan(item as TsirExpr)
        }
      } else if (value !== null && typeof value === "object" && "k" in value) {
        scan(value as TsirExpr)
      }
    }
  }
  const walk = (statements: readonly TsirStmt[]): void => {
    for (const statement of statements) {
      if (statement.k === "assign") scan(statement.value)
      if (statement.k === "let" && statement.init !== null) scan(statement.init)
      if (statement.k === "expr") scan(statement.expr)
      if (statement.k === "return" && statement.value !== null) scan(statement.value)
      if (statement.k === "throw") scan(statement.value)
      for (const nested of nestedBlocks(statement)) walk(nested)
    }
  }
  walk(body)
  return found
}

function mutatesRootIn(root: LocalId, body: readonly TsirStmt[]): boolean {
  let found = false
  const walk = (statements: readonly TsirStmt[]): void => {
    for (const statement of statements) {
      if (statement.k === "assign" && placeDepth(statement.target) > 0) {
        if (placeRoot(statement.target) === root) found = true
      }
      for (const nested of nestedBlocks(statement)) walk(nested)
    }
  }
  walk(body)
  return found
}

/** Analyze every function of the program. Pure and order-stable. */
export function analyzeLocalMutation(program: TsirProgram): LocalMutationAnalysis {
  const ownershipByFn = new Map<DeclId, OwnershipFacts>()
  const pendingParams = new Map<DeclId, LocalId[]>()
  const violations: LocalMutationViolation[] = []

  for (const module of program.modules) {
    for (const fn of module.functions) {
      const facts = collect(fn)

      // Live iteration (spec 007 §7): the iterated array must not be
      // structurally mutated by its own loop body, and a receiver-
      // mutating method call in the body cannot be attributed (and so
      // cannot be excluded) — refused.
      for (const loop of facts.forOfs) {
        const structural = mutatesRootIn(loop.root, loop.body)
        const unattributable = hasMutatingExtCall(loop.body, loop.root)
        if (structural || unattributable) {
          violations.push({
            decl: fn.id,
            code: "TSL-E306",
            message: `live iteration: the for-of over ${loop.root} can be mutated by its own body — JS iteration is live, the model iterates a snapshot`,
          })
        }
      }

      // Escape rule (spec 007 §3): a deep mutation whose root escaped is
      // refused; a mutation through a name bound to another value is
      // refused (the storage belongs to that value's owner).
      for (const mutation of facts.deepMutations) {
        const root = mutation.root
        if (facts.params.includes(root)) continue // pending, T-P3-05
        if (!facts.locals.has(root)) continue // captures: T-P3-06
        if (!facts.allocated.has(root)) {
          violations.push({
            decl: fn.id,
            code: "TSL-E300",
            message: `mutation of ${root} through a name bound to a value allocated elsewhere (spec 007 R-Escape)`,
          })
          continue
        }
        if (facts.escaped.has(root)) {
          violations.push({
            decl: fn.id,
            code: "TSL-E300",
            message: `mutation of ${root} after the value escaped (spec 007 R-Escape)`,
          })
        }
      }

      const owned: LocalId[] = []
      for (const local of facts.locals) {
        if (facts.allocated.has(local) && !facts.escaped.has(local) && !facts.pendingRoots.has(local)) {
          owned.push(local)
        }
      }
      const borrowed: LocalId[] = facts.params.filter((p) => !facts.pendingRoots.has(p))
      ownershipByFn.set(fn.id, {
        ownedLocals: owned,
        borrowedLocals: borrowed,
        escapingLocals: [...facts.escaped],
      })
      const pending = [...facts.pendingRoots]
      if (pending.length > 0) pendingParams.set(fn.id, pending)
    }
  }

  return { ownershipByFn, pendingParams, violations }
}
