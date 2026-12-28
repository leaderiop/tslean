import { addReaching, clockConstantProblem, clockReaders, clockUseProblem, clockUses, exprParts, initialisersIn, isPrimitiveType, programTypeTable, settle, settleFacts, unaliased, walkExpr, walkStmts, type DeclId, type LocalId, type Place, type SourceSpan, type TsirExpr, type TsirFunction, type TsirProgram, type TsirStmt, type TsirType, type TsirVisitor } from "@ts-lean/tsir"
import { builtinCallThrows, builtinRef, type ThrowContext, type TypeResolver } from "@ts-lean/tsir/builtins"
import { findReceiverMutations } from "./lower/receiver-mutation.ts"
import { programFreshResults } from "./ownership/local.ts"
import { isFreshStorage, NO_FRESH_RESULTS, valueRoots, writeCallOf, type FreshResults, type ValueRoots } from "./value-sources.ts"

/** Resolves the alias refs of the program's types, for the catalogue's call-form selection and its throw conditions. */
export function programTypeResolver(program: TsirProgram): TypeResolver {
  const decls = programTypeTable(program.modules)
  const table = { resolve: (id: string) => decls.decl(id) }
  return {
    resolve: (type) => unaliased(type, table),
    declares: (type: TsirType) => {
      const resolved = unaliased(type, table)
      return resolved.k === "ref" && (decls.decl(resolved.decl) ?? { k: "alias" }).k !== "alias"
    },
  }
}

/** What the program says of a library call for the catalogue's throw conditions (`builtinCallThrows`, T-P6-322).
 *
 * A write throws where the storage is frozen or sealed. The rule of `TSL-E313` already asks whether storage is fresh and
 * writable, so a write it admits cannot throw for that reason, and one it refuses can: the storage came from elsewhere. The
 * writes are looked up on the first question, since most programs have none in question, and so are the initialisers. */
export function programThrowContext(program: TsirProgram): ThrowContext {
  let unwritable: ReadonlySet<TsirExpr> | undefined
  let initialisers: ReadonlyMap<TsirExpr, TsirExpr> | undefined
  const roots = (): (readonly TsirStmt[] | TsirExpr)[] => program.modules.flatMap((m) => [...m.functions.map((fn) => fn.body), ...m.constants.map((constant) => constant.value)])
  const refusedWrites = (): ReadonlySet<TsirExpr> => new Set(roots().flatMap((root) => findReceiverMutations(root).map((found) => found.call)))
  return {
    types: programTypeResolver(program),
    writable: (call) => !(unwritable ??= refusedWrites()).has(call),
    initialiser: (use) => (initialisers ??= constInitialisers(program)).get(use),
  }
}

/** The initialiser behind each use of a `const`, of a declaration or of a module. */
function constInitialisers(program: TsirProgram): ReadonlyMap<TsirExpr, TsirExpr> {
  const constants = new Map(program.modules.flatMap((m) => m.constants).map((constant) => [String(constant.id), constant.value]))
  const found = new Map<TsirExpr, TsirExpr>()
  for (const owner of program.modules.flatMap((m) => [...m.functions, ...m.constants])) {
    const initialiser = initialisersIn(owner, (id) => constants.get(id))
    const visitor: TsirVisitor = {
      expr: (e) => {
        const init = e.k === "var" ? initialiser(e) : undefined
        if (init !== undefined) found.set(e, init)
      },
    }
    if ("body" in owner) walkStmts(owner.body, visitor)
    else walkExpr(owner.value, visitor)
  }
  return found
}

/** Refine every function's `EffectSummary.throws` to a fixpoint over the
 * module-local call graph (T-P0-10): a function throws if its body throws,
 * if it calls a function that (transitively) throws, or if it makes a library
 * call that can throw by itself, as the catalogue says of a built-in
 * (`builtinCallThrows`, T-P6-322); every other external can
 * (`TsirExternal.throws` records a thrown type, never "does not throw"). A function VALUE throws
 * where it is named (T-P0-50, {@link functionValueThrows}): a function that
 * names a throwing function as a value, or reads a constant that holds one,
 * throws; a call through a function-typed local is parametric. Constants are
 * nodes of the fixpoint for that (their initialiser's facts), never written.
 * Monotone booleans, so the iteration terminates. */
