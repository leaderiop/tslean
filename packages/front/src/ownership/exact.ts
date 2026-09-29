import { toCanonicalJson } from "@ts-lean/tsir"
import type { DeclId, LocalId, ObjectSource, TsirExpr, TsirFunction, TsirProgram, TsirStmt, TsirType } from "@ts-lean/tsir"
import { isFreshTemporary } from "../lower/receiver-mutation.ts"
import { mutatingCallOf } from "../mutating-members.ts"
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

/** `Object` statics that read the own enumerable (or all own) keys of the
 * value they are given: the first argument, or the receiver a `libCall` keeps. */
const OWN_KEY_READERS: ReadonlySet<string> = new Set(["keys", "values", "entries", "getOwnPropertyNames", "getOwnPropertyDescriptors"])

/** One reflective read: the value read, and whether the read descends into
 * nested values (`JSON.stringify` serializes every nested own key). */
interface ReflectiveRead {
  readonly value: TsirExpr
  readonly deep: boolean
}

/** The reflective reads a call performs. `Object.keys(p)` lowers to a
 * registered libCall (receiver preserved); `JSON.stringify`, `Object.values`
 * and `Object.assign` surface as ext calls — the ext id is what the analysis
 * can see. The owner test is loose on purpose (`…Object…`, `…JSON…`): a false
 * match refuses more, never less. `Object.assign(target, …sources)` copies each
 * SOURCE's own enumerable keys (T-P3-08); its target is a write (TSL-E313). */
