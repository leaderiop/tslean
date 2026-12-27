import { idName, walkExpr, walkStmts, type DeclId, type TsirFunction, type TsirProgram, type TsirType, type TsirVisitor } from "@ts-lean/tsir"
import { builtinCallThrows, builtinRef, type ThrowContext } from "@ts-lean/tsir/builtins"
import type { DiagnosticCode } from "./diagnostics.ts"
import { functionValueThrows, programThrowContext, valueDecls, type ValueDecls } from "./effects.ts"
import type { LibraryRegistry } from "./registry/index.ts"

export { programTypeResolver } from "./effects.ts"

/** Thrown-type analysis and catch policy (T-P0-18, review D-7).
 *
 * Every TsirFunction's `throws` becomes the union of thrown value types:
 * types thrown by the body's `throw` statements, types thrown by callees
 * (call-graph fixpoint), what a built-in throws by itself as its catalogue
 * row says (T-P6-322, `builtinCallThrows`: nothing for `out.push(x)` on an
 * owned list or `n.toFixed(2)`, a `RangeError` for `n.toFixed(d)`), and
 * `unknown` for every other external. A function VALUE throws where it is named (T-P0-50,
 * `functionValueThrows` in `effects.ts`): a function that names a same-program
 * function as a value (`xs.map(check)`, `apply(check, x)`) throws that
 * function's types, a reader of a constant that holds one the types of the
 * functions its initialiser names, and a call through a function-typed local
 * is parametric (the declaration that supplied the value counted it). A `catch` over a thrown union that includes the unknown is a
 * trust point on an untyped value: it is refused (TSL-E239). The D-7
 * rethrow-only escape is unrepresentable in v0 — the catch binding is
 * unknown-typed, so even `throw e` refuses at value level (TSL-E101) — and
 * therefore the only accepted catches are over KNOWN unions, where the
 * handler never needs the binding. A `try` with only a `finally` catches nothing
 * and is no trust point. A function whose body throws several
 * DISTINCT types is refused in v0 (TSL-E240): the schema's TsirType has no
 * union variant, and no throw sum is modelled.
 *
 * The error constructors are ONE thrown type (T-P6-17): `new Error(m)` and
 * every NativeError (`new TypeError(m)`, `new RangeError(m)`, …) build the
 * error record `ERROR_VALUE_TYPE` (`@ts-lean/tsir/builtins`), whose `name`
 * says which constructor built it, so a function throwing a `TypeError` on
 * one path and an `Error` on another throws a single type. A built-in's own
 * thrown error (`JSON.parse`'s `SyntaxError`, `es/SyntaxError`) is NOT that
 * record: its message is the engine's, which the model does not know, so it
 * stays its own type, and so does every other distinct thrown type. The errors
 * that only built-ins and externals throw need no sum among themselves: none has
 * a type in the model, so a function that throws several of them, and nothing of
 * its own, throws the one unknown value ({@link singleThrown}). */

export interface ThrownAnalysis {
  /** DeclId → distinct thrown types (first-seen order, structurally
   * deduplicated). Constants have entries too: what calling the function
   * values their initialiser names can throw (T-P0-50). */
  readonly thrownByFn: ReadonlyMap<DeclId, readonly TsirType[]>
  /** Catch handlers refused by the policy. */
  readonly violations: readonly ThrownViolation[]
}

export interface ThrownViolation {
  readonly decl: DeclId
  readonly code: DiagnosticCode
  readonly message: string
}

const UNKNOWN_THROWN: TsirType = { k: "opaque", origin: { k: "lib", name: "unknown" } }

/** The type of the error `name` that a built-in throws by itself. */
const ownErrorType = (name: string): TsirType => ({ k: "opaque", origin: { k: "lib", name: `es/${name}` } })

/** Whether `type` is thrown only by library code: the unknown value of an external, or a built-in's own error. The error
 * record `new Error(m)` builds is a value of the program, with a name and a message the model knows. */
const isLibraryThrown = (type: TsirType): boolean => type.k === "opaque" && type.origin.k === "lib" && type.origin.name !== "es/Error"