export function refineThrowEffects(program: TsirProgram): TsirProgram {
  const functions = program.modules.flatMap((m) => m.functions)
  const constants = program.modules.flatMap((m) => m.constants)
  const decls = valueDecls(program)
  const directly = new Set<DeclId>()
  const calleesOf = new Map<DeclId, DeclId[]>()
  const context = programThrowContext(program)

  const nodes: ReadonlyArray<readonly [DeclId, (visitor: TsirVisitor) => void]> = [
    ...functions.map((fn) => [fn.id, (visitor: TsirVisitor) => walkStmts(fn.body, visitor)] as const),
    ...constants.map((constant) => [constant.id, (visitor: TsirVisitor) => walkExpr(constant.value, visitor)] as const),
  ]
  for (const [id, walk] of nodes) {
    const direct = { hasThrow: false, callees: [] as DeclId[] }
    walk(directVisitor(direct, decls, context))
    if (direct.hasThrow) directly.add(id)
    calleesOf.set(id, direct.callees)
  }

  // A function throws when any transitive callee throws.
  const throwing = addReaching(new Set<string>(nodes.flatMap(([id]) => (directly.has(id) ? [id] : []))), nodes.map(([id]) => id), (id) => calleesOf.get(id as DeclId)!)

  // Mutate in place: the annotate hook is void-typed, and the function
  // objects are owned by this program at this point (pre-hash).
  for (const fn of functions) {
    ;(fn.effects as unknown as { throws: boolean }).throws = throwing.has(fn.id)
  }
  return program
}

/** A declaration whose use of the host clock has no position of its own, with where and why. */
export interface ClockRefusal {
  readonly decl: DeclId
  readonly message: string
  readonly span: SourceSpan
}

/** The declarations that read the clock where a read cannot be one fresh value of the model (H-18 option (a), T-P6-60; the
 * rule is `@ts-lean/tsir` (`clock.ts`)): in a loop, in a function value or an Effect computation, through a function
 * value, and in a module constant. Each names its first such use. A constant is judged before a function that reads it,
 * whose own refusal is then the use of a refused declaration (`TSL-E217`). */
export function clockRefusals(program: TsirProgram): readonly ClockRefusal[] {
  const readers = clockReaders(program.modules)
  const out: ClockRefusal[] = []
  for (const module of program.modules) {
    for (const constant of module.constants) {
      const use = clockUses(constant.value, readers)[0]
      if (use !== undefined) out.push({ decl: constant.id, message: clockConstantProblem(use), span: use.span })
    }
    for (const fn of module.functions) {
      for (const use of clockUses(fn.body, readers)) {
        const problem = clockUseProblem(use)
        if (problem === null) continue
        out.push({ decl: fn.id, message: problem, span: use.span })
        break
      }
    }
  }
  return out
}

/** One total walk (`@ts-lean/tsir` (`walk.ts`), T-P0-33): object/spread fields, spread
 * sources, conditions, iterables and discriminants are all visited, so this
 * summary agrees with the typed `TsirFunction.throws` of `throws.ts`. (The
 * previous hand-rolled walk skipped every untagged `{ name, value }` field
 * record, so a call in an object literal was invisible here.) */
function directVisitor(state: { hasThrow: boolean; callees: DeclId[] }, decls: ValueDecls, context: ThrowContext): TsirVisitor {
  return {
    stmt: (statement) => {
      if (statement.k === "throw") state.hasThrow = true
    },
    expr: (expr) => {
      if (expr.k === "call" && decls.functions.has(String(expr.callee))) state.callees.push(expr.callee as DeclId)
      if ((expr.k === "extCall" || (expr.k === "libCall" && builtinRef(expr.model) !== undefined)) && builtinCallThrows(expr, context).length > 0) state.hasThrow = true
      for (const site of functionValueThrows(expr, decls)) {
        if (site.k === "unknown") state.hasThrow = true
        else state.callees.push(site.decl)
      }
    },
  }
}

// --- throws through function values (T-P0-50) ---------------------------------

