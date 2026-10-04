import { exprParts, walkStmts, type DeclId, type LocalId, type Place, type TsirExpr, type TsirFunction, type TsirProgram, type TsirStmt } from "@ts-lean/tsir"
import { isFreshTemporary } from "./lower/receiver-mutation.ts"
import { mutatingCallOf, returnsFreshContainer } from "./mutating-members.ts"

/** Refine every function's `EffectSummary.throws` to a fixpoint over the
 * module-local call graph (T-P0-10): a function throws if its body throws,
 * if it calls a function that (transitively) throws, or if it calls an
 * external — every external is conservatively throwing (`TsirExternal.throws`
 * records a thrown type, never "does not throw"). Monotone booleans, so the
 * iteration terminates. */
export function refineThrowEffects(program: TsirProgram): TsirProgram {
  const functions = program.modules.flatMap((m) => m.functions)
  const throwsOf = new Map<DeclId, boolean>()
  const calleesOf = new Map<DeclId, DeclId[]>()
  const callsExternal = new Map<DeclId, boolean>()

  for (const fn of functions) {
    const direct = { hasThrow: false, externals: [] as string[], callees: [] as DeclId[] }
    walkBody(fn.body, direct)
    throwsOf.set(fn.id, direct.hasThrow)
    calleesOf.set(fn.id, direct.callees)
    callsExternal.set(fn.id, direct.externals.length > 0)
  }

  // Fixpoint: a function throws when any transitive callee throws, or when
  // it calls an external (conservatively throwing).
  let changed = true
  while (changed) {
    changed = false
    for (const fn of functions) {
      if (throwsOf.get(fn.id) === true) continue
      if (callsExternal.get(fn.id) === true) {
        throwsOf.set(fn.id, true)
        changed = true
        continue
      }
      for (const callee of calleesOf.get(fn.id) ?? []) {
        if (throwsOf.get(callee) === true) {
          throwsOf.set(fn.id, true)
          changed = true
          break
        }
      }
    }
  }

  // Mutate in place: the annotate hook is void-typed, and the function
  // objects are owned by this program at this point (pre-hash).
  for (const fn of functions) {
    ;(fn.effects as unknown as { throws: boolean }).throws = throwsOf.get(fn.id) === true
  }
  return program
}

/** One total walk (`@ts-lean/tsir` (`walk.ts`), T-P0-33): object/spread fields, spread
 * sources, conditions, iterables and discriminants are all visited, so this
 * summary agrees with the typed `TsirFunction.throws` of `throws.ts`. (The
 * previous hand-rolled walk skipped every untagged `{ name, value }` field
 * record, so a call in an object literal was invisible here.) */
function walkBody(body: readonly TsirStmt[], state: { hasThrow: boolean; externals: string[]; callees: DeclId[] }): void {
  walkStmts(body, {
    stmt: (statement) => {
      if (statement.k === "throw") state.hasThrow = true
    },
    expr: (expr) => {
      if (expr.k === "call" && typeof expr.callee === "string") state.callees.push(expr.callee as DeclId)
      if (expr.k === "extCall") {
        state.externals.push(expr.ext)
        // Every external is conservatively throwing (T-P0-41). `TsirExternal.throws`
        // is the THROWN TYPE a contract records (`null`: none recorded), not a
        // "never throws" flag, so no external contract can say it does not throw.
        // (The former `external.throws !== null ? true : true` was this rule
        // written as a tautology.) The throw-path rule is finer: a built-in read
        // that cannot throw in JavaScript is not a throw site there (params.ts).
        state.hasThrow = true
      }
    },
  })
}

// --- parameter mutation (T-P0-40) --------------------------------------------

/** Where the value of an expression can come from, as local roots: `same` —
 * the value IS the root's value (`b`, `c ? b : d`); `part` — the value is a part
 * reached from the root: a slot of its storage or a value it holds (`b.items`,
 * `b.items[0]`, `w.inner`); `holds` — the value is fresh storage that CONTAINS a
 * reference reached from the root (`{ inner: b }`, `[b]`, `{ ...b }`, a closure
 * capturing `b`). A write into the value's own storage mutates what it is; a
 * write deeper than that can also reach what it holds. */