/** The one type a function that throws `thrown` throws, `null` for none and `undefined` when there is no such type. */
function singleThrown(thrown: readonly TsirType[]): TsirType | null | undefined {
  if (thrown.length <= 1) return thrown[0] ?? null
  return thrown.every(isLibraryThrown) ? UNKNOWN_THROWN : undefined
}

function typeKey(type: TsirType): string {
  return JSON.stringify(type)
}

function mergeThrown(target: TsirType[], addition: readonly TsirType[]): boolean {
  let changed = false
  for (const type of addition) {
    if (!target.some((t) => typeKey(t) === typeKey(type))) {
      target.push(type)
      changed = true
    }
  }
  return changed
}

/** Direct facts collected from one function's lowered body. */
interface DirectFacts {
  readonly thrown: TsirType[]
  readonly callees: string[]
  /** A `try` statement with a `catch` anywhere in the body, lambda bodies included. */
  readonly hasCatch: boolean
}

/** One TOTAL walk over the body (`@ts-lean/tsir` (`walk.ts`), exhaustive by construction:
 * T-P0-33): a call in an `if` condition, an assignment value, a loop
 * condition, a `for...of` iterable or a `switch` discriminant is as visible
 * as one in an `expr` statement. A block-bodied lambda's statements run when
 * the function calls the lambda (a `map`/`reduce` callback), so a `throw`,
 * call, external or `catch` in them belongs to the function (T-P0-30); a lambda
 * that is never called over-approximates. */
function collectDirect(walk: (visitor: TsirVisitor) => void, registry: LibraryRegistry, context: ThrowContext, decls: ValueDecls): DirectFacts {
  const thrown: TsirType[] = []
  const callees: string[] = []
  let hasCatch = false

  walk({
    stmt: (statement) => {
      if (statement.k === "throw") mergeThrown(thrown, [statement.value.type])
      if (statement.k === "try" && statement.handler !== null) hasCatch = true
    },
    expr: (expr) => {
      if (expr.k === "call" && decls.functions.has(String(expr.callee))) callees.push(expr.callee)
      for (const site of functionValueThrows(expr, decls)) {
        if (site.k === "unknown") mergeThrown(thrown, [UNKNOWN_THROWN])
        else callees.push(site.decl)
      }
      if (expr.k === "extCall" || expr.k === "libCall") {
        // A built-in's own error is its form's or its row's (the catalogue); a package model's is its registry entry's (T-P0-18).
        const own = expr.k === "extCall" || builtinRef(expr.model) !== undefined ? builtinCallThrows(expr, context) : [registry.get(expr.model)?.throws ?? null]
        for (const error of own) if (error !== null) mergeThrown(thrown, [error === "anything" ? UNKNOWN_THROWN : ownErrorType(error)])
      }
    },
  })
  return { thrown, callees, hasCatch }
}