/** The value declarations of a program, by id: its functions and its constants. */
export interface ValueDecls {
  readonly functions: ReadonlySet<string>
  readonly constants: ReadonlySet<string>
}

export function valueDecls(program: TsirProgram): ValueDecls {
  return {
    functions: new Set(program.modules.flatMap((m) => m.functions.map((fn) => fn.id))),
    constants: new Set(program.modules.flatMap((m) => m.constants.map((constant) => constant.id))),
  }
}

/** A throw a site can raise through a function VALUE: `unknown` when the body
 * that runs is not known (its thrown type is unknown), `decl` when the value
 * comes from a same-program function or constant, which throws what that
 * declaration throws (an edge of the fixpoint). */
export type FunctionValueThrow = { readonly k: "unknown" } | { readonly k: "decl"; readonly decl: DeclId }

const UNKNOWN_SITE: FunctionValueThrow = { k: "unknown" }

/** What `expr` can throw through a function value (T-P0-50), beyond the walk's
 * own `throw` statements, same-program calls and externals. `types.ts` maps
 * every function type with `throws: null`, so a function value's type says
 * nothing about what it throws; the summaries count a function value where it
 * is NAMED instead of where it is called:
 * - a same-program function used as a value anywhere (`xs.map(check)`,
 *   `apply(check, x)`, `{ h: check }`, `return check`): whoever receives it may
 *   call it, so the declaration that names it throws what it throws;
 * - a constant that may hold a function (a function-typed one, or any other
 *   non-primitive one: `{ run: check }`, `[check]`), read or called: the
 *   constant's initialiser is a node of the fixpoint, so the reader throws what
 *   the functions it names throw (`const pick = c ? check : ok`);
 * - a lambda literal: its body is walked in place, where it is written.
 * Every function value comes from one of these (or from an external, which
 * throws an unknown value by itself), so a call through a function-typed LOCAL
 * (a parameter, a `let`, a lambda, catch or loop binding) or a record field is
 * PARAMETRIC and adds nothing at the call: the declaration that supplied the
 * value counted its throw. That is also how the translator types it: under the
 * declaration's own error type (`_ → JsResult ε _`: `funs.ts` `errorTypeOf`,
 * `program.ts` `carriesLocalFunction`). A `v:` reference that names no program
 * declaration throws an unknown value. Over-approximates (a function named and
 * never called; a constant's initialiser evaluated at load), which can only
 * refuse more. */
export function functionValueThrows(expr: TsirExpr, decls: ValueDecls): readonly FunctionValueThrow[] {
  if (expr.k === "call") {
    const callee = String(expr.callee)
    if (callee.startsWith("l:") || decls.functions.has(callee)) return []
    return decls.constants.has(callee) ? [{ k: "decl", decl: callee as DeclId }] : [UNKNOWN_SITE]
  }
  if (expr.k !== "var") return []
  const ref = String(expr.ref)
  if (!ref.startsWith("v:")) return []
  if (decls.functions.has(ref)) return expr.type.k === "fn" ? [{ k: "decl", decl: ref as DeclId }] : []
  if (decls.constants.has(ref)) return isPrimitiveType(expr.type) ? [] : [{ k: "decl", decl: ref as DeclId }]
  return expr.type.k === "fn" ? [UNKNOWN_SITE] : []
}

// --- parameter mutation (T-P0-40) --------------------------------------------

/** Where the value of an expression can come from, as parameter-analysis roots:
 * the {@link valueRoots} of `value-sources.ts` projected onto the three classes
 * this pass distinguishes. `same` — the value IS the root's value (`b`,
 * `c ? b : d`); `part` — a part reached from the root: a slot of its storage or a
 * value it holds (`b.items`, `w.inner`) or a live view of it; `holds` — fresh
 * storage that CONTAINS a reference reached from the root (`{ inner: b }`, `[b]`,
 * `{ ...b }`, a closure capturing `b`). A write into the value's own storage
 * mutates what it is; a write deeper than that can also reach what it holds. */
interface Reach {
  readonly same: ReadonlySet<LocalId>
  readonly part: ReadonlySet<LocalId>
  readonly holds: ReadonlySet<LocalId>
}

const NONE: ReadonlySet<LocalId> = new Set()

