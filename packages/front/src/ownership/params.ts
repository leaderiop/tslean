import type { DeclId, LocalId, TsirExpr, TsirFunction, TsirProgram, TsirStmt } from "@ts-lean/tsir"

/** Owned-parameter mutation: call-site uniqueness and the throw-path rule
 * (T-P3-05, spec 007 §4 R-UniqueParam and §8 R-ThrowPath).
 *
 * A function that mutates a parameter is accepted only when EVERY call
 * site passes a uniquely owned argument — a fresh allocation (an object or
 * array literal in the caller), or a local whose LAST use in the caller is
 * this call (ownership transfers at the last reference). Exported
 * functions with unknown callers are refused (TSL-E301) unless the
 * parameter is carried through a DECLARED owns-boundary (`//@ owns
 * <param>`, passed as an analysis option until the annotation scanner
 * lands at T-P3-08): the boundary is an ASSUMED contract, recorded for the
 * report.
 *
 * Throw-path rule: the callee must not throw after the first parameter
 * mutation — JavaScript keeps partial mutations on the throw path while
 * the backward `JsResult` would drop the updated state (review T5c). A
 * `throw` statement, or a call to a same-module function that throws,
 * positioned after the first mutation (span order), refuses the function
 * with TSL-E307.
 *
 * Known v0 frontier: callbacks mutating their parameters are refused
 * upstream by the pipeline's callback rules (T-P3-06); the aliasing case
 * is P8. */

export interface ParamOwnershipViolation {
  readonly decl: DeclId
  readonly code: "TSL-E301" | "TSL-E307"
  readonly message: string
}

export interface ParamOwnershipAssumption {
  readonly decl: DeclId
  readonly param: LocalId
  readonly note: string
}

export interface ParamOwnershipAnalysis {
  /** Functions accepted for the backward translation, with the mutated
   * parameters (in declaration order). */
  readonly backwardFns: ReadonlyMap<DeclId, readonly LocalId[]>
  /** Refusals: unknown callers (TSL-E301) and throw-after-mutation
   * (TSL-E307). */
  readonly violations: readonly ParamOwnershipViolation[]
  /** Reflected `//@ owns <param>` boundaries (ASSUMED contracts). */
  readonly assumedContracts: readonly ParamOwnershipAssumption[]
}

export interface ParamOwnershipOptions {
  /** Declared owns-boundaries per function: parameter names (the
   * source-level `//@ owns <param>` annotations). Wired by the annotation
   * scanner at T-P3-08; tests pass them directly. */
  readonly ownsParamNames?: ReadonlyMap<DeclId, readonly string[]>
}

interface CallSite {
  readonly caller: DeclId
  readonly callee: DeclId
  readonly args: readonly TsirExpr[]
  /** Span start of the call expression, for last-use ordering. */
  readonly spanStart: number
  /** `local@spanStart` keys of the argument references themselves — the
   * call site's own reads do not count against last-use. */
  readonly argRefs: Set<string>
}

/** Allocations in the caller: fresh values no other reference can reach. */
function isFreshAllocation(expr: TsirExpr): boolean {
  return expr.k === "object" || expr.k === "array" || expr.k === "spreadUpdate" || expr.k === "spreadMerge"
}

function nestedBlocks(statement: TsirStmt): readonly (readonly TsirStmt[])[] {
  if (statement.k === "if") return [statement.then, statement.else]
  if (statement.k === "loop" || statement.k === "forOf") return [statement.body]
  if (statement.k === "try") {
    return [statement.body, statement.handler ?? [], statement.finalizer ?? []]
  }
  if (statement.k === "switch") {
    return [...statement.cases.map((c) => c.body), statement.default ?? []]
  }
  if (statement.k === "genBlock") return [statement.body]
  return []
}

/** Every statement of the function in pre-order. */
function* allStatements(body: readonly TsirStmt[]): Generator<TsirStmt> {
  for (const statement of body) {
    yield statement
    for (const nested of nestedBlocks(statement)) yield* allStatements(nested)
  }
}

