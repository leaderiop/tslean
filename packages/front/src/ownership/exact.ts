import { toCanonicalJson } from "@ts-lean/tsir"
import type { DeclId, LocalId, ObjectSource, SourceSpan, TsirExpr, TsirFunction, TsirProgram, TsirStmt, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { isFreshTemporary } from "../lower/receiver-mutation.ts"
import { mutatingCallOf } from "../mutating-members.ts"
import { exprParts, stmtParts, walkExpr, walkStmts, type TsirPart, type TsirVisitor } from "../tsir-walk.ts"
import { REALM_ASSUMPTIONS } from "./realm.ts"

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
 * `{ ...key(options?.fields) }` (a call that returns only literals) and
 * accepted `{ ...SHARED }` / `Object.keys(pick())` (no local at all).
 *
 * Realm assumption 6 (T-P3-11, H-12 option b, spec 007 §6/§10): "declared
 * properties are own, enumerable data properties". Under it a spread in
 * FIRST position (nothing before it in the literal) over a non-exact value
 * whose static type is a declared record copies exactly the declared fields
 * the model copies; the value's excess own keys (structural typing) land in
 * the result too, but only where no later explicit field overrides them and
 * only under keys the result type does not name, provided every field of the
 * result type is a declared field of the source's type or set explicitly
 * after the spread, and none it copies is `message`/`cause`/`stack` (an
 * Error-derived data class holds those non-enumerable:
 * `ERROR_OWN_NON_ENUMERABLE`). So such a spread is ADMITTED, with a located reliance on
 * `a:realm.6` for its declaration (and, transitively, for every declaration
 * that uses one), instead of a finding. Its result is still NOT exact: every
 * reflective read of it stays a finding. A spread that is not first (an
 * excess own key would override an earlier explicit field), a source that is
 * not a declared record, and a result field the source does not declare and
 * no later explicit field sets (an excess own key would supply it) stay
 * findings. `Object.create({ effect })` (an inherited declared field) is
 * outside the assumption: the one input on which the model and JavaScript
 * then differ. */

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

/** A declaration whose extraction relies on realm assumption 6: an admitted
 * first-position spread over a non-exact value (located at the spread value),
 * or a reference to another relying declaration (located at the first
 * reference). Deterministic order: declaration, then source position. */
export interface RealmReliance {
  readonly decl: DeclId
  readonly span: SourceSpan
  readonly note: string
}

/** The sixth realm assumption's id (`realm.ts` numbers them from 1). */
export const REALM_SIX = "a:realm.6"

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
  /** Declarations that rely on realm assumption 6 (T-P3-11). */
  readonly reliances: readonly RealmReliance[]
}

export interface ExactnessOptions {
  /** Declared exact boundaries per function: parameter names (the
   * source-level names of the `//@ exact <param>` annotations, scanned by
   * `collectExactBoundaries` in `specs.ts`, T-P3-11). */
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
      return `${/^[aeiou]/.test(expr.k) ? "an" : "a"} ${expr.k} expression`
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
  readonly decls: ReadonlyMap<string, TsirTypeDecl>
}

/** Whether a value whose own keys are those of `from` (exact at `from`) has no
 * key `to` does not declare, nested values included for the deep reading: every
 * field of the record `from` names is a field of the record `to` names (under
 * options; element-wise under arrays). A spread construction's key set is its
 * own type's — the spread copies EVERY own key of its source and TypeScript
 * does not check the keys a spread contributes for excess — so narrowed into a
 * record without one of them it holds an excess own key (`const r: Rule =
 * { ...noted }` keeps `note`; review of T-P3-14). */
function keysWithin(from: TsirType | undefined, to: TsirType | undefined, decls: ReadonlyMap<string, TsirTypeDecl>, deep: boolean, depth = 0): boolean {
  if (from === undefined || to === undefined) return false
  if (typeKey(from) === typeKey(to) || (isPrimitiveType(from) && isPrimitiveType(to))) return true
  if (depth > 16) return false
  if (to.k === "option") return keysWithin(from.k === "option" ? from.some : from, to.some, decls, deep, depth + 1)
  if (from.k === "array" && to.k === "array") return !deep || keysWithin(from.elem, to.elem, decls, deep, depth + 1)
  const source = recordOf(from, decls)
  const target = recordOf(to, decls)
  if (source === undefined || target === undefined) return false
  return source.fields.every((field) => {
    const slot = target.fields.find((f) => f.name === field.name)
    return slot !== undefined && (!deep || keysWithin(fieldValueType(field), fieldValueType(slot), decls, deep, depth + 1))
  })
}

