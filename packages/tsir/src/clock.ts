import { FORM_IDS, formById } from "./builtins/index.ts"
import { idName } from "./ids.ts"
import type { SourceSpan, TsirExpr, TsirModule, TsirStmt } from "./schema.ts"
import { exprParts, stmtParts, walkStmts, type TsirPart } from "./walk.ts"

/** Clock reads (T-P6-60, H-18 option (a), D-17; EL-COMP-007 §10).
 *
 * `new Date()` and `Date.now()` read the host clock. Each read is a fresh, unconstrained time value: the translated
 * function takes the reads of its run as a parameter (`TsLean.JsDate.Clock`) and every read takes its own POSITION in
 * it, so no two reads are related. A position is a place in the program (the path of call sites down to the read), so
 * a place that can run twice in one activation would give two reads one position, i.e. one shared value. This module
 * is the one definition of what reads the clock and of the places where a read has no position of its own: the front
 * end refuses those (`TSL-E214`, `effects.ts`) and the translator refuses them again for a TSIR from elsewhere. */

/** The call forms that read the clock, by their catalogue row (`readsClock`): `Date.now()` and `new Date()`. */
export const CLOCK_FORMS: ReadonlySet<string> = new Set(FORM_IDS.filter((id) => formById(id).readsClock === true))

/** The clock form of the node, when the node itself reads the clock. */
export const clockFormOf = (expr: TsirExpr): string | undefined => (expr.k === "libCall" && expr.form !== null && CLOCK_FORMS.has(expr.form) ? expr.form : undefined)

/** The functions (by `v:` id) whose run can read the clock: a read in the body (lambdas included), or a function that
 * reads it called, or named as a value, there; closed over the program. */
export function clockReaders(modules: readonly TsirModule[]): ReadonlySet<string> {
  const readers = new Set<string>()
  const mentions = new Map<string, Set<string>>()
  for (const module of modules) {
    for (const fn of module.functions) {
      const named = new Set<string>()
      walkStmts(fn.body, {
        expr: (e) => {
          if (clockFormOf(e) !== undefined) readers.add(fn.id)
          else if (e.k === "call") named.add(e.callee)
          else if (e.k === "var") named.add(e.ref)
        },
      })
      mentions.set(fn.id, named)
    }
  }
  for (let changed = true; changed; ) {
    changed = false
    for (const [id, named] of mentions) {
      if (readers.has(id) || ![...named].some((n) => readers.has(n))) continue
      readers.add(id)
      changed = true
    }
  }
  return readers
}

/** Where a clock use sits in the declaration that holds it: `once` (evaluated at most once per activation), in a `loop`
 * (its condition, update or body: once per iteration), or `deferred` (in a function value or an Effect computation: once
 * per run of it, by whoever runs it). */
export type ClockPlace = "once" | "loop" | "deferred"

/** A use of the clock: a read, a call of a function that reads it, or such a function named as a value. */
export interface ClockUse {
  readonly k: "read" | "call" | "value"
  /** The read's form, or the function's id. */
  readonly target: string
  readonly span: SourceSpan
  readonly place: ClockPlace
}

/** Every clock use of a body or an expression, in source-walk order. A node held at two places is two uses. */
export function clockUses(root: TsirPart, readers: ReadonlySet<string>): readonly ClockUse[] {
  const out: ClockUse[] = []
  const part = (p: TsirPart, place: ClockPlace): void => {
    if (Array.isArray(p)) for (const s of p as readonly TsirStmt[]) stmt(s, place)
    else expr(p as TsirExpr, place)
  }
  // Inside a function value the count is its caller's, whatever loop it holds or sits in.
  const repeated = (place: ClockPlace): ClockPlace => (place === "deferred" ? place : "loop")
  const stmt = (s: TsirStmt, place: ClockPlace): void => {
    switch (s.k) {
      case "forOf":
        // The iterable is evaluated once, before the loop.
        part(s.iterable, place)
        part(s.body, repeated(place))
        return
      case "loop":
        part(s.init, place)
        if (s.cond !== null) part(s.cond, repeated(place))
        part(s.body, repeated(place))
        part(s.update, repeated(place))
        return
      case "genBlock":
        part(s.body, "deferred")
        return
      default:
        for (const p of stmtParts(s)) part(p, place)
    }
  }
  const expr = (e: TsirExpr, place: ClockPlace): void => {
    for (const p of exprParts(e)) part(p, e.k === "lambda" ? "deferred" : place)
    const form = clockFormOf(e)
    if (form !== undefined) out.push({ k: "read", target: form, span: e.span, place })
    else if (e.k === "call" && readers.has(e.callee)) out.push({ k: "call", target: e.callee, span: e.span, place })
    else if (e.k === "var" && readers.has(e.ref)) out.push({ k: "value", target: e.ref, span: e.span, place })
  }
  part(root, "once")
  return out
}

/** How a message names a use. */
function describeUse(use: ClockUse): string {
  if (use.k === "read") return use.target === "Date.now" ? "`Date.now()` reads the host clock" : "`new Date()` reads the host clock"
  return `\`${idName(use.target)}\`, which reads the host clock, is ${use.k === "call" ? "called" : "used as a function value"}`
}

/** Why a function's use of the clock has no position of its own (`null`: it has one): each read must be one fresh value,
 * and this place can run more than once in one activation, or is run by code that passes no clock. */
export function clockUseProblem(use: ClockUse): string | null {
  const why =
    use.k === "value"
      ? "whoever calls the value cannot give each call its own clock reads"
      : use.place === "loop"
        ? "in a loop: every iteration is a new read, and one place in the program names one read"
        : use.place === "deferred"
          ? "in a function value or an Effect computation: every run of it is a new read, and one place in the program names one read"
          : null
  return why === null ? null : `${describeUse(use)} ${use.k === "value" ? `(${why})` : why} (H-18, T-P6-60)`
}

/** Why a module constant's use of the clock is refused, wherever it sits: the module's load reads the clock once, at no
 * position of any function's reads, so the constant has no value. */
export const clockConstantProblem = (use: ClockUse): string => `${describeUse(use)} in the initialiser of a module constant: the load of the module reads it, so the constant has no value the model can name (H-18, T-P6-60)`
