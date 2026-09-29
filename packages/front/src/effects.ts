import type { DeclId, TsirProgram, TsirStmt } from "@ts-lean/tsir"
import { walkStmts } from "./tsir-walk.ts"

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
    walkBody(fn.body, direct, externThrows)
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

/** One total walk (`tsir-walk.ts`, T-P0-33): object/spread fields, spread
 * sources, conditions, iterables and discriminants are all visited, so this
 * summary agrees with the typed `TsirFunction.throws` of `throws.ts`. (The
 * previous hand-rolled walk skipped every untagged `{ name, value }` field
 * record, so a call in an object literal was invisible here.) */
function walkBody(body: readonly TsirStmt[], state: { hasThrow: boolean; externals: string[]; callees: DeclId[] }, externThrows: Map<string, boolean>): void {
  walkStmts(body, {
    stmt: (statement) => {
      if (statement.k === "throw") state.hasThrow = true
    },
    expr: (expr) => {
      if (expr.k === "call" && typeof expr.callee === "string") state.callees.push(expr.callee as DeclId)
      if (expr.k === "extCall") {
        state.externals.push(expr.ext)
        // A contract that records `throws: false` (typed null here) stays
        // non-throwing; every other external is conservative throwing.
        if (externThrows.get(expr.ext) !== false) state.hasThrow = true
      }
    },
  })
}