/** The type a literal lands at: the flow's target (under an option, its
 * payload), or the literal's own type when there is no target. */
function landing(target: TsirType | undefined, own: TsirType): TsirType {
  if (target === undefined) return own
  return target.k === "option" ? target.some : target
}

/** The declared type of field `name` of the record `type` names. */
function slotType(type: TsirType | undefined, name: string, decls: ReadonlyMap<string, TsirTypeDecl>): TsirType | undefined {
  const slot = recordOf(type, decls)?.fields.find((f) => f.name === name)
  return slot === undefined ? undefined : fieldValueType(slot)
}

/** Whether `expr` evaluates to an exact value when it flows into a place of
 * type `target` (`undefined`: the value's own type, no widening).
 *
 * Shallow: an allocation in verified code (object or array literal), a spread
 * construction over exact values (at a target whose record names every field
 * of its own type, `keysWithin`), a conditional / logical choice between exact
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
    case "object": {
      // TypeScript checks the literal's own keys for excess against the
      // target, not the keys a nested spread contributes: a nested value is
      // checked against the TARGET's slot (the translation converts it there).
      const into = landing(target, { k: "ref", decl: expr.decl })
      return !ctx.deep || expr.fields.every((f) => nestedExact(f.value, slotType(into, f.name, ctx.decls), ctx))
    }
    case "array": {
      const into = landing(target, expr.type)
      const elem = into.k === "array" ? into.elem : undefined
      return !ctx.deep || expr.items.every((item) => (item.k === "spread" ? flowExact(item.value, undefined, ctx) && keysWithin(typeOf(item.value), into, ctx.decls, true) : nestedExact(item.value, elem, ctx)))
    }
    case "spreadUpdate": {
      const into = landing(target, expr.type)
      return spreadInto(expr, target, ctx) && flowExact(expr.base, undefined, ctx) && (!ctx.deep || expr.fields.every((f) => nestedExact(f.value, slotType(into, f.name, ctx.decls), ctx)))
    }
    case "spreadMerge":
      return spreadInto(expr, target, ctx) && sourcesExact(expr.sources, landing(target, expr.type), ctx)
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

/** A spread construction flowing into `target` keeps its own type's key set
 * (see `keysWithin`). */
function spreadInto(expr: TsirExpr, target: TsirType | undefined, ctx: Exactness): boolean {
  return target === undefined || keysWithin(typeOf(expr), target, ctx.decls, ctx.deep)
}

/** A nested value (a field or element of a literal) flowing into its slot's
 * declared type `slot` (undefined: unknown, only its own type is safe). */
function nestedExact(expr: TsirExpr, slot: TsirType | undefined, ctx: Exactness): boolean {
  if (isPrimitiveType(typeOf(expr))) return true
  if (expr.k === "var" || expr.k === "call") return false
  return flowExact(expr, slot ?? typeOf(expr), ctx)
}