function collectCallSites(fn: TsirFunction, sites: CallSite[], localSpans: Map<LocalId, number[]>): void {
  const recordRef = (ref: string, start: number): void => {
    if (!ref.startsWith("l:")) return
    const list = localSpans.get(ref as LocalId) ?? []
    list.push(start)
    localSpans.set(ref as LocalId, list)
  }
  const walkExpr = (expr: TsirExpr): void => {
    const span = (expr as { readonly span?: { readonly start?: number } }).span
    const start = span?.start ?? Number.MAX_SAFE_INTEGER
    if (expr.k === "call" && String(expr.callee).startsWith("v:")) {
      const argRefs = new Set<string>()
      const scanArg = (arg: TsirExpr): void => {
        const argSpan = (arg as { readonly span?: { readonly start?: number } }).span
        const argStart = argSpan?.start ?? Number.MAX_SAFE_INTEGER
        if (arg.k === "var") {
          const ref = String(arg.ref)
          if (ref.startsWith("l:")) {
            argRefs.add(`${ref as LocalId}@${argStart}`)
            recordRef(ref, argStart)
          }
          return
        }
        for (const value of Object.values(arg)) {
          if (Array.isArray(value)) {
            for (const item of value) {
              if (item !== null && typeof item === "object" && "k" in item) scanArg(item as TsirExpr)
            }
          } else if (value !== null && typeof value === "object" && "k" in value) {
            scanArg(value as TsirExpr)
          }
        }
      }
      for (const arg of expr.args) scanArg(arg)
      sites.push({
        caller: fn.id,
        callee: expr.callee as DeclId,
        args: expr.args,
        spanStart: start,
        argRefs,
      })
    }
    if (expr.k === "var") recordRef(String(expr.ref), start)
    if (expr.k === "lambda") {
      for (const captured of expr.captures) recordRef(captured, start)
    }
    for (const value of Object.values(expr)) {
      if (Array.isArray(value)) {
        for (const item of value) {
          if (item !== null && typeof item === "object" && "k" in item) walkExpr(item as TsirExpr)
        }
      } else if (value !== null && typeof value === "object" && "k" in value) {
        walkExpr(value as TsirExpr)
      }
    }
  }

  for (const statement of allStatements(fn.body)) {
    if (statement.k === "assign") walkExpr(statement.value)
    else if (statement.k === "let" && statement.init !== null) walkExpr(statement.init)
    else if (statement.k === "expr") walkExpr(statement.expr)
    else if (statement.k === "return" && statement.value !== null) walkExpr(statement.value)
    else if (statement.k === "throw") walkExpr(statement.value)
    else if (statement.k === "forOf") walkExpr(statement.iterable)
  }
}

function spanStartOf(node: unknown): number {
  const span = (node as { readonly span?: { readonly start?: number } }).span
  return span?.start ?? Number.MAX_SAFE_INTEGER
}

/** The first span position where the function mutates ANY of its
 * parameters, and whether a throw (or a call to a same-module throwing
 * function) appears after it. */
