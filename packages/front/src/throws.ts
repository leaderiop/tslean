import type { DeclId, ExternalId, TsirExternal, TsirFunction, TsirProgram, TsirStmt, TsirExpr, TsirType } from "@ts-lean/tsir"
import type { DiagnosticCode } from "./diagnostics.ts"
import type { LibraryRegistry } from "./registry/index.ts"

/** Thrown-type analysis and catch policy (T-P0-18, review D-7).
 *
 * Every TsirFunction's `throws` becomes the union of thrown value types:
 * types thrown by the body's `throw` statements, types thrown by callees
 * (call-graph fixpoint), `unknown` for opaque external callees, and the
 * named built-in errors recorded on registry entries (`reduce` on empty →
 * TypeError). A `catch` over a thrown union that includes the unknown is a
 * trust point on an untyped value: it is refused (TSL-E239). The D-7
 * rethrow-only escape is unrepresentable in v0 — the catch binding is
 * unknown-typed, so even `throw e` refuses at value level (TSL-E101) — and
 * therefore the only accepted catches are over KNOWN unions, where the
 * handler never needs the binding. A function whose body throws several
 * DISTINCT types is refused in v0 (TSL-E240) — the schema's TsirType has no
 * union variant, and monomorphizing throw sums is T-P2-06's job. */