function reflectiveReads(expr: TsirExpr): readonly ReflectiveRead[] {
  if (expr.k !== "libCall" && expr.k !== "extCall") return []
  const id = expr.k === "libCall" ? expr.model : expr.ext
  // The v0 ids separate the owner from the member with either `#`
  // (`x:es/ObjectConstructor#keys`, `x:es/JSON#stringify`) or a dotted
  // prototype path — take the segment after whichever comes last.
  const member = id.slice(Math.max(id.lastIndexOf("#"), id.lastIndexOf(".")) + 1)
  const owner = id.slice(0, Math.max(id.lastIndexOf("#"), id.lastIndexOf(".")))
  if (owner.includes("Object")) {
    if (OWN_KEY_READERS.has(member)) {
      const value = reflectedValue(expr)
      return value === undefined ? [] : [{ value, deep: false }]
    }
    if (member === "assign") return expr.args.slice(1).map((value) => ({ value, deep: false }))
  }
  if (owner.includes("JSON") && member === "stringify") {
    const value = expr.args[0] ?? reflectedValue(expr)
    return value === undefined ? [] : [{ value, deep: true }]
  }
  return []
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

/** A set view: only membership is asked. */
interface Members<T> {
  readonly has: (value: T) => boolean
}

const PRIMITIVE_KINDS: ReadonlySet<string> = new Set(["num", "bigint", "str", "bool", "undef", "null", "void", "lit"])

/** A value of this type has no own keys to reflect over: a primitive, or an
 * optional primitive. */
function isPrimitiveType(type: TsirType | undefined): boolean {
  if (type === undefined) return false
  if (PRIMITIVE_KINDS.has(type.k)) return true
  return type.k === "option" && isPrimitiveType(type.some)
}

const typeOf = (expr: TsirExpr): TsirType | undefined => (expr as { readonly type?: TsirType }).type

/** Same static type (canonical encoding). A value that is not a fresh literal
 * and flows into a place declared at another type may carry keys that type
 * does not name (`const narrow: Point = wide`, `wide = { x, y, z }`; T-P3-08):
 * a fresh literal is exempt, TypeScript's excess-property check rejects the
 * extra key there. */
function sameType(a: TsirType | undefined, b: TsirType | undefined): boolean {
  return a !== undefined && b !== undefined && toCanonicalJson(a) === toCanonicalJson(b)
}

/** What a flow check knows: the exact locals / functions for the shallow
 * reading (own keys of the value itself) or the deep one (own keys of every
 * nested value, `JSON.stringify`). */
interface Exactness {
  readonly locals: Members<LocalId>
  readonly fns: Members<string>
  readonly deep: boolean
}

/** Whether `expr` evaluates to an exact value when it flows into a place of
 * type `target` (`undefined`: the value's own type, no widening).
 *
 * Shallow: an allocation in verified code (object or array literal), a spread
 * construction over exact values, a conditional / logical choice between exact
 * values, an exact local, or the result of a same-program function in `fns`.
 * A parameter, a field or index read, a module constant, a cast, and every
 * external or library call are unknown origins.
 *
 * Deep adds: every nested value of a literal is primitive-typed or itself a
 * deeply exact literal. A nested local or call is refused: the field's
 * declared type is not visible here, so a widening cannot be excluded. */
function flowExact(expr: TsirExpr, target: TsirType | undefined, ctx: Exactness): boolean {
  if (ctx.deep && isPrimitiveType(typeOf(expr))) return true
  switch (expr.k) {
    case "object":
      return !ctx.deep || expr.fields.every((f) => nestedExact(f.value, ctx))
    case "array":
      return !ctx.deep || expr.items.every((item) => (item.k === "spread" ? flowExact(item.value, undefined, ctx) : nestedExact(item.value, ctx)))
    case "spreadUpdate":
      return flowExact(expr.base, undefined, ctx) && (!ctx.deep || expr.fields.every((f) => nestedExact(f.value, ctx)))
    case "spreadMerge":
      return sourcesExact(expr.sources, ctx)
    case "cond":
      return flowExact(expr.then, target, ctx) && flowExact(expr.else, target, ctx)
    case "logic":
      return flowExact(expr.l, target, ctx) && flowExact(expr.r, target, ctx)
    case "var": {
      const ref = String(expr.ref)
      return ref.startsWith("l:") && ctx.locals.has(ref as LocalId) && (target === undefined || sameType(typeOf(expr), target))
    }
    case "call":
      return ctx.fns.has(String(expr.callee)) && (target === undefined || sameType(typeOf(expr), target))
    default:
      return false
  }
}

function nestedExact(expr: TsirExpr, ctx: Exactness): boolean {
  if (isPrimitiveType(typeOf(expr))) return true
  if (expr.k === "var" || expr.k === "call") return false
  return flowExact(expr, undefined, ctx)
}

function sourcesExact(sources: ReadonlyArray<ObjectSource>, ctx: Exactness): boolean {
  return sources.every((source) => {
    if (source.k === "spread") return flowExact(source.value, undefined, ctx)
    if (source.k === "when") return sourcesExact(source.then, ctx) && sourcesExact(source.else, ctx)
    return !ctx.deep || source.fields.every((f) => nestedExact(f.value, ctx))
  })
}

/** Whether the function writes into an object in place: a call of the
 * mutating-member table on anything but a fresh temporary (`Object.assign(o,
 * x)` adds x's keys to o and to every alias of o), or a call to a
 * same-program function that mutates a parameter; for the deep reading also a
 * field / index assignment (`o.f = p` nests a non-exact value; a declared key
 * keeps the shallow key set). The lowering refuses these today
 * (TSL-E313/E314), so the analysis stays coarse: no local of such a function
 * is exact. */
function writesObjects(fn: TsirFunction, mutators: ReadonlySet<string>, deep: boolean): boolean {
  let writes = false
  walkStmts(fn.body, {
    stmt: (statement) => {
      if (deep && statement.k === "assign" && statement.target.k !== "local") writes = true
    },
    expr: (expr) => {
      const call = mutatingCallOf(expr)
      if (call !== undefined && !(call.operand !== null && isFreshTemporary(call.operand))) writes = true
      if (expr.k === "call" && mutators.has(String(expr.callee))) writes = true
    },
  })
  return writes
}

/** The exact locals of one function: the greatest fixpoint of "every
 * definition (the `let` initializer and every whole-local assignment) is
 * exact at the local's declared type". Flow-insensitive, and a fixpoint rather
 * than one pass in source order, so an alias taken before a later rebinding
 * (in a loop) is not exact either. Parameters, `for…of` bindings and lambda
 * parameters have no definition here: never exact. */
function exactLocalsOf(fn: TsirFunction, fns: Members<string>, deep: boolean, mutators: ReadonlySet<string>): readonly LocalId[] {
  const order: LocalId[] = []
  const types = new Map<LocalId, TsirType>()
  const defs = new Map<LocalId, TsirExpr[]>()
  walkStmts(fn.body, {
    stmt: (statement) => {
      if (statement.k === "let") {
        if (!types.has(statement.id)) order.push(statement.id)
        types.set(statement.id, statement.type)
        if (statement.init !== null) defs.set(statement.id, [...(defs.get(statement.id) ?? []), statement.init])
        return
      }
      if (statement.k === "assign" && statement.target.k === "local") {
        const local = statement.target.local
        defs.set(local, [...(defs.get(local) ?? []), statement.value])
      }
    },
  })
  if (writesObjects(fn, mutators, deep)) return []
  const exact = new Set(order.filter((l) => defs.has(l)))
  const ctx: Exactness = { locals: exact, fns, deep }
  for (let changed = true; changed; ) {
    changed = false
    for (const local of [...exact]) {
      if (!(defs.get(local) ?? []).every((def) => flowExact(def, types.get(local), ctx))) {
        exact.delete(local)
        changed = true
      }
    }
  }
  return order.filter((l) => exact.has(l))
}

/** The greatest fixpoint of "every return value is exact at the declared
 * result type" over the program's functions: start from all, drop a function
 * with a non-exact return until nothing changes. Sound because a returned
 * value is built by a finite chain of returns that ends at a non-call
 * expression. */
function exactResultFunctions(functions: readonly TsirFunction[], deep: boolean, mutators: ReadonlySet<string>): Set<string> {
  const fns = new Set<string>(functions.map((fn) => fn.id))
  for (let changed = true; changed; ) {
    changed = false
    for (const fn of functions) {
      if (!fns.has(fn.id)) continue
      const locals = new Set(exactLocalsOf(fn, fns, deep, mutators))
      const returns: TsirExpr[] = []
      returnValues(fn.body, returns)
      if (!returns.every((value) => flowExact(value, fn.result, { locals, fns, deep }))) {
        fns.delete(fn.id)
        changed = true
      }
    }
  }
  return fns
}

/** Analyze every function of the program. Pure and order-stable. */
export function analyzeExactness(
  program: TsirProgram,
  options: ExactnessOptions = {},
): ExactnessAnalysis {
  const exactLocalsByFn = new Map<DeclId, readonly LocalId[]>()
  const violations: ExactnessViolation[] = []
  const assumptions: ExactnessAssumption[] = []
  const functions = program.modules.flatMap((m) => m.functions)
  const mutators = new Set(functions.filter((fn) => fn.effects.mutatesParams.length > 0).map((fn) => fn.id))
  const shallowFns = exactResultFunctions(functions, false, mutators)
  const deepFns = exactResultFunctions(functions, true, mutators)

  for (const fn of functions) {
    const paramsByName = new Map(fn.params.map((p) => [p.name, p.id] as const))
    const declaredExact = new Set<LocalId>()
    for (const name of options.exactParamNames?.get(fn.id) ?? []) {
      const id = paramsByName.get(name)
      if (id !== undefined) declaredExact.add(id)
    }
    const shallow = exactLocalsOf(fn, shallowFns, false, mutators)
    const shallowCtx: Exactness = { locals: new Set(shallow), fns: shallowFns, deep: false }
    const deepCtx: Exactness = { locals: new Set(exactLocalsOf(fn, deepFns, true, mutators)), fns: deepFns, deep: true }

    const check = (value: TsirExpr, deep: boolean, what: string): void => {
      if (flowExact(value, undefined, deep ? deepCtx : shallowCtx)) return
      if (value.k === "var" && declaredExact.has(String(value.ref) as LocalId)) {
        assumptions.push({
          decl: fn.id,
          param: String(value.ref) as LocalId,
          note: `${what} on ${String(value.ref)} accepted through the declared exact boundary (ASSUMED exact${deep ? ", nested values included" : ""}; spec 007 §6)`,
        })
        return
      }
      violations.push({
        decl: fn.id,
        code: "TSL-E305",
        message: `${what} on ${describeValue(value)}, whose runtime key set${deep ? " (nested values included)" : ""} is not provably the static type (spec 007 R-Exact)`,
      })
    }

    // One total walk: every reflective call and every spread construction,
    // in every position (T-P0-38).
    walkStmts(fn.body, {
      expr: (expr) => {
        for (const read of reflectiveReads(expr)) check(read.value, read.deep, "reflective operation")
        if (expr.k === "spreadUpdate") check(expr.base, false, "spread construction")
        if (expr.k === "spreadMerge") for (const value of spreadValues(expr.sources)) check(value, false, "spread construction")
      },
    })
    exactLocalsByFn.set(fn.id, shallow)
  }

  return { exactLocalsByFn, exactResults: [...shallowFns].sort() as DeclId[], violations, assumptions }
}
