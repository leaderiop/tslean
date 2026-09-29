import type { DeclId, LocalId, ObjectSource, TsirExpr, TsirFunction, TsirProgram, TsirStmt } from "@ts-lean/tsir"
import { stmtParts, walkStmts } from "../tsir-walk.ts"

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
 * bases, a conditional or logical choice between exact values, a direct alias
 * of an exact local, or a call to a same-program function whose every return
 * is exact — a greatest fixpoint, T-P3-08). Parameters are NOT exact by
 * default — structural typing lets a subtype with extra fields flow into
 * the supertype-typed parameter (review T4), and a spread copies only OWN
 * enumerable properties, so an inherited declared field vanishes (Node:
 * `{ ...Object.create({ effect: "Deny" }) }.effect` is `undefined`).
 * Field/index reads, module constants and external / library call results
 * are unknown origins (depth-sensitive exactness is P5-07's schema-validated
 * lane).
 *
 * The finding is about the reflected VALUE (T-P3-08): the T-P3-04 version
 * blamed the locals mentioned inside the value's expression, which refused
 * `{ ...fieldsKey(options?.fields) }` (a call that returns only literals) and
 * accepted `{ ...SHARED }` / `Object.keys(pick())` (no local at all). */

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
  /** Same-program functions whose every return value is exact (T-P3-08): a
   * call to one is an exact origin. The greatest fixpoint, so a recursive
   * path does not make a result exact by itself (a value is only ever
   * returned through a finite chain that ends at a literal). Sorted. */
  readonly exactResults: readonly DeclId[]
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

/** Every `spread` value of a `spreadMerge`, through the branches of its `when`s. */
function spreadValues(sources: ReadonlyArray<ObjectSource>): TsirExpr[] {
  return sources.flatMap((source): TsirExpr[] =>
    source.k === "spread" ? [source.value] : source.k === "when" ? [...spreadValues(source.then), ...spreadValues(source.else)] : [],
  )
}

/** The value a reflective call reflects over: the receiver the lowering keeps
 * on a `libCall`, otherwise the first argument (`Object.keys(p)`,
 * `JSON.stringify(v, replacer, space)`: the later arguments are not reflected). */
function reflectedValue(expr: Extract<TsirExpr, { k: "libCall" | "extCall" }>): TsirExpr | undefined {
  const receiver = (expr as { readonly receiver?: TsirExpr | null }).receiver ?? null
  return receiver ?? expr.args[0]
}

/** Human description of a reflected value for the finding: the finding names
 * the VALUE (T-P3-08), not the locals mentioned inside its expression. */
function describeValue(expr: TsirExpr): string {
  switch (expr.k) {
    case "var":
      return String(expr.ref)
    case "call":
      return `the result of ${String(expr.callee)}`
    case "extCall":
      return `the result of ${expr.ext}`
    case "libCall":
      return `the result of ${expr.model}`
    case "field":
      return `the field read .${expr.name}`
    case "index":
      return "an element read"
    default:
      return `a ${expr.k} expression`
  }
}

/** The `return` values of a function body, lambdas excluded (a lambda's
 * return belongs to the lambda). */
function returnValues(body: readonly TsirStmt[], out: TsirExpr[]): void {
  for (const statement of body) {
    if (statement.k === "return") {
      if (statement.value !== null) out.push(statement.value)
      continue
    }
    for (const part of stmtParts(statement)) if (Array.isArray(part)) returnValues(part as readonly TsirStmt[], out)
  }
}

interface Classification {
  readonly exact: ReadonlySet<LocalId>
  readonly order: readonly LocalId[]
}

/** Whether `expr` evaluates to an exact value: an allocation in verified code
 * (object or array literal), a spread construction over exact values, a
 * conditional / logical choice between exact values, an exact local, or the
 * result of a same-program function in `exactFns`. A parameter, a field or
 * index read, a module constant, a cast, and every external or library call
 * are unknown origins. */
/** A set view: only membership is asked. */
interface Members<T> {
  readonly has: (value: T) => boolean
}

function originExact(expr: TsirExpr, exactLocals: Members<LocalId>, exactFns: Members<string>): boolean {
  switch (expr.k) {
    case "object":
    case "array":
      return true
    case "spreadUpdate":
      return originExact(expr.base, exactLocals, exactFns)
    case "spreadMerge":
      return spreadValues(expr.sources).every((value) => originExact(value, exactLocals, exactFns))
    case "cond":
      return originExact(expr.then, exactLocals, exactFns) && originExact(expr.else, exactLocals, exactFns)
    case "logic":
      return originExact(expr.l, exactLocals, exactFns) && originExact(expr.r, exactLocals, exactFns)
    case "var": {
      const ref = String(expr.ref)
      return ref.startsWith("l:") && exactLocals.has(ref as LocalId)
    }
    case "call":
      return exactFns.has(String(expr.callee))
    default:
      return false
  }
}