const unionAll = (sets: readonly ReadonlySet<LocalId>[]): Set<LocalId> => {
  const out = new Set<LocalId>()
  for (const set of sets) for (const item of set) out.add(item)
  return out
}
const union = (...sets: readonly ReadonlySet<LocalId>[]): Set<LocalId> => unionAll(sets)

/** Every root a reach mentions. */
const rootsOf = (reach: Reach): Set<LocalId> => union(reach.same, reach.part, reach.holds)

const project = (roots: ValueRoots): Reach => ({ same: roots.same, part: union(roots.part, roots.view), holds: roots.held })

/** The value flow of `expr` (see {@link Reach}): its {@link valueRoots}, class by class. A
 * built-in that returns one of its operands (`xs.sort()`, `o.valueOf()`) is `is` that operand, so
 * its result is the operand's `same` roots and only the OTHER operands (a comparator) are parts. */
const flowOf = (expr: TsirExpr, fresh: FreshResults = NO_FRESH_RESULTS): Reach => project(valueRoots(expr, fresh))

function placeRootAndDepth(place: Place): { readonly root: LocalId; readonly depth: number } {
  let depth = 0
  let cursor: Place = place
  while (cursor.k !== "local") {
    depth += 1
    cursor = cursor.base
  }
  return { root: cursor.local, depth }
}

/** A same-program call site, for the transitive step: the parameters of the
 * caller each argument can reach. */
export interface MutationEdge {
  readonly callee: DeclId
  /** The call expression itself (a mutation site when the callee mutates). */
  readonly site: TsirExpr
  readonly argParams: ReadonlyArray<ReadonlySet<LocalId>>
}

export interface ParamMutationFacts {
  /** Parameters the body mutates itself, in declaration order. */
  readonly direct: readonly LocalId[]
  /** Every statement (an assignment) and expression (a mutating-table call)
   * that mutates parameters itself, with the parameters it can reach: the
   * mutation SITES the throw-path rule orders throws against (spec 007 §8). */
  readonly sites: ReadonlyMap<TsirStmt | TsirExpr, ReadonlySet<LocalId>>
  readonly edges: readonly MutationEdge[]
}

/** Which parameters a function body mutates (T-P0-40), and the calls through
 * which a callee may mutate them.
 *
 * A parameter is mutated by (1) an assignment into a place whose root is the
 * parameter or a local that aliases it, (2) a call of a built-in that writes an operand
 * (the catalogue's `writes` fact: `b.items.push(x)`, `Object.assign(b, …)`) whose
 * written operand is, or is part of, the parameter's storage, and (3), resolved
 * by {@link refineMutationEffects}, passing a reference to it to a same-program
 * callee that mutates the matching parameter. Aliases are tracked
 * flow-insensitively through `let` bindings, whole-local assignments, stores into
 * containers, `for...of` bindings, `catch` bindings (the thrown value may be a
 * parameter) and callback parameters (a lambda passed directly to a call may
 * receive any value that call can reach; any other lambda any parameter): the
 * summary over-approximates, which can only refuse more (spec 007 §4
 * R-UniqueParam, §8 R-ThrowPath consume it). A fresh temporary written by a
 * mutating call (`[...b].sort()`) is not the parameter. Mutation by an
 * uncontracted external or a function value the IR does not see is R-External
 * (TSL-E309, T-P3-10), not this summary. */
