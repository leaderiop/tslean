import { fieldValueType, isPrimitiveType, programFlows, recordOf, stmtParts, unaliased, walkExpr, walkStmts, toCanonicalJson, type FlowSite, type LibraryFlowFacts, type TsirVisitor, type DeclId, type LocalId, type ObjectSource, type SourceSpan, type TsirExpr, type TsirFunction, type TsirProgram, type TsirStmt, type TsirType, type TsirTypeDecl } from "@ts-lean/tsir"
import { builtinCallOf } from "@ts-lean/tsir/builtins"
import { isFreshTemporary } from "../lower/receiver-mutation.ts"
import { identitySources, valueShape, writeCallOf } from "../value-sources.ts"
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
 * then differ.
 *
 * Non-record values (T-P3-15, spec 007 §6): structural typing lets a value
 * whose runtime kind is not an object record (an array, a string, a Map, a
 * Set, a function, a number…) flow into a declared record type naming only
 * properties it has (`const v: Len = xs`, `interface Len { length: number }`).
 * Such a flow is refused (TSL-E305) wherever a value lands in a declared type
 * (every site of `programFlows`, spec 005 §6.1: the widening flows, an
 * assignment to any place, every literal field and item, a logical operand, a
 * call of a local function value, the flows inside an array / Map / Set method
 * call, `interimLibraryFlowFacts`), whatever the value's
 * origin: the record's fields are not own enumerable data properties of it
 * (`length`, `name` own but non-enumerable; `size`, `toFixed` inherited), so
 * a spread copies none of them, and the translation has no conversion. With
 * it, a value of a record type in verified code is an object record, which
 * condition 2 of the assumption-6 admission (`realmSixGap`) relies on. A
 * library / external / adapter callee's parameters are not in TSIR: the
 * lowering relates those arguments to the checker's resolved signature
 * (`lower/call-flows.ts`), with `nonRecordFlow`. */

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

/** Every other reflective read D-03 lists (T-BUG-05, closes C03.9): keyed by
 * the resolved origin id with its `lib:`/`x:` prefix stripped, never by
 * callee text (ADR-EL-005). `operand` says which argument is reflected:
 * `receiverOrFirst` for a prototype method (the `libCall`/`extCall`
 * receiver), `first` for a static taking the value as its first argument.
 * `structuredClone` has no stable origin id today — `resolveOrigin` yields
 * none for it (same reason `new Map`/`new Set` need `isEsGlobalAt`: a bare
 * global identifier has no owner symbol for `esOrigin` to key from) — and
 * a call to it is refused earlier anyway (TSL-E213, an ambient identifier
 * outside the program), so no row is added for it (probed, not guessed). */
const REFLECTIVE_READERS: ReadonlyMap<string, { readonly operand: "receiverOrFirst" | "first"; readonly deep: boolean }> = new Map([
  ["es/ObjectConstructor#hasOwn", { operand: "first", deep: false }],
  ["es/ObjectConstructor#getOwnPropertyDescriptor", { operand: "first", deep: false }],
  ["es/ObjectConstructor#getOwnPropertyDescriptors", { operand: "first", deep: false }],
  ["es/ObjectConstructor#getOwnPropertySymbols", { operand: "first", deep: false }],
  ["es/Object#prototype.hasOwnProperty", { operand: "receiverOrFirst", deep: false }],
  ["es/Object#prototype.propertyIsEnumerable", { operand: "receiverOrFirst", deep: false }],
  ["es/Reflect#has", { operand: "first", deep: false }],
  ["es/Reflect#get", { operand: "first", deep: false }],
  ["es/Reflect#ownKeys", { operand: "first", deep: false }],
  ["es/Reflect#getOwnPropertyDescriptor", { operand: "first", deep: false }],
])

/** One reflective read: the value read, and whether the read descends into
 * nested values (`JSON.stringify` serializes every nested own key). */
interface ReflectiveRead {
  readonly value: TsirExpr
  readonly deep: boolean
}

