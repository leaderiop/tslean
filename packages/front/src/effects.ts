import type { DeclId, TsirFunction, TsirProgram, TsirStmt } from "@ts-lean/tsir"

/** Refine every function's `EffectSummary.throws` to a fixpoint over the
 * module-local call graph (T-P0-10): a function throws if its body throws,
 * if it calls a function that (transitively) throws, or if it calls an
 * external — externals are conservative `throws: true` unless their contract
 * records otherwise (`TsirExternal.throws` non-null). Monotone booleans, so
 * the iteration terminates. */
export function refineThrowEffects(program: TsirProgram): TsirProgram {
  const functions = program.modules.flatMap((m) => m.functions)
  const throwsOf = new Map<DeclId, boolean>()
  const calleesOf = new Map<DeclId, DeclId[]>()
  const callsExternal = new Map<DeclId, boolean>()

  const externThrows = new Map<string, boolean>()
  for (const module of program.modules) {
    for (const external of module.externals) {
      externThrows.set(external.id, external.throws !== null ? true : true)
    }
  }

  for (const fn of functions) {
    const direct = { hasThrow: false, externals: [] as string[], callees: [] as DeclId[] }
    walkStatements(fn.body, direct, externThrows)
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

interface WalkState {
  hasThrow: boolean
  externals: string[]
  callees: DeclId[]
}

function walkStatements(statements: readonly TsirStmt[], state: WalkState, externThrows: Map<string, boolean>): void {
  for (const statement of statements) walkStatement(statement, state, externThrows)
}

function walkStatement(statement: TsirStmt, state: WalkState, externThrows: Map<string, boolean>): void {
  walkExpr(statement as unknown as Record<string, unknown>, state, externThrows, new Set())
  for (const nested of nestedStatements(statement)) walkStatement(nested, state, externThrows)
}

function nestedStatements(statement: TsirStmt): readonly TsirStmt[] {
  if (statement.k === "if") return [...statement.then, ...statement.else]
  if (statement.k === "loop" || statement.k === "forOf") return [...statement.body]
  if (statement.k === "try") {
    const out = [...statement.body]
    if (statement.handler !== null) out.push(...statement.handler)
    if (statement.finalizer !== null) out.push(...statement.finalizer)
    return out
  }
  if (statement.k === "switch") {
    const out: TsirStmt[] = []
    for (const c of statement.cases) out.push(...c.body)
    if (statement.default !== null) out.push(...statement.default)
    return out
  }
  return []
}

function walkExpr(expr: Record<string, unknown>, state: WalkState, externThrows: Map<string, boolean>, seen: Set<unknown>): void {
  if (seen.has(expr)) return
  seen.add(expr)
  if (expr["k"] === "throw") state.hasThrow = true
  if (expr["k"] === "call" && typeof expr["callee"] === "string") state.callees.push(expr["callee"] as DeclId)
  if (expr["k"] === "extCall" && typeof expr["ext"] === "string") {
    state.externals.push(expr["ext"])
    // A contract that records `throws: false` (typed null here) stays
    // non-throwing; every other external is conservative throwing.
    if (externThrows.get(expr["ext"]) !== false) state.hasThrow = true
  }
  for (const value of Object.values(expr)) {
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item !== null && typeof item === "object" && "k" in item) walkExpr(item as Record<string, unknown>, state, externThrows, seen)
      }
    } else if (value !== null && typeof value === "object" && "k" in value) {
      walkExpr(value as Record<string, unknown>, state, externThrows, seen)
    }
  }
}