export function paramMutationFacts(statements: readonly TsirStmt[], paramIds: readonly LocalId[], fresh: FreshResults = NO_FRESH_RESULTS): ParamMutationFacts {
  const params = new Set(paramIds)
  // T-P6-75: the result of a call of a function with a fresh result is no part of its arguments (`const d = copy(p);
  // d.setUTCDate(1)` writes a new `Date`, not `p`). `NO_FRESH_RESULTS` (the lowering's reading) keeps it a part of them.
  const flow = (expr: TsirExpr): Reach => flowOf(expr, fresh)
  const is = new Map<LocalId, Set<LocalId>>()
  const holds = new Map<LocalId, Set<LocalId>>()
  /** The locals that a visit gave something new to, and what it is told each local it asks for (`settleFacts`). */
  let changed: LocalId[] = []
  let asked: ((local: LocalId) => void) | undefined
  const add = (map: Map<LocalId, Set<LocalId>>, local: LocalId, values: ReadonlySet<LocalId>): void => {
    if (params.has(local)) return // a parameter's own storage and contents are the parameter
    let set = map.get(local)
    if (set === undefined) {
      set = new Set()
      map.set(local, set)
    }
    for (const value of values) {
      if (!set.has(value)) {
        set.add(value)
        changed.push(local)
      }
    }
  }
  /** The parameters a local's value IS (part of): a parameter is itself. */
  const isParams = (root: LocalId): ReadonlySet<LocalId> => (asked?.(root), params.has(root) ? new Set([root]) : (is.get(root) ?? NONE))
  /** The parameters reached from a local's value: what it is, and what it holds. */
  const reachParams = (root: LocalId): ReadonlySet<LocalId> => (asked?.(root), params.has(root) ? new Set([root]) : union(is.get(root) ?? NONE, holds.get(root) ?? NONE))
  /** A flow in terms of parameters: what the value is part of, what it holds. */
  const resolve = (flow: Reach): { readonly is: Set<LocalId>; readonly holds: Set<LocalId> } => ({
    is: unionAll([...[...flow.same].map(isParams), ...[...flow.part].map(reachParams)]),
    holds: unionAll([...[...flow.same].map((r) => (params.has(r) ? NONE : (holds.get(r) ?? NONE))), ...[...flow.holds].map(reachParams)]),
  })
  const bind = (local: LocalId, flow: Reach): void => {
    const resolved = resolve(flow)
    add(is, local, resolved.is)
    add(holds, local, resolved.holds)
  }
  const reachOf = (flow: Reach): Set<LocalId> => {
    const resolved = resolve(flow)
    return union(resolved.is, resolved.holds)
  }

  // Lambdas passed directly as a call operand: their parameters receive what
  // that call can reach. Any other lambda: its parameters may be anything.
  const directCallbacks = new Map<TsirExpr, TsirExpr>()
  walkStmts(statements, {
    expr: (expr) => {
      if (expr.k !== "call" && expr.k !== "extCall" && expr.k !== "libCall") return
      for (const part of exprParts(expr)) if (!Array.isArray(part) && (part as TsirExpr).k === "lambda") directCallbacks.set(part as TsirExpr, expr)
    },
  })

  // Aliases, to a fixpoint (monotone over a finite set of parameters): what each statement and expression hands on, in their order, and
  // again when a local it asks for has changed (T-P6-536).
  const steps: (() => void)[] = []
  const binds = (local: LocalId, from: Reach): void => void steps.push(() => bind(local, from))
  walkStmts(statements, {
    stmt: (statement) => {
      if (statement.k === "let" && statement.init !== null) binds(statement.id, flow(statement.init))
      if (statement.k === "assign") {
        const { root, depth } = placeRootAndDepth(statement.target)
        const value = flow(statement.value)
        if (depth === 0) binds(root, value)
        else steps.push(() => add(holds, root, reachOf(value)))
      }
      // An element of the iterable is a part of it.
      if (statement.k === "forOf") binds(statement.binding, { same: NONE, part: rootsOf(flow(statement.iterable)), holds: NONE })
      if (statement.k === "try" && statement.catchBinding !== null) {
        const caught = statement.catchBinding
        steps.push(() => add(is, caught, params))
      }
    },
    expr: (expr) => {
      const call = writeCallOf(expr)
      if (call !== undefined && call.operand !== null) {
        // The written operand may now hold every other operand of the call.
        const operand = rootsOf(flow(call.operand))
        const others = (exprParts(expr).filter((part) => !Array.isArray(part) && part !== call.operand) as TsirExpr[]).map(flow)
        steps.push(() => {
          const stored = unionAll(others.map(reachOf))
          for (const root of operand) add(holds, root, stored)
        })
      }
      if (expr.k === "lambda") {
        const host = directCallbacks.get(expr)
        const received = host === undefined ? undefined : exprParts(host).filter((part) => !Array.isArray(part)).map((part) => flow(part as TsirExpr))
        steps.push(() => {
          const values = received === undefined ? params : unionAll(received.map(reachOf))
          for (const param of expr.params) add(is, param.id, values)
        })
      }
    },
  })
  settleFacts<() => void, LocalId>(steps, (step, reads) => {
    changed = []
    asked = reads
    step()
    return changed
  })
  asked = undefined

  const direct = new Set<LocalId>()
  const sites = new Map<TsirStmt | TsirExpr, ReadonlySet<LocalId>>()
  const mark = (site: TsirStmt | TsirExpr, values: ReadonlySet<LocalId>): void => {
    const reached = new Set([...values].filter((value) => params.has(value)))
    if (reached.size === 0) return
    for (const value of reached) direct.add(value)
    sites.set(site, reached)
  }
  const edges: MutationEdge[] = []
  walkStmts(statements, {
    stmt: (statement) => {
      if (statement.k !== "assign") return
      const { root, depth } = placeRootAndDepth(statement.target)
      if (depth === 0) return
      // A slot of the root's own storage; deeper, possibly a value it holds.
      mark(statement, depth === 1 ? isParams(root) : reachParams(root))
    },
    expr: (expr) => {
      const call = writeCallOf(expr)
      if (call !== undefined && call.indirect !== true && call.operand !== null && !isFreshStorage(call.operand)) {
        mark(expr, resolve(flow(call.operand)).is)
      }
      if (expr.k === "call" && String(expr.callee).startsWith("v:")) {
        edges.push({ callee: expr.callee as DeclId, site: expr, argParams: expr.args.map((arg) => new Set([...reachOf(flow(arg))].filter((p) => params.has(p)))) })
      }
    },
  })
  return { direct: paramIds.filter((id) => direct.has(id)), sites, edges }
}