interface Flow {
  readonly same: ReadonlySet<LocalId>
  readonly part: ReadonlySet<LocalId>
  readonly holds: ReadonlySet<LocalId>
}

const PRIMITIVE_RESULT: ReadonlySet<string> = new Set(["num", "bigint", "str", "bool", "undef", "null", "void", "lit"])
const NONE: ReadonlySet<LocalId> = new Set()
const EMPTY: Flow = { same: NONE, part: NONE, holds: NONE }

const union = (...sets: readonly ReadonlySet<LocalId>[]): Set<LocalId> => {
  const out = new Set<LocalId>()
  for (const set of sets) for (const item of set) out.add(item)
  return out
}

/** Every root a flow mentions. */
const rootsOf = (flow: Flow): Set<LocalId> => union(flow.same, flow.part, flow.holds)

/** The value flow of `expr` (see {@link Flow}). A primitive-typed value carries
 * no reference. A call result is unknown: it may be, or be part of, any of its
 * non-primitive operands (a callee may return its argument or a part of it),
 * except a built-in that allocates its result, which only holds them. */
export function valueFlow(expr: TsirExpr): Flow {
  const type = (expr as { readonly type?: { readonly k: string } }).type
  if (type !== undefined && PRIMITIVE_RESULT.has(type.k)) return EMPTY
  switch (expr.k) {
    case "var": {
      const ref = String(expr.ref)
      return ref.startsWith("l:") ? { same: new Set([ref as LocalId]), part: NONE, holds: NONE } : EMPTY
    }
    case "field":
    case "index":
      return { same: NONE, part: rootsOf(valueFlow(expr.k === "field" ? expr.obj : expr.arr)), holds: NONE }
    case "cond":
      return join([valueFlow(expr.then), valueFlow(expr.else)])
    case "logic":
      return join([valueFlow(expr.l), valueFlow(expr.r)])
    case "assumeCast":
      return valueFlow(expr.arg)
    case "object":
    case "array":
    case "spreadUpdate":
    case "spreadMerge":
      // Fresh storage holding the parts (a spread copy holds its source's field values).
      return { same: NONE, part: NONE, holds: union(...operandFlows(expr).map(rootsOf)) }
    case "lambda":
      return { same: NONE, part: NONE, holds: new Set(expr.captures) }
    case "libCall":
    case "extCall": {
      const reach = union(...operandFlows(expr).map(rootsOf))
      const id = expr.k === "extCall" ? expr.ext : expr.model
      if (id.endsWith("#constructor") || returnsFreshContainer(id)) return { same: NONE, part: NONE, holds: reach }
      return { same: NONE, part: reach, holds: NONE }
    }
    default:
      // A user call, a generator delegation, …: the value may be part of anything it reads.
      return { same: NONE, part: union(...operandFlows(expr).map(rootsOf)), holds: NONE }
  }
}

function join(flows: readonly Flow[]): Flow {
  return { same: union(...flows.map((f) => f.same)), part: union(...flows.map((f) => f.part)), holds: union(...flows.map((f) => f.holds)) }
}

/** The flows of an expression's direct sub-expressions (statement blocks of a
 * lambda body excluded: their writes are visited by the total walk). */