/** The reflective reads a call performs. `Object.keys(p)` lowers to an
 * `extCall` (`x:es/ObjectConstructor#keys`, receiver preserved), not a
 * registered `libCall`: the registry's `Object`-owned rows never match the
 * resolved `ObjectConstructor` owner (D-03 "Dead data found"). `JSON.stringify`,
 * `Object.values` and `Object.assign` are also ext calls — the ext id is what
 * the analysis can see. The owner test is loose on purpose (`…Object…`,
 * `…JSON…`): a false
 * match refuses more, never less. `Object.assign(target, …sources)` copies each
 * SOURCE's own enumerable keys (T-P3-08); its target is a write (TSL-E313).
 * `REFLECTIVE_READERS` is consulted first, by exact origin id (T-BUG-05):
 * most of its entries are realm operations the early `lowerCall` check in
 * `lower/expr.ts` already refuses with TSL-E310 before extraction ever sees
 * them here, kept for when that is not so (an id outside `REALM_REFUSED`, or
 * a future caller of `reflectiveReads` that does not route through
 * `lowerCall`). */
function reflectiveReads(expr: TsirExpr): readonly ReflectiveRead[] {
  if (expr.k !== "libCall" && expr.k !== "extCall") return []
  const id = expr.k === "libCall" ? expr.model : expr.ext
  const bareId = id.startsWith("lib:") ? id.slice(4) : id.startsWith("x:") ? id.slice(2) : id
  const exact = REFLECTIVE_READERS.get(bareId)
  if (exact !== undefined) {
    const value = exact.operand === "receiverOrFirst" ? reflectedValue(expr) : expr.args[0]
    return value === undefined ? [] : [{ value, deep: exact.deep }]
  }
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

const typeOf = (expr: TsirExpr): TsirType | undefined => (expr as { readonly type?: TsirType }).type

/** Same static type (canonical encoding). A value that is not a fresh literal
 * and flows into a place declared at another type may carry keys that type
 * does not name (`const narrow: Point = wide`, `wide = { x, y, z }`; T-P3-08):
 * a fresh literal is exempt, TypeScript's excess-property check rejects the
 * extra key there. */
function sameType(a: TsirType | undefined, b: TsirType | undefined): boolean {
  return a !== undefined && b !== undefined && toCanonicalJson(a) === toCanonicalJson(b)
}

/** Same static type, an option around either looked through: wrapping a value in `Option` or reading it out of one
 * does not change its key set. */
function sameKeys(a: TsirType | undefined, b: TsirType | undefined): boolean {
  const payload = (t: TsirType | undefined): TsirType | undefined => (t !== undefined && t.k === "option" ? t.some : t)
  return sameType(payload(a), payload(b))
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
  if (typeKey(from) === typeKey(to) || (isPrimitiveType(from, { throughOption: true }) && isPrimitiveType(to, { throughOption: true }))) return true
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
  if (ctx.deep && isPrimitiveType(typeOf(expr), { throughOption: true })) return true
  // Which operands this value IS (a conditional's arms, a logical expression's operands) is the value-sources
  // module's answer; the exactness policy below is this function's.
  //   - R-Exact stops at a retyped source (`assumeCast`): `identitySources` with `acrossRetyping: false` returns the
  //     cast itself as the leaf, which the kind switch refuses. The value is judged at its own static type, never
  //     through the cast (T-P3-14 fix 1: `({ a: 1, b: 2 } as { a: number })` carries `b`).
  //   - R-Exact does not follow a call that returns one of its operands (`Object.assign(lit, x)`, `xs.sort()`,
  //     `o.valueOf()`): `identitySources` does (`retyped: false`), but the mutator changes the operand's key set, so
  //     the operand's literal no longer describes the result. Such a value stays an unknown origin.
  if (!followsOperandCall(expr)) {
    const leaves = identitySources(expr, { acrossRetyping: false })
    // A choice is judged at the type it is RECORDED at (`n > 0 ? a : b` with `a: Rule` and `b: NotedRule` is a
    // `Rule`, and `b` carries a `note` that type does not name): without a target, every leaf must have the choice's
    // own type, not merely be exact at a type of its own (T-FLOW-05 review F2).
    if (leaves.length !== 1 || leaves[0] !== expr) {
      const at = target ?? typeOf(expr)
      return leaves.every((leaf) => flowExact(leaf, at, ctx))
    }
  }
  switch (expr.k) {
    case "object": {
      // TypeScript checks the literal's own keys for excess against the
      // target, not the keys a nested spread contributes: a nested value is
      // checked against the TARGET's slot (the translation converts it there).
      const into = landing(target, { k: "ref", decl: expr.decl })
      return !ctx.deep || expr.fields.every((f) => nestedExact(f.value, slotType(into, f.name, ctx.decls), ctx))
    }
    case "array": {
      const into = unaliased(landing(target, expr.type), ctx.decls)
      // An array viewed as a record (`const v: Len = [1, 2]`) has no exact
      // key set at that type (T-P3-15; refused as a non-record flow).
      if (into.k !== "array" && into.k !== "tuple") return false
      const elem = into.k === "array" ? into.elem : undefined
      return !ctx.deep || expr.items.every((item) => (item.k === "spread" ? flowExact(item.value, undefined, ctx) && keysWithin(typeOf(item.value), into, ctx.decls, true) : nestedExact(item.value, elem, ctx)))
    }
    case "spreadUpdate": {
      const into = landing(target, expr.type)
      return spreadInto(expr, target, ctx) && flowExact(expr.base, undefined, ctx) && keysWithin(typeOf(expr.base), expr.type, ctx.decls, ctx.deep) && (!ctx.deep || expr.fields.every((f) => nestedExact(f.value, slotType(into, f.name, ctx.decls), ctx)))
    }
    case "spreadMerge":
      return spreadInto(expr, target, ctx) && sourcesExact(expr.sources, landing(target, expr.type), ctx)
    case "var": {
      const ref = String(expr.ref)
      return ref.startsWith("l:") && ctx.locals.has(ref as LocalId) && (target === undefined || sameKeys(typeOf(expr), target))
    }
    case "call":
      return ctx.fns.has(String(expr.callee)) && (target === undefined || sameKeys(typeOf(expr), target))
    default:
      return false
  }
}

/** Whether the pass-through positions of `expr` reach a library or external call that returns one of its operands.
 * A cast on the way counts too: the cast is refused as a leaf either way, so the answer for it is the same. */
function followsOperandCall(expr: TsirExpr): boolean {
  const identical = valueShape(expr).sources.flatMap((source) => (source.k === "is" ? [source] : []))
  if (identical.length === 0) return false
  return expr.k === "libCall" || expr.k === "extCall" || identical.some((source) => followsOperandCall(source.of))
}

/** A spread construction flowing into `target` keeps its own type's key set
 * (see `keysWithin`). */
function spreadInto(expr: TsirExpr, target: TsirType | undefined, ctx: Exactness): boolean {
  return target === undefined || keysWithin(typeOf(expr), target, ctx.decls, ctx.deep)
}

/** A nested value (a field or element of a literal) flowing into its slot's
 * declared type `slot` (undefined: unknown, only its own type is safe). */
function nestedExact(expr: TsirExpr, slot: TsirType | undefined, ctx: Exactness): boolean {
  if (isPrimitiveType(typeOf(expr), { throughOption: true })) return true
  if (expr.k === "var" || expr.k === "call") return false
  return flowExact(expr, slot ?? typeOf(expr), ctx)
}

function sourcesExact(sources: ReadonlyArray<ObjectSource>, result: TsirType, ctx: Exactness): boolean {
  return sources.every((source) => {
    // The spread copies EVERY own key of its value: every key the value's type names must be a key of the type the
    // merge is recorded at, or the result holds an excess own key (`{ ...(n > 0 ? a : b) }` with `a: Rule` and
    // `b: NotedRule` is recorded as `Rule` and carries b's `note`; T-FLOW-05 review F2).
    if (source.k === "spread") return flowExact(source.value, undefined, ctx) && keysWithin(typeOf(source.value), result, ctx.decls, ctx.deep)
    if (source.k === "when") return sourcesExact(source.then, result, ctx) && sourcesExact(source.else, result, ctx)
    return !ctx.deep || source.fields.every((f) => nestedExact(f.value, slotType(result, f.name, ctx.decls), ctx))
  })
}

/** Whether the function writes into an object in place: a call of a
 * built-in that writes an operand on anything but a fresh temporary (`Object.assign(o,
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
      const call = writeCallOf(expr)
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
  // A value of a declared record type is an object record at runtime: a
  // non-record value never reaches a record type in verified code (T-P3-15,
  // `nonRecordFlow`), and at the program's boundary assumption 6 excludes one
  // (an array's `length`, a Map's `size` is not an own enumerable property).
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
 * field of a field, an array element, a function's parameter or result), where
 * only deep exactness excludes the excess key.
 *
 * Runs at EVERY flow site (`programFlows`, spec 005 §6.1), so it mirrors every
 * conversion that can fill a field with `none` (T-FLOW-04, D-02 Decision 6):
 * records of different declarations; a record into a union whose variant
 * record (matched by the discriminant, as the variant injection does) is a
 * different declaration, every absent optional field of that variant being a
 * path; arrays element-wise; options (wrapped, or looked through where a
 * narrowed option lands in its payload); functions with variance (a parameter
 * is converted from the target's parameter type to the value's: contravariant;
 * the result from the value's to the target's: covariant). Aliases are
 * resolved on both sides. T-FLOW-05's `convert.test.ts` pairs every absent-field
 * fill with this predicate. */
export function missingOnWidening(from: TsirType, to: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>, depth = 0): { readonly path: string; readonly nested: boolean } | undefined {
  if (depth > 16 || typeKey(from) === typeKey(to)) return undefined
  const src = unaliased(from, decls)
  const dst = unaliased(to, decls)
  if (typeKey(src) === typeKey(dst)) return undefined
  const below = (a: TsirType, b: TsirType, step: string): { readonly path: string; readonly nested: boolean } | undefined => {
    const inner = missingOnWidening(a, b, decls, depth + 1)
    return inner === undefined ? undefined : { path: `${step}.${inner.path}`, nested: true }
  }
  if (src.k === "ref" && dst.k === "ref") return widenDeclaration(src, dst, decls, depth)
  if (src.k === "array" && dst.k === "array") return below(src.elem, dst.elem, "[]")
  if (src.k === "fn" && dst.k === "fn") {
    for (let i = 0; i < Math.min(src.params.length, dst.params.length); i++) {
      const found = below(dst.params[i] as TsirType, src.params[i] as TsirType, `(param ${i + 1})`)
      if (found !== undefined) return found
    }
    return below(src.result, dst.result, "(result)")
  }
  if (dst.k === "option" && src.k === "option") return missingOnWidening(src.some, dst.some, decls, depth + 1)
  if (dst.k === "option") return missingOnWidening(src, dst.some, decls, depth + 1)
  if (src.k === "option") return missingOnWidening(src.some, dst, decls, depth + 1)
  return undefined
}

type RecordTypeDecl = Extract<TsirTypeDecl, { readonly k: "record" }>
type UnionTypeDecl = Extract<TsirTypeDecl, { readonly k: "union" }>

/** The target record's fields the source record lacks (an optional one is a path), then the fields both have. */
function widenRecord(source: RecordTypeDecl, target: RecordTypeDecl, decls: ReadonlyMap<string, TsirTypeDecl>, depth: number): { readonly path: string; readonly nested: boolean } | undefined {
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

/** The variant tag of a record: its own discriminant field when that is a string literal, else the tag it has as
 * the variant record of some union (a variant record does not hold its tag field). */
function tagOfRecord(record: RecordTypeDecl, tagField: string, decls: ReadonlyMap<string, TsirTypeDecl>): string | undefined {
  const own = record.fields.find((f) => f.name === tagField)?.type
  if (own?.k === "lit" && typeof own.value === "string") return own.value
  for (const decl of decls.values()) {
    const variant = decl.k === "union" ? decl.variants.find((v) => v.record === record.id) : undefined
    if (variant !== undefined) return variant.tag
  }
  return undefined
}

/** A record (or each variant of a union) into another declaration. */
function widenDeclaration(
  src: Extract<TsirType, { readonly k: "ref" }>,
  dst: Extract<TsirType, { readonly k: "ref" }>,
  decls: ReadonlyMap<string, TsirTypeDecl>,
  depth: number,
): { readonly path: string; readonly nested: boolean } | undefined {
  const source = decls.get(src.decl)
  const target = decls.get(dst.decl)
  if (source === undefined || target === undefined) return undefined
  if (target.k === "record") return source.k === "record" ? widenRecord(source, target, decls, depth) : undefined
  if (target.k !== "union") return undefined
  // The variant injection (`coerceValue`): a record of ANOTHER declaration lands in the union by the variant its
  // discriminant names, which is rebuilt field by field; the variant record of this very union is only wrapped.
  const sources: { readonly record: RecordTypeDecl; readonly tag: string | undefined }[] = []
  if (source.k === "record") sources.push({ record: source, tag: tagOfRecord(source, target.tagField, decls) })
  else if (source.k === "union") {
    for (const variant of source.variants) {
      const record = decls.get(variant.record)
      if (record?.k === "record") sources.push({ record, tag: variant.tag })
    }
  }
  for (const { record, tag } of sources) {
    if (target.variants.some((v) => v.record === record.id)) continue
    for (const variant of (target as UnionTypeDecl).variants) {
      if (tag !== undefined && variant.tag !== tag) continue
      const into = decls.get(variant.record)
      const found = into?.k === "record" ? widenRecord(record, into, decls, depth) : undefined
      if (found !== undefined) return found
    }
  }
  return undefined
}

const NIL_KINDS: ReadonlySet<string> = new Set(["undef", "null", "void"])

/** What a value of `type` is at runtime when that is NOT an object record
 * (T-P3-15), or undefined when its values are object records (a record or a
 * union of records) or the type is not known here. */
function nonRecordKind(type: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>): string | undefined {
  switch (type.k) {
    case "array":
    case "tuple":
      return "an array"
    case "str":
      return "a string"
    case "num":
      return "a number"
    case "bool":
      return "a boolean"
    case "bigint":
      return "a bigint"
    case "undef":
    case "null":
    case "void":
      return `\`${type.k === "null" ? "null" : "undefined"}\``
    case "lit":
      return typeof type.value === "string" ? "a string" : typeof type.value === "number" ? "a number" : "a boolean"
    case "map":
      return "a Map"
    case "set":
      return "a Set"
    case "fn":
      return "a function"
    case "lib":
      return `a library value (${type.model})`
    case "opaque":
      return "an opaque value (a type outside the verified subset)"
    case "option":
      return undefined
    case "ref":
      return decls.get(type.decl)?.k === "enum" ? "an enum member (a string or a number)" : undefined
  }
}

/** Where a value of type `from` flowing into a place of type `to` holds a value
 * whose runtime kind is not an object record at a type naming a declared
 * record (T-P3-15): `const v: Len = xs` with `interface Len { length: number }`
 * and `xs: number[]` (also `string`, `Map`, `Set`, a function, a number:
 * structural typing only asks for the properties the record names). `path`
 * locates it below the value (a field, `[]` an element, `(param n)` /
 * `(result)` a function's); `kind` names the runtime kind. Visits what the
 * static types relate: records field by field (union variants each), arrays
 * and tuples element-wise, options, Map / Set components, functions
 * (parameters contravariantly, the result covariantly), library type
 * arguments. */
export function nonRecordFlow(from: TsirType, to: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>, depth = 0): { readonly path: string; readonly kind: string } | undefined {
  if (depth > 16 || typeKey(from) === typeKey(to)) return undefined
  const src = unaliased(from, decls)
  const dst = unaliased(to, decls)
  const inner = (a: TsirType, b: TsirType, step: string): { readonly path: string; readonly kind: string } | undefined => {
    const found = nonRecordFlow(a, b, decls, depth + 1)
    return found === undefined ? undefined : { path: found.path === "" ? step : `${step}.${found.path}`, kind: found.kind }
  }
  if (dst.k === "option") {
    if (NIL_KINDS.has(src.k)) return undefined
    return nonRecordFlow(src.k === "option" ? src.some : src, dst.some, decls, depth + 1)
  }
  // An option narrowed away (`r!`, a checked `r !== undefined`): its payload.
  if (src.k === "option") return nonRecordFlow(src.some, dst, decls, depth + 1)
  const targetDecl = dst.k === "ref" ? decls.get(dst.decl) : undefined
  if (targetDecl?.k === "record" || targetDecl?.k === "union") {
    const kind = nonRecordKind(src, decls)
    if (kind !== undefined) return { path: "", kind }
    if (targetDecl.k !== "record" || src.k !== "ref") return undefined
    const sourceDecl = decls.get(src.decl)
    if (sourceDecl?.k === "union") {
      for (const variant of sourceDecl.variants) {
        const found = nonRecordFlow({ k: "ref", decl: variant.record }, dst, decls, depth + 1)
        if (found !== undefined) return found
      }
      return undefined
    }
    if (sourceDecl?.k !== "record") return undefined
    for (const slot of targetDecl.fields) {
      const own = sourceDecl.fields.find((f) => f.name === slot.name)
      const found = own === undefined ? undefined : inner(fieldValueType(own), fieldValueType(slot), slot.name)
      if (found !== undefined) return found
    }
    return undefined
  }
  const elems = (t: TsirType, count: number): readonly TsirType[] | undefined =>
    t.k === "array" ? Array.from({ length: count }, () => t.elem) : t.k === "tuple" ? t.elems : undefined
  if ((src.k === "array" || src.k === "tuple") && (dst.k === "array" || dst.k === "tuple")) {
    const count = Math.max(src.k === "tuple" ? src.elems.length : 1, dst.k === "tuple" ? dst.elems.length : 1)
    const a = elems(src, count) ?? []
    const b = elems(dst, count) ?? []
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      const found = inner(a[i] as TsirType, b[i] as TsirType, "[]")
      if (found !== undefined) return found
    }
    return undefined
  }
  if (src.k === "map" && dst.k === "map") return inner(src.key, dst.key, "(key)") ?? inner(src.value, dst.value, "(value)")
  if (src.k === "set" && dst.k === "set") return inner(src.elem, dst.elem, "(element)")
  if (src.k === "fn" && dst.k === "fn") {
    // The place's caller passes its arguments to the value's parameters.
    for (let i = 0; i < Math.min(src.params.length, dst.params.length); i++) {
      const found = inner(dst.params[i] as TsirType, src.params[i] as TsirType, `(param ${i + 1})`)
      if (found !== undefined) return found
    }
    return inner(src.result, dst.result, "(result)")
  }
  if (src.k === "lib" && dst.k === "lib" && src.model === dst.model) {
    for (let i = 0; i < Math.min(src.args.length, dst.args.length); i++) {
      const found = inner(src.args[i] as TsirType, dst.args[i] as TsirType, `(type argument ${i + 1})`)
      if (found !== undefined) return found
    }
  }
  return undefined
}

/** A short rendering of a type for a finding. */
export function describeType(type: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>, depth = 0): string {
  if (depth > 4) return "…"
  switch (type.k) {
    case "ref":
      return decls.get(type.decl)?.name ?? type.decl
    case "array":
      return `${describeType(type.elem, decls, depth + 1)}[]`
    case "option":
      return `${describeType(type.some, decls, depth + 1)} | ${type.none === "null" ? "null" : "undefined"}`
    case "fn":
      return `(${type.params.map((p) => describeType(p, decls, depth + 1)).join(", ")}) => ${describeType(type.result, decls, depth + 1)}`
    case "lit":
      return JSON.stringify(type.value)
    case "num":
      return "number"
    case "str":
      return "string"
    case "bool":
      return "boolean"
    case "map":
      return `Map<${describeType(type.key, decls, depth + 1)}, ${describeType(type.value, decls, depth + 1)}>`
    case "set":
      return `Set<${describeType(type.elem, decls, depth + 1)}>`
    default:
      return type.k
  }
}

// --- Interim library flow facts (T-FLOW-04; deleted by T-FLOW-06) ---------------
// The library rules of T-P3-15 as the parameter types the model calls its callbacks
// and operands at. Since T-BLT-02 they are the catalogue row's `callbacks` and
// `valueArgs` facts, read per canonical OWNER (C03.4: an `Array`, a `Map` and a `Set`
// `forEach` pass different parameters; the rules used to be keyed by the member name
// alone). T-FLOW-06 moves this reader into `@ts-lean/tsir`'s `builtins/flow-facts.ts`.

type FnType = Extract<TsirType, { readonly k: "fn" }>

/** What a receiver of an owner gives the callback parameters: its element (an array's, a tuple's
 * when they all agree, a Set's, a Map's value) and its key (a Map's key, a Set's element). An owner
 * whose receiver is not of the matching TSIR kind (a typed array, an iterator) has none: its
 * callbacks stay opaque, related at lowering against the resolved signature (`lower/call-flows.ts`). */
function receiverParts(owner: string, self: TsirType): { readonly element: TsirType | undefined; readonly value: TsirType | undefined; readonly key: TsirType | undefined } | undefined {
  if (owner === "Array" && (self.k === "array" || self.k === "tuple")) {
    // A tuple whose elements differ has no single element type: its callback stays opaque.
    const element = self.k === "array" ? self.elem : self.elems.every((e) => typeKey(e) === typeKey(self.elems[0] as TsirType)) ? self.elems[0] : undefined
    return { element, value: undefined, key: undefined }
  }
  if (owner === "Map" && self.k === "map") return { element: self.value, value: self.value, key: self.key }
  if (owner === "Set" && self.k === "set") return { element: self.elem, value: undefined, key: self.elem }
  return undefined
}

/** The calling types of a library call's arguments (T-P3-15), from the catalogue row of the
 * call: a callback receives what its `callbacks` fact names (`element`, `key`, `value`, `index`
 * (a number), `receiver`, `accumulator` (the call's result)); `map`'s callback result is an element
 * of the result, a fold's accumulator is the call's result, and its seed (`valueArgs` into
 * `accumulator`) flows into it; `concat`'s arguments (`valueArgs` into `resultElement` with a
 * `spread`) are arrays of the result. A callback is typed by its `fn` calling type (the callback
 * may be a lambda or any function value); its result is the callback's own declared one wherever
 * the member relates it to nothing (and for `flatMap`, whose callback result is flattened into
 * the result: not an element). Every other argument and member is `undefined`: opaque, related at
 * lowering against the resolved signature (`lower/call-flows.ts`). */
function interimParameterTypes(call: Extract<TsirExpr, { k: "libCall" | "extCall" }>): readonly (TsirType | undefined)[] | undefined {
  const builtin = builtinCallOf(call)
  const receiver = (call as { readonly receiver?: TsirExpr | null }).receiver ?? null
  if (builtin === undefined || receiver === null) return undefined
  const self = typeOf(receiver)
  if (self === undefined) return undefined
  const out: (TsirType | undefined)[] = call.args.map(() => undefined)
  const parts = receiverParts(builtin.ref.owner, self)
  if (parts === undefined) return out
  const result = call.type
  const { callbacks, valueArgs } = builtin.row.facts
  for (const flow of callbacks) {
    const arg = call.args[flow.arg]
    const callback = arg === undefined ? undefined : typeOf(arg)
    if (callback?.k !== "fn") continue
    const params: TsirType[] = []
    for (const source of flow.params) {
      const type =
        source === "element" ? parts.element
        : source === "value" ? parts.value
        : source === "key" ? parts.key
        : source === "index" ? ({ k: "num" } as TsirType)
        : source === "receiver" ? self
        : result // "accumulator" and "result": the call's result
      if (type === undefined) break
      params.push(type)
    }
    if (params.length !== flow.params.length) continue
    const calling: FnType = {
      k: "fn",
      params,
      result: flow.spread !== undefined || flow.result === null ? callback.result : flow.result === "resultElement" ? (result.k === "array" ? result.elem : callback.result) : result,
      throws: callback.throws,
    }
    out[flow.arg] = calling
  }
  for (const flow of valueArgs) {
    if (flow.into === "accumulator") {
      if (call.args[flow.arg] !== undefined) out[flow.arg] = result
    } else if (flow.into === "resultElement" && flow.spread !== undefined) {
      // `concat` flattens an array argument one level and appends any other.
      const item = result.k === "array" ? result.elem : undefined
      call.args.forEach((arg, i) => {
        if (i < flow.arg || (!flow.rest && i > flow.arg)) return
        const t = typeOf(arg)
        out[i] = t === undefined ? undefined : t.k === "array" || t.k === "tuple" ? result : item
      })
    }
  }
  return out
}

/** Interim (T-FLOW-04, deleted by T-FLOW-06): the T-P3-15 library rules as parameter types. */
export const interimLibraryFlowFacts: LibraryFlowFacts = { parameterTypes: interimParameterTypes }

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

  // Every place a value lands in a declared type, enumerated ONCE for the whole program (the `v:` signature
  // table spans modules): exactness has no position list of its own (T-FLOW-04, D-02 Decision 5).
  const flows = programFlows(program, interimLibraryFlowFacts)
  const sitesOf = (decl: DeclId): readonly FlowSite[] => flows.get(decl)?.sites ?? []

  /** Check every reflective read and every spread in one body, and both predicates at every flow site. */
  const checkBody = (
    decl: DeclId,
    visit: (visitor: TsirVisitor) => void,
    shallowCtx: Exactness,
    deepCtx: Exactness,
    declaredExact: ReadonlySet<LocalId>,
  ): void => {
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
    // A value whose runtime kind is not an object record, in a place typed at
    // a declared record (T-P3-15): refused whatever its origin. JavaScript's
    // spread of it copies none of the record's fields (an array's and a
    // string's `length`, a function's `name` are own but NON-enumerable, a
    // Map's or Set's `size` is inherited), so realm assumption 6 would be
    // credited for a false premise, and the translation has no conversion.
    // And a widening conversion reads the target's extra fields off the value
    // (T-P3-11): refused unless the value's key set is exactly its type's.
    // Both at EVERY site, `checkOnly` ones included (`castTo`).
    const reported = new Set<string>()
    const report = (message: string): void => {
      if (reported.has(message)) return
      reported.add(message)
      violations.push({ decl, code: "TSL-E305", message })
    }
    for (const site of sitesOf(decl)) {
      const found = nonRecordFlow(site.value.type, site.to, decls)
      if (found !== undefined) {
        const at = found.path === "" ? "" : ` at \`${found.path}\``
        report(`structural flow of ${describeValue(site.value)} into ${describeType(site.to, decls)}${at}: the value there is ${found.kind}, not an object record, so the record's declared fields are not its own enumerable data properties (a spread copies none of them) and the translation has no conversion to it (spec 007 R-Exact, T-P3-15)`)
      }
      const missing = missingOnWidening(site.value.type, site.to, decls)
      if (missing === undefined || flowExact(site.value, undefined, missing.nested ? deepCtx : shallowCtx)) continue
      const target = site.to.k === "ref" ? decls.get(site.to.decl)?.name ?? site.to.decl : site.to.k
      report(`widening of ${describeValue(site.value)} to ${target} reads \`${missing.path}\`, which the value's declared type does not have: an excess own key of the value would supply it (spec 007 R-Exact)`)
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
    checkBody(fn.id, (visitor) => walkStmts(fn.body, visitor), shallowCtx, deepCtx, declaredExact)
    exactLocalsByFn.set(fn.id, shallow)
  }
  // A module constant's initializer reflects too (`const K = Object.keys(X)`):
  // it has no locals, only the exact-result functions.
  for (const constant of constants) {
    const none: Members<LocalId> = { has: () => false }
    checkBody(constant.id, (visitor) => walkExpr(constant.value, visitor), { locals: none, fns: shallowFns, deep: false, decls }, { locals: none, fns: deepFns, deep: true, decls }, new Set())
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