/** Resolve mutation through callees (T-P0-40): a function mutates a parameter
 * when it passes a reference to it to a same-program function that mutates the
 * matching parameter, transitively. Monotone over finite sets, so the iteration
 * terminates (mutual recursion included); starts from each body's own writes,
 * so a function that only forwards to a read-only callee stays read-only.
 * `mutatesParams` is rewritten in declaration order. Mutates in place, like
 * {@link refineThrowEffects}. */
export function refineMutationEffects(program: TsirProgram): TsirProgram {
  const functions = program.modules.flatMap((m) => m.functions)
  const byId = new Map<DeclId, TsirFunction>()
  for (const fn of functions) byId.set(fn.id, fn)
  const mutated = new Map<DeclId, Set<LocalId>>()
  const edgesOf = new Map<DeclId, readonly MutationEdge[]>()
  // The program's fresh results (T-P6-75): the lowering marked a parameter mutated when a write reached a call result
  // built from it (`NO_FRESH_RESULTS`); a parameter only such a fresh result reached is not mutated, so it leaves the
  // lowering's summary here. Every other reason the lowering had stays (the precise facts find it again).
  const fresh = programFreshResults(program)
  for (const fn of functions) {
    const ids = fn.params.map((p) => p.id)
    const facts = paramMutationFacts(fn.body, ids, fresh)
    const conservative = fresh.size === 0 ? facts : paramMutationFacts(fn.body, ids)
    const spurious = new Set(conservative.direct.filter((id) => !facts.direct.includes(id)))
    mutated.set(fn.id, new Set([...fn.effects.mutatesParams.filter((id) => !spurious.has(id)), ...facts.direct]))
    edgesOf.set(fn.id, facts.edges)
  }
  settle(byId.keys(), (id, reads) => {
    const own = mutated.get(id) as Set<LocalId>
    const before = own.size
    for (const edge of edgesOf.get(id) ?? []) {
      const callee = byId.get(edge.callee)
      if (callee === undefined) continue
      reads(callee.id)
      const calleeMutated = mutated.get(callee.id) as Set<LocalId>
      callee.params.forEach((param, index) => {
        if (calleeMutated.has(param.id)) for (const reached of edge.argParams[index] ?? []) own.add(reached)
      })
    }
    return own.size > before
  })
  for (const fn of functions) {
    const own = mutated.get(fn.id) as Set<LocalId>
    ;(fn.effects as unknown as { mutatesParams: LocalId[] }).mutatesParams = fn.params.map((p) => p.id).filter((id) => own.has(id))
  }
  return program
}