function operandFlows(expr: TsirExpr): Flow[] {
  const out: Flow[] = []
  for (const part of exprParts(expr)) if (!Array.isArray(part)) out.push(valueFlow(part as TsirExpr))
  return out
}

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
 * parameter or a local that aliases it, (2) a call of the mutating-member table
 * (`mutating-members.ts`: `b.items.push(x)`, `Object.assign(b, …)`) whose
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
export function paramMutationFacts(statements: readonly TsirStmt[], paramIds: readonly LocalId[]): ParamMutationFacts {
  const params = new Set(paramIds)
  const is = new Map<LocalId, Set<LocalId>>()
  const holds = new Map<LocalId, Set<LocalId>>()
  let changed = false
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
        changed = true
      }
    }
  }
  /** The parameters a local's value IS (part of): a parameter is itself. */
  const isParams = (root: LocalId): ReadonlySet<LocalId> => (params.has(root) ? new Set([root]) : (is.get(root) ?? NONE))
  /** The parameters reached from a local's value: what it is, and what it holds. */
  const reachParams = (root: LocalId): ReadonlySet<LocalId> => (params.has(root) ? new Set([root]) : union(is.get(root) ?? NONE, holds.get(root) ?? NONE))
  /** A flow in terms of parameters: what the value is part of, what it holds. */
  const resolve = (flow: Flow): { readonly is: Set<LocalId>; readonly holds: Set<LocalId> } => ({
    is: union(...[...flow.same].map(isParams), ...[...flow.part].map(reachParams)),
    holds: union(...[...flow.same].map((r) => (params.has(r) ? NONE : (holds.get(r) ?? NONE))), ...[...flow.holds].map(reachParams)),
  })
  const bind = (local: LocalId, flow: Flow): void => {
    const resolved = resolve(flow)
    add(is, local, resolved.is)
    add(holds, local, resolved.holds)
  }
  const reachOf = (flow: Flow): Set<LocalId> => {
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

  // Aliases, to a fixpoint (monotone over a finite set of parameters).
  do {
    changed = false
    walkStmts(statements, {
      stmt: (statement) => {
        if (statement.k === "let" && statement.init !== null) bind(statement.id, valueFlow(statement.init))
        if (statement.k === "assign") {
          const { root, depth } = placeRootAndDepth(statement.target)
          const value = valueFlow(statement.value)
          if (depth === 0) bind(root, value)
          else add(holds, root, reachOf(value))
        }
        // An element of the iterable is a part of it.
        if (statement.k === "forOf") bind(statement.binding, { same: NONE, part: rootsOf(valueFlow(statement.iterable)), holds: NONE })
        if (statement.k === "try" && statement.catchBinding !== null) add(is, statement.catchBinding, params)
      },
      expr: (expr) => {
        const call = mutatingCallOf(expr)
        if (call !== undefined && call.operand !== null) {
          // The written operand may now hold every other operand of the call.
          const operand = rootsOf(valueFlow(call.operand))
          const others = exprParts(expr).filter((part) => !Array.isArray(part) && part !== call.operand) as TsirExpr[]
          const stored = union(...others.map((other) => reachOf(valueFlow(other))))
          for (const root of operand) add(holds, root, stored)
        }
        if (expr.k === "lambda") {
          const host = directCallbacks.get(expr)
          const received = host === undefined ? params : union(...operandFlows(host).map(reachOf))
          for (const param of expr.params) add(is, param.id, received)
        }
      },
    })
  } while (changed)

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
      const call = mutatingCallOf(expr)
      if (call !== undefined && call.member.indirect !== true && call.operand !== null && !isFreshTemporary(call.operand)) {
        mark(expr, resolve(valueFlow(call.operand)).is)
      }
      if (expr.k === "call" && String(expr.callee).startsWith("v:")) {
        edges.push({ callee: expr.callee as DeclId, site: expr, argParams: expr.args.map((arg) => new Set([...reachOf(valueFlow(arg))].filter((p) => params.has(p)))) })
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
  for (const fn of functions) {
    const facts = paramMutationFacts(fn.body, fn.params.map((p) => p.id))
    mutated.set(fn.id, new Set([...fn.effects.mutatesParams, ...facts.direct]))
    edgesOf.set(fn.id, facts.edges)
  }
  let changed = true
  while (changed) {
    changed = false
    for (const fn of functions) {
      const own = mutated.get(fn.id) as Set<LocalId>
      for (const edge of edgesOf.get(fn.id) ?? []) {
        const callee = byId.get(edge.callee)
        if (callee === undefined) continue
        const calleeMutated = mutated.get(callee.id) as Set<LocalId>
        callee.params.forEach((param, index) => {
          if (!calleeMutated.has(param.id)) return
          for (const reached of edge.argParams[index] ?? []) {
            if (!own.has(reached)) {
              own.add(reached)
              changed = true
            }
          }
        })
      }
    }
  }
  for (const fn of functions) {
    const own = mutated.get(fn.id) as Set<LocalId>
    ;(fn.effects as unknown as { mutatesParams: LocalId[] }).mutatesParams = fn.params.map((p) => p.id).filter((id) => own.has(id))
  }
  return program
}