function throwAfterMutation(
  fn: TsirFunction,
  mutatedParams: ReadonlySet<LocalId>,
  throwingCallees: ReadonlySet<string>,
): { readonly firstMutation: number | null; readonly throwsLater: boolean } {
  let firstMutation: number | null = null
  let throwsLater = false
  for (const statement of allStatements(fn.body)) {
    const start = spanStartOf(statement)
    if (statement.k === "assign") {
      let cursor: unknown = statement.target
      while (cursor !== null && typeof cursor === "object") {
        const view = cursor as { k?: string; local?: string; base?: unknown }
        if (view.k === "local") {
          const local = view.local as LocalId
          if (mutatedParams.has(local) && (firstMutation === null || start < firstMutation)) {
            firstMutation = start
          }
          break
        }
        if (view.k === "field" || view.k === "index") {
          cursor = view.base
          continue
        }
        break
      }
    }
    if (statement.k === "throw" && firstMutation !== null && start >= firstMutation) {
      throwsLater = true
    }
    if (statement.k === "expr" && firstMutation !== null) {
      const expr = statement.expr
      const isCall = expr.k === "call" || expr.k === "extCall" || expr.k === "libCall"
      if (isCall && spanStartOf(expr) >= firstMutation) {
        const name =
          expr.k === "call"
            ? String(expr.callee).replace(/^v:[^#]*#/, "")
            : expr.k === "extCall"
              ? String(expr.ext)
              : String(expr.model)
        if (throwingCallees.has(name)) throwsLater = true
      }
    }
  }
  return { firstMutation, throwsLater }
}

/** Analyze the whole program. Pure and order-stable. */
export function analyzeParamOwnership(
  program: TsirProgram,
  options: ParamOwnershipOptions = {},
): ParamOwnershipAnalysis {
  const functions = program.modules.flatMap((m) => m.functions)
  const byId = new Map<DeclId, TsirFunction>()
  for (const fn of functions) byId.set(fn.id, fn)

  // Same-module throwing functions (for the throw-path rule).
  const throwingCallees = new Set<string>()
  for (const fn of functions) {
    if (fn.throws !== null || fn.effects.throws) throwingCallees.add(fn.name)
  }

  // Call sites of every function, across all modules (uniqueness is a
  // whole-program question).
  const callSites = new Map<DeclId, CallSite[]>()
  const localSpansByCaller = new Map<DeclId, Map<LocalId, number[]>>()
  for (const fn of functions) {
    const sites: CallSite[] = []
    const spans = new Map<LocalId, number[]>()
    collectCallSites(fn, sites, spans)
    localSpansByCaller.set(fn.id, spans)
    for (const site of sites) {
      const list = callSites.get(site.callee) ?? []
      list.push(site)
      callSites.set(site.callee, list)
    }
  }

  const backwardFns = new Map<DeclId, LocalId[]>()
  const violations: ParamOwnershipViolation[] = []
  const assumedContracts: ParamOwnershipAssumption[] = []

  for (const fn of functions) {
    const mutated = fn.effects.mutatesParams.filter((p) =>
      fn.params.some((param) => param.id === p),
    )
    if (mutated.length === 0) continue

    // Throw-path rule first: independent of callers.
    if (throwAfterMutation(fn, new Set(mutated), throwingCallees).throwsLater) {
      violations.push({
        decl: fn.id,
        code: "TSL-E307",
        message: `${fn.name} throws after mutating a parameter — JS keeps partial mutations on the throw path, the backward function cannot carry them (spec 007 R-ThrowPath)`,
      })
      continue
    }

    const ownsNames = options.ownsParamNames?.get(fn.id) ?? []
    const owns = new Set<LocalId>()
    for (const name of ownsNames) {
      const param = fn.params.find((p) => p.name === name)
      if (param !== undefined) owns.add(param.id)
    }

    const sites = callSites.get(fn.id) ?? []
    if (fn.exported && sites.length === 0) {
      // Unknown callers: every mutated parameter needs a declared
      // boundary, or the function is refused.
      const unowned = mutated.filter((p) => !owns.has(p))
      if (unowned.length > 0) {
        violations.push({
          decl: fn.id,
          code: "TSL-E301",
          message: `${fn.name} is exported with unknown callers and mutates ${unowned.join(", ")} — every call site must pass a uniquely owned argument, or declare the boundary (spec 007 R-UniqueParam)`,
        })
        continue
      }
    }

    let accepted = true
    for (const site of sites) {
      const spans = localSpansByCaller.get(site.caller)
      const paramDecls = byId.get(fn.id)?.params ?? []
      for (const param of fn.params) {
        if (!mutated.includes(param.id)) continue
        if (owns.has(param.id)) {
          assumedContracts.push({
            decl: fn.id,
            param: param.id,
            note: `${fn.name}'s mutation of ${param.id} accepted through the declared owns boundary (ASSUMED contract; spec 007 R-UniqueParam)`,
          })
          continue
        }
        const arg = site.args[paramDecls.indexOf(param)]
        if (arg === undefined) {
          accepted = false
          violations.push({
            decl: fn.id,
            code: "TSL-E301",
            message: `call site in ${site.caller} passes no argument for mutated parameter ${param.id}`,
          })
          continue
        }
        if (isFreshAllocation(arg)) continue
        // Last use: the argument local's final reference in the caller is
        // this call's argument position.
        if (arg.k === "var") {
          const ref = String(arg.ref)
          if (ref.startsWith("l:")) {
            const local = ref as LocalId
            const occurrences = spans?.get(local) ?? []
            const lastOther = occurrences.filter(
              (pos) => pos !== site.spanStart && !site.argRefs.has(`${local}@${pos}`),
            )
            if (occurrences.length > 0 && site.spanStart >= Math.max(...lastOther, -1)) continue
          }
        }
        accepted = false
        violations.push({
          decl: fn.id,
          code: "TSL-E301",
          message: `call site in ${site.caller} passes a non-owned argument for mutated parameter ${param.id} — only fresh allocations and last uses carry ownership (spec 007 R-UniqueParam)`,
        })
      }
    }

    if (accepted) backwardFns.set(fn.id, mutated)
  }

  return { backwardFns, violations, assumedContracts }
}