function sourcesExact(sources: ReadonlyArray<ObjectSource>, result: TsirType, ctx: Exactness): boolean {
  return sources.every((source) => {
    if (source.k === "spread") return flowExact(source.value, undefined, ctx)
    if (source.k === "when") return sourcesExact(source.then, result, ctx) && sourcesExact(source.else, result, ctx)
    return !ctx.deep || source.fields.every((f) => nestedExact(f.value, slotType(result, f.name, ctx.decls), ctx))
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
function exactLocalsOf(fn: TsirFunction, fns: Members<string>, deep: boolean, mutators: ReadonlySet<string>, decls: ReadonlyMap<string, TsirTypeDecl>): readonly LocalId[] {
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
  const ctx: Exactness = { locals: exact, fns, deep, decls }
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
function exactResultFunctions(functions: readonly TsirFunction[], deep: boolean, mutators: ReadonlySet<string>, decls: ReadonlyMap<string, TsirTypeDecl>): Set<string> {
  const fns = new Set<string>(functions.map((fn) => fn.id))
  for (let changed = true; changed; ) {
    changed = false
    for (const fn of functions) {
      if (!fns.has(fn.id)) continue
      const locals = new Set(exactLocalsOf(fn, fns, deep, mutators, decls))
      const returns: TsirExpr[] = []
      returnValues(fn.body, returns)
      if (!returns.every((value) => flowExact(value, fn.result, { locals, fns, deep, decls }))) {
        fns.delete(fn.id)
        changed = true
      }
    }
  }
  return fns
}

/** The record declaration a type names, through aliases; undefined for any
 * other type (a union, a library type, a primitive, an inline shape the front
 * end did not map to a record). */
function recordOf(type: TsirType | undefined, decls: ReadonlyMap<string, TsirTypeDecl>, depth = 0): Extract<TsirTypeDecl, { k: "record" }> | undefined {
  if (type === undefined || type.k !== "ref" || depth > 16) return undefined
  const decl = decls.get(type.decl)
  if (decl?.k === "record") return decl
  if (decl?.k === "alias") return recordOf(decl.target, decls, depth + 1)
  return undefined
}

/** One spread source as the R-Exact check sees it: its value, whether nothing
 * precedes it in the literal, and the names every path sets explicitly AFTER
 * it (an explicit field after the spread overrides whatever the spread put
 * there, excess own keys included). */
interface SpreadSite {
  readonly value: TsirExpr
  readonly first: boolean
  readonly overriddenAfter: ReadonlySet<string>
  readonly result: TsirType
}

/** The spread sites of a `spreadUpdate`: its base, first unless an explicit
 * field precedes it in the source (the lowering folds such a field into
 * `fields` when the base's type cannot override it, but an EXCESS own key of
 * the base still can: `{ tag: "t", ...r }`), so position is read off the
 * spans. */
function updateSites(expr: Extract<TsirExpr, { k: "spreadUpdate" }>): readonly SpreadSite[] {
  const first = expr.fields.every((f) => f.value.span.start >= expr.base.span.end)
  return [{ value: expr.base, first, overriddenAfter: new Set(expr.fields.map((f) => f.name)), result: expr.type }]
}

/** The spread sites of a `spreadMerge`, through its `when`s. Only a source at
 * index 0 of a list that itself has nothing before it is first; only a
 * top-level `props` group after a source (in its own list or an enclosing
 * one) counts as overriding it (a `when` may take the branch without it). */
function mergeSites(expr: Extract<TsirExpr, { k: "spreadMerge" }>): readonly SpreadSite[] {
  const out: SpreadSite[] = []
  const visit = (sources: ReadonlyArray<ObjectSource>, nothingBefore: boolean, after: ReadonlySet<string>): void => {
    sources.forEach((source, index) => {
      const overridden = new Set(after)
      for (const later of sources.slice(index + 1)) if (later.k === "props") for (const f of later.fields) overridden.add(f.name)
      const first = nothingBefore && index === 0
      if (source.k === "spread") out.push({ value: source.value, first, overriddenAfter: overridden, result: expr.type })
      else if (source.k === "when") {
        visit(source.then, first, overridden)
        visit(source.else, first, overridden)
      }
    })
  }
  visit(expr.sources, true, new Set())
  return out
}

/** Declared fields that the Effect adapter's Error-derived data classes
 * (`Data.TaggedError`, `Schema.TaggedError`; EL-COMP-011 §6) hold as OWN but
 * NON-enumerable properties: the `Error` constructor creates `message` and
 * `cause` with CreateNonEnumerableDataPropertyOrThrow (ECMA-262 §20.5.1.1,
 * §20.5.8.1) and V8 installs `stack` as a non-enumerable accessor. The adapter
 * maps such a class to a plain record, so its instance flows structurally into
 * any record type declaring these names (a view interface, a cast, a return),
 * and a spread there drops them (Node: `{ ...new S({ a: 1, message: "m" }) }`
 * has no `message`). Realm assumption 6 is false for these values on these
 * fields, so no spread is admitted that copies one of them (review of T-P3-11). */
const ERROR_OWN_NON_ENUMERABLE: ReadonlySet<string> = new Set(["message", "cause", "stack"])

/** Why realm assumption 6 does not admit a spread site, or undefined when it
 * does. */
function realmSixGap(site: SpreadSite, decls: ReadonlyMap<string, TsirTypeDecl>): string | undefined {
  if (!site.first) return "the spread is not in first position (an excess own key of its value would override an earlier explicit field)"
  const source = recordOf(site.value.type, decls)
  if (source === undefined) return "the spread value's type is not a declared record"
  const result = recordOf(site.result, decls)
  if (result === undefined) return "the literal's type is not a declared record"
  const declared = new Set(source.fields.map((f) => f.name))
  const uncovered = result.fields.map((f) => f.name).filter((name) => !declared.has(name) && !site.overriddenAfter.has(name))
  if (uncovered.length > 0) {
    return `the result field ${uncovered.map((n) => `\`${n}\``).join(", ")} is neither declared by ${source.name} nor set after the spread (an excess own key of the value would supply it)`
  }
  const hidden = result.fields.map((f) => f.name).filter((name) => ERROR_OWN_NON_ENUMERABLE.has(name) && !site.overriddenAfter.has(name))
  if (hidden.length > 0) {
    return `the result field ${hidden.map((n) => `\`${n}\``).join(", ")} is copied from ${source.name}, whose value may be an instance of an Error-derived data class (\`Data.TaggedError\`, \`Schema.TaggedError\`) that holds it as an own NON-enumerable property, which a spread does not copy`
  }
  return undefined
}

/** A record field as the value it holds: an optional field is an option. */
const fieldValueType = (f: { readonly type: TsirType; readonly optional: boolean }): TsirType =>
  f.optional && f.type.k !== "option" ? { k: "option", some: f.type, none: "undef" } : f.type

/** Canonical type key without `readonly` (a readonly and a mutable array are
 * the same Lean type, and the translator converts neither). */
const typeKey = (t: TsirType): string => JSON.stringify(t, (key, value) => (key === "readonly" ? undefined : value))

/** Where converting a value of type `from` to type `to` would read a field
 * the value's declared type does not have (T-P3-11). The translator rebuilds
 * a record assigned to a record of another declaration field by field
 * (`coerceValue`), and a target field the source's declaration lacks becomes
 * `none` — but a value with that key as an EXCESS own property (structural
 * typing) has it in JavaScript: `const n: Noted = r` with `r: Rule` reads
 * `r.note`. `nested` is true when the missing field is below the value (a
 * field of a field, an array element), where only deep exactness excludes
 * the excess key. Mirrors the conversions `coerceValue` performs: records of
 * different declarations, arrays element-wise, options. */
function missingOnWidening(from: TsirType, to: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>, depth = 0): { readonly path: string; readonly nested: boolean } | undefined {
  if (depth > 16 || typeKey(from) === typeKey(to)) return undefined
  if (from.k === "ref" && to.k === "ref") {
    const source = decls.get(from.decl)
    const target = decls.get(to.decl)
    if (source?.k !== "record" || target?.k !== "record") return undefined
    for (const slot of target.fields) {
      const own = source.fields.find((f) => f.name === slot.name)
      if (own === undefined) {
        if (fieldValueType(slot).k === "option") return { path: slot.name, nested: false }
        continue
      }
      const inner = missingOnWidening(fieldValueType(own), fieldValueType(slot), decls, depth + 1)
      if (inner !== undefined) return { path: `${slot.name}.${inner.path}`, nested: true }
    }
    return undefined
  }
  if (from.k === "array" && to.k === "array") {
    const inner = missingOnWidening(from.elem, to.elem, decls, depth + 1)
    return inner === undefined ? undefined : { path: `[].${inner.path}`, nested: true }
  }
  if (to.k === "option" && from.k === "option") return missingOnWidening(from.some, to.some, decls, depth + 1)
  if (to.k === "option") return missingOnWidening(from, to.some, decls, depth + 1)
  return undefined
}

/** The result type a `return` inside each lambda of `parts` flows into: the
 * lambda's own result when its type is a function type, otherwise the
 * enclosing one (the translator's lambda context inherits the enclosing
 * `resultType` then; T-P3-14). */
function lambdaResults(parts: readonly TsirPart[], enclosing: TsirType | undefined, out: Map<TsirExpr, TsirType | undefined>): void {
  for (const part of parts) {
    if (Array.isArray(part)) {
      for (const statement of part as readonly TsirStmt[]) lambdaResults(stmtParts(statement), enclosing, out)
      continue
    }
    const expr = part as TsirExpr
    if (expr.k === "lambda") {
      const own = expr.type.k === "fn" ? expr.type.result : enclosing
      out.set(expr, own)
      lambdaResults(exprParts(expr), own, out)
    } else lambdaResults(exprParts(expr), enclosing, out)
  }
}

/** Every place a value flows into a declared type the translator converts it
 * to (the `coerceTo` sites of the translator's `expr.ts` / `stmt.ts`): a `let`
 * initializer, a `return` (of the function or of a lambda), a lambda's
 * expression body, a required field of an object literal, an argument of a
 * same-program function, each arm of a conditional, an `as` cast / non-null
 * assertion (`assumeCast`, to its type), and a thrown value (to the
 * function's thrown type, lambdas included: their context inherits it). A
 * lambda whose type is not a function type returns into the enclosing result.
 * `packages/translate/test/widening-flows.test.ts` fails when the translator
 * converts a record anywhere this list does not reach (T-P3-14). */
function wideningFlows(
  body: readonly TsirStmt[] | TsirExpr,
  result: TsirType | undefined,
  thrown: TsirType | undefined,
  decls: ReadonlyMap<string, TsirTypeDecl>,
  params: ReadonlyMap<string, readonly TsirType[]>,
  out: { readonly value: TsirExpr; readonly to: TsirType }[],
): void {
  const lambdas = new Map<TsirExpr, TsirType | undefined>()
  lambdaResults([body as TsirPart], result, lambdas)
  const visitor: TsirVisitor = {
    stmt: (statement) => {
      if (statement.k === "let" && statement.init !== null) out.push({ value: statement.init, to: statement.type })
      if (statement.k === "throw" && thrown !== undefined) out.push({ value: statement.value, to: thrown })
    },
    expr: (expr) => {
      if (expr.k === "cond") out.push({ value: expr.then, to: expr.type }, { value: expr.else, to: expr.type })
      if (expr.k === "assumeCast") {
        out.push({ value: expr.arg, to: expr.type })
        if (typeKey(expr.to) !== typeKey(expr.type)) out.push({ value: expr.arg, to: expr.to })
      }
      if (expr.k === "object") {
        const decl = decls.get(expr.decl)
        if (decl?.k === "record") {
          for (const f of expr.fields) {
            const slot = decl.fields.find((s) => s.name === f.name && !s.optional)
            if (slot !== undefined) out.push({ value: f.value, to: slot.type })
          }
        }
      }
      if (expr.k === "call") {
        const types = params.get(String(expr.callee))
        if (types !== undefined) expr.args.forEach((a, i) => { if (types[i] !== undefined) out.push({ value: a, to: types[i] as TsirType }) })
      }
      if (expr.k === "lambda") {
        const lambdaResult = expr.type.k === "fn" ? expr.type.result : lambdas.get(expr)
        if (Array.isArray(expr.body)) {
          const returns: TsirExpr[] = []
          returnValues(expr.body as readonly TsirStmt[], returns)
          if (lambdaResult !== undefined) for (const value of returns) out.push({ value, to: lambdaResult })
        } else if (lambdaResult !== undefined) out.push({ value: expr.body as TsirExpr, to: lambdaResult })
      }
    },
  }
  if (Array.isArray(body)) {
    const statements = body as readonly TsirStmt[]
    walkStmts(statements, visitor)
    const returns: TsirExpr[] = []
    returnValues(statements, returns)
    if (result !== undefined) for (const value of returns) out.push({ value, to: result })
  } else walkExpr(body as TsirExpr, visitor)
}

/** The declaration ids a body references: calls and function values. */
function referencedDecls(visit: (visitor: TsirVisitor) => void): { readonly id: DeclId; readonly span: SourceSpan }[] {
  const out: { id: DeclId; span: SourceSpan }[] = []
  visit({
    expr: (expr) => {
      if (expr.k === "call") out.push({ id: expr.callee as DeclId, span: expr.span })
      else if (expr.k === "var" && String(expr.ref).startsWith("v:")) out.push({ id: expr.ref as unknown as DeclId, span: expr.span })
    },
  })
  return out
}

/** Analyze every function (and every module constant's initializer) of the
 * program. Pure and order-stable. */
export function analyzeExactness(
  program: TsirProgram,
  options: ExactnessOptions = {},
): ExactnessAnalysis {
  const exactLocalsByFn = new Map<DeclId, readonly LocalId[]>()
  const violations: ExactnessViolation[] = []
  const assumptions: ExactnessAssumption[] = []
  const direct: RealmReliance[] = []
  const functions = program.modules.flatMap((m) => m.functions)
  const constants = program.modules.flatMap((m) => m.constants)
  const decls = new Map<string, TsirTypeDecl>(program.modules.flatMap((m) => m.types.map((t) => [t.id as string, t] as const)))
  const mutators = new Set(functions.filter((fn) => fn.effects.mutatesParams.length > 0).map((fn) => fn.id))
  const shallowFns = exactResultFunctions(functions, false, mutators, decls)
  const deepFns = exactResultFunctions(functions, true, mutators, decls)

  /** Check every reflective read and every spread in one body. */
  const paramTypes = new Map<string, readonly TsirType[]>(functions.map((fn) => [fn.id as string, fn.params.map((p) => p.type)] as const))
  const checkBody = (decl: DeclId, visit: (visitor: TsirVisitor) => void, shallowCtx: Exactness, deepCtx: Exactness, declaredExact: ReadonlySet<LocalId>, flowsOf: () => readonly { readonly value: TsirExpr; readonly to: TsirType }[]): void => {
    const check = (value: TsirExpr, deep: boolean, what: string, site?: SpreadSite): void => {
      if (flowExact(value, undefined, deep ? deepCtx : shallowCtx)) return
      if (value.k === "var" && declaredExact.has(String(value.ref) as LocalId)) {
        assumptions.push({
          decl,
          param: String(value.ref) as LocalId,
          note: `${what} on ${String(value.ref)} accepted through the declared exact boundary (ASSUMED exact${deep ? ", nested values included" : ""}; spec 007 §6)`,
        })
        return
      }
      const gap = site === undefined ? undefined : realmSixGap(site, decls)
      if (site !== undefined && gap === undefined) {
        const source = recordOf(value.type, decls)
        direct.push({
          decl,
          span: value.span,
          note: `${decl} relies on realm assumption 6 (${REALM_ASSUMPTIONS[5]}): the first-position spread of ${describeValue(value)} (${source?.name ?? "?"}) is modelled as a copy of its declared fields; its result is not exact, so reflection over it stays refused (spec 007 §6)`,
        })
        return
      }
      violations.push({
        decl,
        code: "TSL-E305",
        message: `${what} on ${describeValue(value)}, whose runtime key set${deep ? " (nested values included)" : ""} is not provably the static type (spec 007 R-Exact)${gap === undefined ? "" : `; realm assumption 6 does not admit it: ${gap}`}`,
      })
    }
    // A widening conversion reads the target's extra fields off the value
    // (T-P3-11): refused unless the value's key set is exactly its type's.
    for (const flow of flowsOf()) {
      const missing = missingOnWidening(flow.value.type, flow.to, decls)
      if (missing === undefined) continue
      if (flowExact(flow.value, undefined, missing.nested ? deepCtx : shallowCtx)) continue
      const target = flow.to.k === "ref" ? decls.get(flow.to.decl)?.name ?? flow.to.decl : flow.to.k
      violations.push({
        decl,
        code: "TSL-E305",
        message: `widening of ${describeValue(flow.value)} to ${target} reads \`${missing.path}\`, which the value's declared type does not have: an excess own key of the value would supply it (spec 007 R-Exact)`,
      })
    }
    // One total walk: every reflective call and every spread construction,
    // in every position (T-P0-38).
    visit({
      expr: (expr) => {
        for (const read of reflectiveReads(expr)) check(read.value, read.deep, "reflective operation")
        if (expr.k === "spreadUpdate") for (const site of updateSites(expr)) check(site.value, false, "spread construction", site)
        if (expr.k === "spreadMerge") for (const site of mergeSites(expr)) check(site.value, false, "spread construction", site)
      },
    })
  }

  for (const fn of functions) {
    const paramsByName = new Map(fn.params.map((p) => [p.name, p.id] as const))
    const declaredExact = new Set<LocalId>()
    for (const name of options.exactParamNames?.get(fn.id) ?? []) {
      const id = paramsByName.get(name)
      if (id !== undefined) declaredExact.add(id)
    }
    const shallow = exactLocalsOf(fn, shallowFns, false, mutators, decls)
    const shallowCtx: Exactness = { locals: new Set(shallow), fns: shallowFns, deep: false, decls }
    const deepCtx: Exactness = { locals: new Set(exactLocalsOf(fn, deepFns, true, mutators, decls)), fns: deepFns, deep: true, decls }
    checkBody(fn.id, (visitor) => walkStmts(fn.body, visitor), shallowCtx, deepCtx, declaredExact, () => {
      const flows: { value: TsirExpr; to: TsirType }[] = []
      wideningFlows(fn.body, fn.result, fn.throws ?? undefined, decls, paramTypes, flows)
      return flows
    })
    exactLocalsByFn.set(fn.id, shallow)
  }
  // A module constant's initializer reflects too (`const K = Object.keys(X)`):
  // it has no locals, only the exact-result functions.
  for (const constant of constants) {
    const none: Members<LocalId> = { has: () => false }
    checkBody(constant.id, (visitor) => walkExpr(constant.value, visitor), { locals: none, fns: shallowFns, deep: false, decls }, { locals: none, fns: deepFns, deep: true, decls }, new Set(), () => {
      const flows: { value: TsirExpr; to: TsirType }[] = [{ value: constant.value, to: constant.type }]
      wideningFlows(constant.value, undefined, undefined, decls, paramTypes, flows)
      return flows
    })
  }

  // Transitively: a declaration that calls (or passes as a value) a relying
  // declaration relies on the assumption through it. One record per
  // (declaration, callee), at the first reference.
  const reliances = [...direct]
  const relying = new Set<string>(direct.map((r) => r.decl))
  const bodies: { readonly id: DeclId; readonly refs: { readonly id: DeclId; readonly span: SourceSpan }[] }[] = [
    ...functions.map((fn) => ({ id: fn.id, refs: referencedDecls((visitor) => walkStmts(fn.body, visitor)) })),
    ...constants.map((c) => ({ id: c.id, refs: referencedDecls((visitor) => walkExpr(c.value, visitor)) })),
  ]
  const through = new Set<string>()
  for (let changed = true; changed; ) {
    changed = false
    for (const body of bodies) {
      for (const ref of body.refs) {
        if (ref.id === body.id || !relying.has(ref.id)) continue
        const key = `${body.id}\u0000${ref.id}`
        if (through.has(key)) continue
        through.add(key)
        reliances.push({ decl: body.id, span: ref.span, note: `${body.id} relies on realm assumption 6 (${REALM_ASSUMPTIONS[5]}) through ${ref.id}` })
        if (!relying.has(body.id)) {
          relying.add(body.id)
          changed = true
        }
      }
    }
  }
  reliances.sort((a, b) => a.decl.localeCompare(b.decl) || a.span.start - b.span.start || a.note.localeCompare(b.note))

  return { exactLocalsByFn, exactResults: [...shallowFns].sort() as DeclId[], violations, assumptions, reliances }
}
