import type { DeclId, LocalId, ObjectSource, TsirExpr, TsirProgram, TsirStmt } from "@ts-lean/tsir"
import { walkExpr as walkTsirExpr, walkStmts } from "../tsir-walk.ts"

/** Exactness analysis for reflective operations (T-P3-04, spec 007 §6).
 *
 * R-Exact: `Object.keys`/`values`/`entries`, object spread, and
 * `JSON.stringify` are accepted only on values whose runtime key set
 * provably equals the static type — values created by an object literal in
 * verified code, or spread-constructions over such values (the spread is
 * itself reflective over the base's runtime keys, so a spread base must be
 * exact too). Otherwise the operation is refused with TSL-E305, unless the
 * root is carried through a DECLARED exact boundary (`//@ exact <param>`):
 * the boundary is an ASSUMED exactness, recorded in the result for the
 * report — never silently widened.
 *
 * The origin rule is flow-insensitive: a local is exact when EVERY reaching
 * definition binds an exact value (an object literal, a spread over exact
 * bases, or a direct alias of an exact local). Parameters are NOT exact by
 * default — structural typing lets a subtype with extra fields flow into
 * the supertype-typed parameter (review T4). Field/index reads and call
 * results are unknown origins (v0; depth-sensitive exactness is P5-07's
 * schema-validated lane). */

export interface ExactnessViolation {
  readonly decl: DeclId
  readonly code: "TSL-E305"
  readonly message: string
}

export interface ExactnessAssumption {
  readonly decl: DeclId
  /** The parameter carried through the declared exact boundary. */
  readonly param: LocalId
  readonly note: string
}

export interface ExactnessAnalysis {
  /** Locals classified exact per function (deterministic order). */
  readonly exactLocalsByFn: ReadonlyMap<DeclId, readonly LocalId[]>
  /** Reflective operations on unknown origins. */
  readonly violations: readonly ExactnessViolation[]
  /** Reflective operations accepted through a declared `//@ exact`
   * boundary; each is an ASSUMED exactness for the report. */
  readonly assumptions: readonly ExactnessAssumption[]
}

export interface ExactnessOptions {
  /** Declared exact boundaries per function: parameter names (the
   * source-level names of the `//@ exact <param>` annotations). Wired by
   * the annotation scanner at T-P3-08; tests pass them directly. */
  readonly exactParamNames?: ReadonlyMap<DeclId, readonly string[]>
}

const REFLECTIVE_OBJECT_METHODS: ReadonlySet<string> = new Set(["keys", "values", "entries"])

/** Whether an expression is a reflective operation over the value it
 * names. `Object.keys(p)` lowers to a registered libCall (receiver
 * preserved); `JSON.stringify` and `Object.values` are unregistered and
 * surface as ext calls — the ext id is what the analysis can see. */
function reflectionOf(expr: TsirExpr): boolean {
  if (expr.k === "libCall") {
    if (!expr.model.startsWith("lib:es/Object#")) return false
    const last = expr.model.slice(expr.model.lastIndexOf("#") + 1)
    return REFLECTIVE_OBJECT_METHODS.has(last)
  }
  if (expr.k === "extCall") {
    // The v0 ext ids separate the owner from the method with either `#`
    // (`x:es/ObjectConstructor#keys`, `x:es/JSON#stringify`) or a dotted
    // prototype path — take the segment after whichever comes last.
    const cut = Math.max(expr.ext.lastIndexOf("#"), expr.ext.lastIndexOf("."))
    const last = expr.ext.slice(cut + 1)
    if (!(REFLECTIVE_OBJECT_METHODS.has(last) || last === "stringify")) return false
    return expr.ext.includes("Object") || expr.ext.includes("JSON")
  }
  return false
}

const isObjectLiteralOrigin = (expr: TsirExpr): boolean => expr.k === "object"

/** Local ids referenced anywhere inside the expression (total walk: object
 * fields, conditions and lambda bodies included). */
function referencedLocals(root: TsirExpr, into: Set<LocalId>): void {
  walkTsirExpr(root, {
    expr: (expr) => {
      if (expr.k !== "var") return
      const ref = String(expr.ref)
      if (ref.startsWith("l:")) into.add(ref as LocalId)
    },
  })
}

/** Every `spread` value of a `spreadMerge`, through the branches of its `when`s. */
function spreadValues(sources: ReadonlyArray<ObjectSource>): TsirExpr[] {
  return sources.flatMap((source): TsirExpr[] =>
    source.k === "spread" ? [source.value] : source.k === "when" ? [...spreadValues(source.then), ...spreadValues(source.else)] : [],
  )
}