/** Thrown-type fixpoint over the program's functions. */
export function analyzeThrownTypes(
  program: TsirProgram,
  registry: LibraryRegistry,
): ThrownAnalysis {
  const functions = program.modules.flatMap((m) => m.functions)
  const thrownByFn = new Map<DeclId, TsirType[]>()
  const calleesByFn = new Map<string, readonly string[]>()
  const hasCatchByFn = new Map<DeclId, boolean>()
  const violations: ThrownViolation[] = []

  const context = programThrowContext(program)
  const decls = valueDecls(program)
  for (const fn of functions) {
    const direct = collectDirect((visitor) => walkStmts(fn.body, visitor), registry, context, decls)
    thrownByFn.set(fn.id, direct.thrown)
    calleesByFn.set(fn.id, direct.callees)
    hasCatchByFn.set(fn.id, direct.hasCatch)
  }
  for (const constant of program.modules.flatMap((m) => m.constants)) {
    const direct = collectDirect((visitor) => walkExpr(constant.value, visitor), registry, context, decls)
    thrownByFn.set(constant.id, direct.thrown)
    calleesByFn.set(constant.id, direct.callees)
  }

  // Fixpoint: merge callee sets into callers until stable. No bound on the rounds: one round carries a type one call up a
  // chain declared callers first, so a bound loses the types of a longer chain (T-P6-84). The loop ends because
  // `mergeThrown` only adds, a set holds a type once, and every type comes from the finite direct facts above.
  let changed = true
  while (changed) {
    changed = false
    for (const [callerId, callees] of calleesByFn as ReadonlyMap<DeclId, readonly DeclId[]>) {
      const callerThrown = thrownByFn.get(callerId)
      if (callerThrown === undefined) continue
      for (const callee of callees) {
        const calleeThrown = thrownByFn.get(callee)
        if (calleeThrown !== undefined && mergeThrown(callerThrown, calleeThrown)) changed = true
      }
    }
  }

  // Catch policy: a catch in a function whose thrown union includes the
  // unknown (an external that may throw anything) is refused.
  for (const fn of functions) {
    const thrown = thrownByFn.get(fn.id) ?? []
    const hasUnknown = thrown.some((t) => typeKey(t) === typeKey(UNKNOWN_THROWN))
    if (!hasUnknown) continue
    // Any `catch` of the function, at any depth and inside lambda bodies, is one
    // over that union (T-P0-33: the policy used to look at top-level `try`
    // statements only).
    if (hasCatchByFn.get(fn.id) === true) {
      violations.push({
        decl: fn.id,
        code: "TSL-E239",
        message: `catch over an unknown-thrown union in ${fn.id} — catch is only accepted when every thrown type is known`,
      })
    }
  }

  return { thrownByFn, violations }
}

/** A thrown type as the `TSL-E240` message names it: the error record, the unknown value an opaque external call may
 * throw, a built-in's own error, or the TSIR kind (a literal with its value). */
function thrownTypeText(type: TsirType): string {
  if (type.k === "opaque" && type.origin.k === "lib") {
    if (type.origin.name === "es/Error") return "an error built by `new Error(...)` or a NativeError"
    if (type.origin.name === "unknown") return "an unknown value (an opaque external call may throw anything)"
    return `the built-in's own ${type.origin.name.replace(/^es\//, "")}`
  }
  if (type.k === "lit") return `the literal ${JSON.stringify(type.value)}`
  if (type.k === "ref") return `a ${idName(type.decl)} value`
  return `a ${type.k} value`
}

/** Apply the analyzed thrown unions to each function's `throws` field.
 * Returns the declarations that must be REFUSED: functions throwing several
 * types that are not one ({@link singleThrown}, TSL-E240) and functions violating the catch policy
 * (TSL-E239). Refused declarations are REMOVED from their module. */
export function applyThrownTypes(
  program: TsirProgram,
  analysis: ThrownAnalysis,
): { readonly refused: readonly ThrownViolation[] } {
  const refused: ThrownViolation[] = []
  for (const module of program.modules) {
    const kept: TsirFunction[] = []
    for (const fn of module.functions) {
      const thrown = analysis.thrownByFn.get(fn.id) ?? []
      const violation = analysis.violations.find((v) => v.decl === fn.id)
      if (violation !== undefined) {
        refused.push({ decl: fn.id, code: violation.code, message: violation.message })
        continue
      }
      const single = singleThrown(thrown)
      if (single === undefined) {
        refused.push({
          decl: fn.id,
          code: "TSL-E240",
          message: `${fn.name} throws ${thrown.length} distinct types (${thrown.map(thrownTypeText).join("; ")}) — v0 requires a single thrown type (no throw sum is modelled; the Error constructors are one type)`,
        })
        continue
      }
      ;(fn as unknown as { throws: TsirType | null }).throws = single
      kept.push(fn)
    }
    ;(module as unknown as { functions: TsirFunction[] }).functions = kept
  }
  for (const violation of analysis.violations) {
    if (!refused.some((r) => r.decl === violation.decl)) {
      refused.push({ decl: violation.decl, code: violation.code, message: violation.message })
    }
  }
  return { refused }
}
