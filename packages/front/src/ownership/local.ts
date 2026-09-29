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
import { mutatingCallOf, mutatingMemberOf, returnsFreshContainer, type MutatingCall } from "../mutating-members.ts"
import { isFreshTemporary } from "../lower/receiver-mutation.ts"
import { exprParts, placeExprs, stmtParts, walkExpr, walkStmts, type TsirVisitor } from "../tsir-walk.ts"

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
  /** Parameters (and loop bindings) whose fields are mutated — marked for
   * T-P3-05's backward-function translation, not refused here. */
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

/** Field / index steps from an operand expression to its root local. */
function operandDepth(expr: TsirExpr): number {
  if (expr.k === "field") return 1 + operandDepth(expr.obj)
  if (expr.k === "index") return 1 + operandDepth(expr.arr)
  return 0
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
   * field/index step, and calls of the mutating-member table whose operand is
   * rooted at a local (T-P0-49). */
  readonly deepMutations: ReadonlyArray<{ readonly root: LocalId; readonly via: "assign" | "call"; readonly depth: number }>
  /** What each local's storage can hold by reference (T-P0-42): the values
   * stored into it by its initializer, by stores into its places, by
   * reassignments and by mutating calls. */
  readonly contents: ReadonlyMap<LocalId, Contents>
  /** Every for-of whose iterable is rooted at a local. */
  readonly forOfs: ReadonlyArray<{ readonly root: LocalId; readonly body: readonly TsirStmt[] }>
  /** Field/index mutations rooted at a parameter or loop binding. */
  readonly pendingRoots: Set<LocalId>
  /** The parameters of every function value (lambda) in the body (reviewer
   * amendment to T-P0-43): a write rooted at one writes the storage of whatever
   * the function value is called with. */
  readonly lambdaParams: ReadonlySet<LocalId>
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
  const deepMutations: { root: LocalId; via: "assign" | "call"; depth: number }[] = []
  const contents = new Map<LocalId, Contents>()
  const store = (root: LocalId, value: Contents): void => {
    const own = new Set([...value.locals].filter((l) => l !== root))
    if (own.size === 0 && !value.unknown) return
    contents.set(root, joinContents([contents.get(root) ?? NO_CONTENTS, { locals: own, unknown: value.unknown }]))
  }
  /** Locals reassigned (a whole-local assignment) to something that does not
   * allocate: not every reaching definition allocates (spec 007 §1). */
  const reboundElsewhere = new Set<LocalId>()
  const forOfs: { root: LocalId; body: readonly TsirStmt[] }[] = []
  const pendingRoots = new Set<LocalId>()
  const params = fn.params.map((p) => p.id)
  const paramSet = new Set(params)
  const loopBindings = new Set<LocalId>()

  const isCall = (expr: TsirExpr): expr is Extract<TsirExpr, { k: "call" | "extCall" | "libCall" }> =>
    expr.k === "call" || expr.k === "extCall" || expr.k === "libCall"

  /** One expression scan: records every local that flows by reference out
   * of `expr` into `escaped` (skipping `except` — a store into a place's
   * own root reads itself), and notes receiver-mutating method calls.
   * A primitive-typed READ (`out.length`, a `num`, an `eq`) cannot alias
   * storage, so it escapes nothing itself; the calls nested in it still run
   * and are examined by `scanCalls` / `scanCall` (T-P0-39: a call's result
   * type does not say what the call keeps). */
  const scanExpr = (expr: TsirExpr, except: LocalId | undefined, resultDiscarded = false): void => {
    if (isPrimitiveExpr(expr)) {
      if (isCall(expr)) scanCall(expr, except)
      else scanCalls(expr, except)
      return
    }
    if (expr.k === "var") {
      const ref = String(expr.ref)
      if (ref.startsWith("l:") && ref !== except) escaped.add(ref as LocalId)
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
      if (root !== undefined && root !== except) escaped.add(root)
      scanCalls(expr, except)
      return
    }
    if (expr.k === "extCall") {
      // A receiver rooted at a local is a read of that local (no alias is
      // created, exactly like `out.length`); any other receiver expression
      // (a call result, a lambda-bearing chain) is scanned like an argument.
      if (expr.receiver !== undefined && exprRoot(expr.receiver) === undefined) scanExpr(expr.receiver, except)
      // A writer that returns its operand (`arr.sort()`, `m.set(k, v)`,
      // `mutating-members.ts` `returnsOperand`) hands the operand ITSELF to
      // whoever holds the result: `const y = arr.sort()` aliases `arr` (T-P0-49).
      // Only a result the statement discards creates no alias.
      const call = mutatingCallOf(expr)
      if (!resultDiscarded && call?.member.returnsOperand === true && call.operand !== null) scanExpr(call.operand, except)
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
        if (captured !== except) escaped.add(captured)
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
   * spread sources and array items included; see `tsir-walk.ts`). */
  function scanChildren(node: TsirExpr, except: LocalId | undefined): void {
    for (const part of exprParts(node)) {
      if (Array.isArray(part)) walk(part as readonly TsirStmt[])
      else scanExpr(part as TsirExpr, except)
    }
  }

  const walk = (statements: readonly TsirStmt[]): void => {
    for (const statement of statements) visit(statement)
  }

  const visit = (statement: TsirStmt): void => {
    if (statement.k === "let") {
      locals.add(statement.id)
      if (statement.init !== null) {
        if (isAllocation(statement.init)) {
          allocated.add(statement.id)
          store(statement.id, contentsOf(statement.init))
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
          deepMutations.push({ root, via: "assign", depth })
          if (paramSet.has(root) || loopBindings.has(root)) pendingRoots.add(root)
          store(root, contentsOf(statement.value))
        } else if (isAllocation(statement.value)) {
          store(root, contentsOf(statement.value))
        } else {
          reboundElsewhere.add(root)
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
      if (root !== undefined) forOfs.push({ root, body: statement.body })
      // Iterating a local reads it (no alias is created); any other
      // iterable expression is scanned like an operand.
      if (statement.iterable.k !== "var") scanExpr(statement.iterable, undefined)
      walk(statement.body)
      return
    }
    if (statement.k === "return") {
      if (statement.value !== null) {
        // The root move: `return out` transfers ownership (nothing
        // executes after the return), so a bare non-primitive local
        // return is not an escape.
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
          deepMutations.push({ root: reached, via: "call", depth: 2 })
          if (paramSet.has(reached) || loopBindings.has(reached)) pendingRoots.add(reached)
        }
        return
      }
      // Writing the operand's own storage is one step below its value: `xs.push(x)`
      // is like `xs[i] = x`, `w.inner.push(x)` like `w.inner[i] = x`.
      deepMutations.push({ root, via: "call", depth: operandDepth(call.operand as TsirExpr) + 1 })
      if (paramSet.has(root) || loopBindings.has(root)) pendingRoots.add(root)
      // The call may store any other operand into the operand's storage.
      store(root, joinContents(exprParts(expr).filter((p) => !Array.isArray(p) && p !== call.operand).map((p) => contentsOf(p as TsirExpr))))
    },
  })
  for (const local of reboundElsewhere) allocated.delete(local)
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
    params,
    escaped,
    deepMutations,
    forOfs,
    pendingRoots,
    contents,
  }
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

      // Escape rule (spec 007 §3): a deep mutation whose root escaped is
      // refused; a mutation through a name bound to another value is
      // refused (the storage belongs to that value's owner).
      for (const mutation of facts.deepMutations) {
        const root = mutation.root
        if (facts.params.includes(root)) {
          // Uniqueness at the call sites is T-P3-05's; the escape rule is
          // not (spec 007 §3 counterexample: `result.push(o); o.timeout = 0`
          // with `o` a parameter). A parameter that is stored / captured /
          // handed to a retaining call anywhere in the body and is also
          // mutated there is refused, flow-insensitively like a local.
          if (facts.escaped.has(root)) {
            violations.push({
              decl: fn.id,
              code: "TSL-E300",
              message: `mutation of parameter ${root} in a function that also lets it escape (spec 007 R-Escape)`,
            })
          }
          continue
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
          violations.push({
            decl: fn.id,
            code: "TSL-E300",
            message: `mutation through ${root}, a parameter of a function value: it writes the value the function is called with, which the caller still holds (spec 007 R-Escape)`,
          })
          continue
        }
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
          continue
        }
        // A write BELOW the root's own slots (`w.inner.n = 5`, `arr[0].n = 5`,
        // `w.inner.push(x)`) reaches a value the root holds by reference; when
        // that value came from another name or from outside the function, the
        // other holder observes the write (spec 007 §2: no escape of the rooted
        // value, "including the values it contains by reference", T-P0-42).
        const held = facts.contents.get(root)
        if (mutation.depth >= 2 && held !== undefined && (held.locals.size > 0 || held.unknown)) {
          const from = held.locals.size > 0 ? [...held.locals].sort().join(", ") : "a value from outside the function"
          violations.push({
            decl: fn.id,
            code: "TSL-E300",
            message: `mutation through ${root} reaches a value it holds by reference (${from}): the other holder observes the write (spec 007 R-Escape)`,
          })
        }
      }

      const owned: LocalId[] = []
      for (const local of facts.locals) {
        if (facts.allocated.has(local) && !facts.escaped.has(local) && !facts.pendingRoots.has(local)) {
          owned.push(local)
        }
      }
      // Disjoint from `escapingLocals` (spec 007 §2): a parameter the body
      // stores or hands to a retaining call is escaping, not borrowed.
      const borrowed: LocalId[] = facts.params.filter((p) => !facts.pendingRoots.has(p) && !facts.escaped.has(p))
      ownershipByFn.set(fn.id, {
        ownedLocals: owned,
        borrowedLocals: borrowed,
        escapingLocals: [...facts.escaped],
      })
      const pending = [...facts.pendingRoots]
      if (pending.length > 0) pendingParams.set(fn.id, pending)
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