/** Analyze every function of the program. Pure and order-stable. */
export function analyzeExactness(
  program: TsirProgram,
  options: ExactnessOptions = {},
): ExactnessAnalysis {
  const exactLocalsByFn = new Map<DeclId, LocalId[]>()
  const violations: ExactnessViolation[] = []
  const assumptions: ExactnessAssumption[] = []

  for (const module of program.modules) {
    for (const fn of module.functions) {
      const paramsByName = new Map(fn.params.map((p) => [p.name, p.id] as const))
      const declaredExactNames = options.exactParamNames?.get(fn.id) ?? []
      const declaredExact = new Set<LocalId>()
      for (const name of declaredExactNames) {
        const id = paramsByName.get(name)
        if (id !== undefined) declaredExact.add(id)
      }

      // A local is exact when every reaching definition binds an exact
      // value. Flow-insensitive: any non-exact assignment anywhere makes
      // the local unknown-origin everywhere.
      const exact = new Set<LocalId>()
      const inexact = new Set<LocalId>()
      const reflectOverUnknown: LocalId[] = []

      const originExact = (expr: TsirExpr): boolean => {
        // Allocations in verified code are exact by construction.
        if (isObjectLiteralOrigin(expr) || expr.k === "array") return true
        // A spread construction is exact exactly when its base is.
        if (expr.k === "spreadUpdate") return originExact(expr.base)
        if (expr.k === "spreadMerge") return spreadValues(expr.sources).every(originExact)
        // A direct alias carries the origin; anything else (a call
        // result, a field or index read) is an unknown origin.
        if (expr.k === "var") {
          const ref = String(expr.ref)
          if (!ref.startsWith("l:")) return false
          const local = ref as LocalId
          if (inexact.has(local)) return false
          return exact.has(local)
        }
        return false
      }

      const checkReflectiveArg = (expr: TsirExpr): void => {
        const refs = new Set<LocalId>()
        referencedLocals(expr, refs)
        for (const ref of refs) {
          if (inexact.has(ref) || (!exact.has(ref) && !declaredExact.has(ref))) {
            reflectOverUnknown.push(ref)
          } else if (declaredExact.has(ref) && !exact.has(ref)) {
            assumptions.push({
              decl: fn.id,
              param: ref,
              note: `reflective operation on ${ref} accepted through the declared exact boundary (ASSUMED exact; spec 007 §6)`,
            })
          }
        }
      }

      const checkExpr = (expr: TsirExpr): void => {
        if (reflectionOf(expr)) {
          if (expr.k === "libCall" || expr.k === "extCall") {
            // The reflected value is the receiver (preserved on
            // libCalls) or the first local-bearing argument.
            const receiver = (expr as { receiver?: TsirExpr | null }).receiver ?? null
            if (receiver !== null) checkReflectiveArg(receiver)
            for (const arg of expr.args) checkReflectiveArg(arg)
          }
        }
        if (expr.k === "spreadUpdate" || expr.k === "spreadMerge") {
          // The pitfall: object spread construction reflects over each
          // source's runtime keys.
          const bases = expr.k === "spreadUpdate" ? [expr.base] : spreadValues(expr.sources)
          for (const base of bases) {
            if (originExact(base) === true) continue
            const refs = new Set<LocalId>()
            referencedLocals(base, refs)
            for (const ref of refs) {
              if (!exact.has(ref) && !declaredExact.has(ref)) {
                reflectOverUnknown.push(ref)
              } else if (declaredExact.has(ref) && !exact.has(ref)) {
                assumptions.push({
                  decl: fn.id,
                  param: ref,
                  note: `spread construction over ${ref} accepted through the declared exact boundary (ASSUMED exact; spec 007 §6)`,
                })
              }
            }
          }
        }
      }

      // One total walk: a statement is announced before its expressions, in
      // source order, so a `let` is classified before its later uses.
      walkStmts(fn.body, {
        stmt: (statement) => {
          if (statement.k === "let") {
            if (statement.init === null) return
            if (originExact(statement.init)) exact.add(statement.id)
            else inexact.add(statement.id)
            return
          }
          if (statement.k === "assign" && statement.target.k === "local") {
            // A rebinding of a bare local: its origin decides exactness.
            if (originExact(statement.value)) exact.add(statement.target.local)
            else inexact.add(statement.target.local)
          }
        },
        expr: checkExpr,
      })

      for (const ref of reflectOverUnknown) {
        violations.push({
          decl: fn.id,
          code: "TSL-E305",
          message: `reflective operation on ${ref} whose runtime key set is not provably the static type (spec 007 R-Exact)`,
        })
      }
      exactLocalsByFn.set(
        fn.id,
        [...exact].filter((l) => !inexact.has(l)),
      )
    }
  }

  return { exactLocalsByFn, violations, assumptions }
}