/** Classify the locals of one function: a local is exact when every reaching
 * definition binds an exact value (flow-insensitive: any non-exact definition
 * anywhere taints it everywhere). */
function classifyLocals(fn: TsirFunction, exactFns: ReadonlySet<string>): Classification {
  const exact = new Set<LocalId>()
  const inexact = new Set<LocalId>()
  const order: LocalId[] = []
  const view: Members<LocalId> = { has: (l) => exact.has(l) && !inexact.has(l) }
  walkStmts(fn.body, {
    stmt: (statement) => {
      if (statement.k === "let") {
        if (statement.init === null) return
        if (!order.includes(statement.id)) order.push(statement.id)
        if (originExact(statement.init, view, exactFns)) exact.add(statement.id)
        else inexact.add(statement.id)
        return
      }
      if (statement.k === "assign" && statement.target.k === "local") {
        // A rebinding of a bare local: its origin decides exactness.
        const local = statement.target.local
        if (originExact(statement.value, view, exactFns)) exact.add(local)
        else inexact.add(local)
      }
    },
  })
  return { exact: new Set(order.filter((l) => exact.has(l) && !inexact.has(l))), order }
}

/** The greatest fixpoint of "every return value is exact" over the program's
 * functions: start from all, drop a function with a non-exact return until
 * nothing changes. Sound because a returned value is built by a finite chain
 * of returns that ends at a non-call expression. */
function exactResultFunctions(functions: readonly TsirFunction[]): Set<string> {
  const exactFns = new Set<string>(functions.map((fn) => fn.id))
  for (let changed = true; changed; ) {
    changed = false
    for (const fn of functions) {
      if (!exactFns.has(fn.id)) continue
      const { exact } = classifyLocals(fn, exactFns)
      const returns: TsirExpr[] = []
      returnValues(fn.body, returns)
      if (!returns.every((value) => originExact(value, exact, exactFns))) {
        exactFns.delete(fn.id)
        changed = true
      }
    }
  }
  return exactFns
}

/** Analyze every function of the program. Pure and order-stable. */
export function analyzeExactness(
  program: TsirProgram,
  options: ExactnessOptions = {},
): ExactnessAnalysis {
  const exactLocalsByFn = new Map<DeclId, LocalId[]>()
  const violations: ExactnessViolation[] = []
  const assumptions: ExactnessAssumption[] = []
  const functions = program.modules.flatMap((m) => m.functions)
  const exactFns = exactResultFunctions(functions)

  for (const fn of functions) {
    const paramsByName = new Map(fn.params.map((p) => [p.name, p.id] as const))
    const declaredExact = new Set<LocalId>()
    for (const name of options.exactParamNames?.get(fn.id) ?? []) {
      const id = paramsByName.get(name)
      if (id !== undefined) declaredExact.add(id)
    }
    const { exact } = classifyLocals(fn, exactFns)

    const check = (value: TsirExpr, what: string): void => {
      if (originExact(value, exact, exactFns)) return
      if (value.k === "var" && declaredExact.has(String(value.ref) as LocalId)) {
        assumptions.push({
          decl: fn.id,
          param: String(value.ref) as LocalId,
          note: `${what} on ${String(value.ref)} accepted through the declared exact boundary (ASSUMED exact; spec 007 §6)`,
        })
        return
      }
      violations.push({
        decl: fn.id,
        code: "TSL-E305",
        message: `${what} on ${describeValue(value)}, whose runtime key set is not provably the static type (spec 007 R-Exact)`,
      })
    }

    // One total walk: every reflective call and every spread construction,
    // in every position (T-P0-38).
    walkStmts(fn.body, {
      expr: (expr) => {
        if ((expr.k === "libCall" || expr.k === "extCall") && reflectionOf(expr)) {
          const value = reflectedValue(expr)
          if (value !== undefined) check(value, "reflective operation")
        }
        if (expr.k === "spreadUpdate") check(expr.base, "spread construction")
        if (expr.k === "spreadMerge") for (const value of spreadValues(expr.sources)) check(value, "spread construction")
      },
    })
    exactLocalsByFn.set(fn.id, [...exact])
  }

  return { exactLocalsByFn, exactResults: [...exactFns].sort() as DeclId[], violations, assumptions }
}