export interface ThrownAnalysis {
  /** DeclId → distinct thrown types (first-seen order, structurally
   * deduplicated). */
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

function nestedBlocks(statement: TsirStmt): readonly TsirStmt[] {
  const out: TsirStmt[] = []
  if (statement.k === "if") {
    out.push(...statement.then, ...statement.else)
  } else if (statement.k === "loop" || statement.k === "forOf") {
    out.push(...statement.body)
  } else if (statement.k === "try") {
    out.push(...statement.body)
    if (statement.handler !== null) out.push(...statement.handler)
    if (statement.finalizer !== null) out.push(...statement.finalizer)
  } else if (statement.k === "switch") {
    for (const c of statement.cases) out.push(...c.body)
    if (statement.default !== null) out.push(...statement.default)
  }
  return out
}

/** Direct facts collected from one function's lowered body. */
interface DirectFacts {
  readonly thrown: TsirType[]
  readonly callees: string[]
  readonly callsExternal: boolean
  readonly libThrows: string[]
}

function collectDirect(fn: TsirFunction, registry: LibraryRegistry): DirectFacts {
  const thrown: TsirType[] = []
  const callees: string[] = []
  let callsExternal = false
  const libThrows: string[] = []
  const seenExpr = new Set<TsirExpr>()
  const seenLambdaNodes = new Set<unknown>()

  const onExpr = (expr: TsirExpr): void => {
    // A block-bodied lambda's statements run when the function calls the
    // lambda (a `map`/`reduce` callback): a `throw` in them propagates out of
    // the function, and so do the calls and externals in them (T-P0-30). They
    // are walked completely (`walkLambdaBody`); the rest of the body keeps the
    // walk of T-P0-18. A lambda that is never called over-approximates.
    if (expr.k === "lambda" && Array.isArray(expr.body)) walkLambdaBody(expr.body)
    if (expr.k === "call" && typeof expr.callee === "string") callees.push(expr.callee)
    if (expr.k === "extCall") callsExternal = true
    if (expr.k === "libCall") {
      libThrows.push(expr.model)
      const entry = registry.get(expr.model)
      if (entry?.throws !== undefined) mergeThrown(thrown, [{ k: "opaque", origin: { k: "lib", name: `es/${entry.throws}` } }])
    }
  }

  const onStatement = (statement: TsirStmt): void => {
    if (statement.k === "throw") mergeThrown(thrown, [statement.value.type])
    if (statement.k === "expr") {
      walkExprInto(statement.expr, onExpr, seenExpr)
      return
    }
    if (statement.k === "return" && statement.value !== null) {
      walkExprInto(statement.value, onExpr, seenExpr)
      return
    }
    if (statement.k === "let" && statement.init !== null) {
      walkExprInto(statement.init, onExpr, seenExpr)
      return
    }
    for (const nested of nestedBlocks(statement)) onStatement(nested)
  }

  // Every node under a lambda's statement body, tagged or not (a `switch`
  // case is an untagged record holding statements): `throw` statements feed the
  // thrown types, the other kinds go through `onExpr`.
  const walkLambdaBody = (body: readonly TsirStmt[]): void => {
    const walk = (value: unknown): void => {
      if (value === null || typeof value !== "object" || seenLambdaNodes.has(value)) return
      seenLambdaNodes.add(value)
      if (Array.isArray(value)) return value.forEach(walk)
      const node = value as Record<string, unknown>
      if (node["k"] === "throw") mergeThrown(thrown, [(node["value"] as TsirExpr).type])
      if (node["k"] === "call" || node["k"] === "extCall" || node["k"] === "libCall" || node["k"] === "lambda") onExpr(node as unknown as TsirExpr)
      for (const key of Object.keys(node)) walk(node[key])
    }
    walk(body)
  }

  const walkExprInto = (expr: TsirExpr, visit: (e: TsirExpr) => void, seen: Set<TsirExpr>): void => {
    if (seen.has(expr)) return
    seen.add(expr)
    visit(expr)
    for (const value of Object.values(expr)) {
      if (Array.isArray(value)) {
        for (const item of value) {
          if (item !== null && typeof item === "object" && "k" in item) walkExprInto(item as TsirExpr, visit, seen)
        }
      } else if (value !== null && typeof value === "object" && "k" in value) {
        walkExprInto(value as TsirExpr, visit, seen)
      }
    }
  }

  for (const statement of fn.body) onStatement(statement)
  if (callsExternal) mergeThrown(thrown, [UNKNOWN_THROWN])
  return { thrown, callees, callsExternal, libThrows }
}

/** Thrown-type fixpoint over the program's functions. */
export function analyzeThrownTypes(
  program: TsirProgram,
  registry: LibraryRegistry,
): ThrownAnalysis {
  const functions = program.modules.flatMap((m) => m.functions)
  const thrownByFn = new Map<DeclId, TsirType[]>()
  const calleesByFn = new Map<string, readonly string[]>()
  const externalByFn = new Map<DeclId, boolean>()
  const violations: ThrownViolation[] = []

  for (const fn of functions) {
    const direct = collectDirect(fn, registry)
    thrownByFn.set(fn.id, direct.thrown)
    calleesByFn.set(fn.id, direct.callees)
    externalByFn.set(fn.id, direct.callsExternal)
  }

  // Fixpoint: merge callee sets into callers until stable.
  let changed = true
  let guard = 0
  while (changed && guard < 100) {
    changed = false
    guard += 1
    for (const [callerId, callees] of calleesByFn as ReadonlyMap<DeclId, readonly DeclId[]>) {
      const callerThrown = thrownByFn.get(callerId)
      if (callerThrown === undefined) continue
      for (const callee of callees) {
        const calleeThrown = thrownByFn.get(callee)
        if (calleeThrown !== undefined && mergeThrown(callerThrown, calleeThrown)) changed = true
      }
    }
  }
  void changed
  void guard

  // Catch policy: a catch in a function whose thrown union includes the
  // unknown (opaque external or registry-thrown unknown) is refused.
  for (const fn of functions) {
    const thrown = thrownByFn.get(fn.id) ?? []
    const hasUnknown = thrown.some((t) => typeKey(t) === typeKey(UNKNOWN_THROWN))
    if (!hasUnknown) continue
    for (const statement of fn.body) {
      checkCatchPolicy(statement, fn.id, violations)
    }
    // A `try` in a block-bodied lambda is a catch like any other (T-P0-30).
    if (violations.every((v) => v.decl !== fn.id) && tryInLambda(fn.body)) {
      violations.push({
        decl: fn.id,
        code: "TSL-E239",
        message: `catch over an unknown-thrown union in ${fn.id} — catch is only accepted when every thrown type is known`,
      })
    }
  }

  return { thrownByFn, violations }
}

function checkCatchPolicy(statement: TsirStmt, fnId: DeclId, violations: ThrownViolation[]): void {
  if (statement.k !== "try") return
  violations.push({
    decl: fnId,
    code: "TSL-E239",
    message: `catch over an unknown-thrown union in ${fnId} — catch is only accepted when every thrown type is known`,
  })
}

/** Whether a `try` statement sits inside the statement body of a lambda
 * anywhere under `value`. */
function tryInLambda(value: unknown, inLambda = false): boolean {
  if (value === null || typeof value !== "object") return false
  if (Array.isArray(value)) return value.some((item) => tryInLambda(item, inLambda))
  const node = value as Record<string, unknown>
  if (inLambda && node["k"] === "try") return true
  const entering = inLambda || (node["k"] === "lambda" && Array.isArray(node["body"]))
  return Object.values(node).some((child) => tryInLambda(child, entering))
}

/** Apply the analyzed thrown unions to each function's `throws` field.
 * Returns the declarations that must be REFUSED: functions throwing several
 * distinct types (TSL-E240) and functions violating the catch policy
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
      if (thrown.length > 1) {
        refused.push({
          decl: fn.id,
          code: "TSL-E240",
          message: `${fn.name} throws ${thrown.length} distinct types — v0 requires a single thrown type (monomorphized throw sums land with T-P2-06)`,
        })
        continue
      }
      ;(fn as unknown as { throws: TsirType | null }).throws = thrown[0] ?? null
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
