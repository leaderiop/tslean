import { addReaching, alignFunctionParams, allFields, channelTypes, deeper, exprParts, fieldValueType, isDateMember, isPrimitiveType, isUnknownType, iteratedElementOf, memberKindOf, onChannel, programFlows, pushAll, recordOf, recordsOf, settle, stmtParts, unaliased, walked, walkExpr, walkStmts, type FlowSite, type TsirVisitor, type DeclId, type LocalId, type ObjectSource, type SourceSpan, type TsirExpr, type TsirFunction, type TsirProgram, type TsirStmt, type TsirConst, type TsirField, type TsirModule, type TsirTag, type TsirType, type TsirTypeDecl, type Walk, typeKey as keyOfType, forEachNode, isShareable, mergesOf, metAgain, type Channel, type HandedByRow } from "@ts-lean/tsir"
import { BUILTIN_FLOW_FACTS, builtinCallOf, formOfValue, readByIndex, type BuiltinFacts } from "@ts-lean/tsir/builtins"
import { identitySources, isFreshStorage, restrictsItsOperand, valueShape, writeCallOf } from "../value-sources.ts"
import { writtenType } from "../lower/receiver-mutation.ts"
import { REALM_ASSUMPTIONS } from "./realm.ts"
import { PROTOTYPE_KEYS } from "../prototype-keys.ts"
import { ASKED_BY, holdsNothing, kindAnswers, kindsAsked, kindsGivenUp, PLAIN_NAMES, testedBy, type KindAsked } from "./value-kind.ts"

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
 * call, the catalogue's `BUILTIN_FLOW_FACTS`), whatever the value's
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

/** One reflective read: the value read, and whether the read descends into
 * nested values (`JSON.stringify` serializes every nested own key). */
interface ReflectiveRead {
  readonly value: TsirExpr
  readonly deep: boolean
}

/** The reflective reads a call performs, from the catalogue row's
 * `facts.reflects` (D-03 §7, T-BLT-05): `receiverOrArg0` is the receiver the
 * lowering keeps, else `args[0]` (`hasOwnProperty`, `JSON.stringify`);
 * `arg0` is `args[0]` only (`Object.keys(p)` lowers, through `lowerOpaqueCall`,
 * to an `extCall` that keeps no receiver; so do `Object.hasOwn` and `Reflect.has`);
 * `restArgs` is every argument
 * after the first (`Object.assign` reflects its SOURCES; its target is a
 * write, TSL-E313, `facts.writes`). `deep` is the fact's: `JSON.stringify`
 * serializes every nested own key. Keyed by resolved origin through
 * `builtinCallOf`, never by callee text (ADR-EL-005). */
function reflectiveReads(expr: TsirExpr): readonly ReflectiveRead[] {
  // `Object.entries(o)` of a string-keyed plain object (T-P6-46): the reflected key set is the carrier's, nothing static.
  // `Object.hasOwn(o, k)` of one is judged by itself (`seesHiddenKeys`).
  const form = expr.k === "libCall" ? formOfValue(expr.form) : undefined
  if (form?.reflectsCarrierKeys === true || form?.seesHiddenKeys === true) return []
  const call = builtinCallOf(expr)
  const reflects = call?.row.facts.reflects
  if (reflects === undefined || reflects === null || (expr.k !== "libCall" && expr.k !== "extCall")) return []
  const deep = reflects.deep
  if (reflects.operand === "restArgs") return expr.args.slice(1).map((value) => ({ value, deep }))
  const receiver = (expr as { readonly receiver?: TsirExpr | null }).receiver ?? null
  const value = reflects.operand === "arg0" ? expr.args[0] : (receiver ?? expr.args[0])
  return value === undefined ? [] : [{ value, deep }]
}

/** The expressions that make a list or an object by themselves. */
const MADE_KINDS: ReadonlySet<TsirExpr["k"]> = new Set(["array", "object", "spreadUpdate", "spreadMerge"])

/** Whether `expr` makes a string-keyed plain object, by an object literal of that type or by `Object.fromEntries`: each key it has is enumerable. */
const makesPlainObject = (expr: TsirExpr): boolean => expr.k === "libCall" && formOfValue(expr.form)?.makesPlainObject === true

/** The names, locals and constants, whose value `visit` uses other than to read a string-keyed plain object: an element of it, or its own keys. Such a use can
 * give the object to code that defines a key which is not enumerable: `Object.defineProperty` is refused in the program (TSL-E310), and an external may call it. */
function givenAway(visit: (visitor: TsirVisitor) => void): ReadonlySet<string> {
  const read = new Set<TsirExpr>()
  const given = new Set<string>()
  visit({
    // A node is visited before its operands.
    expr: (expr) => {
      if (expr.k === "index") read.add(expr.arr)
      const form = expr.k === "libCall" ? formOfValue(expr.form) : undefined
      if (expr.k === "libCall" && (form?.reflectsCarrierKeys === true || form?.seesHiddenKeys === true)) read.add(expr.args[0]!)
      if (expr.k === "var" && !read.has(expr)) given.add(String(expr.ref))
    },
  })
  return given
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

/** The type each name of a set of locals or constants is declared at. */
type DeclaredAt = Pick<ReadonlyMap<string, TsirType>, "get" | "has">

const typeOf = (expr: TsirExpr): TsirType | undefined => (expr as { readonly type?: TsirType }).type

/** Same static type (canonical encoding). A value that is not a fresh literal
 * and flows into a place declared at another type may carry keys that type
 * does not name (`const narrow: Point = wide`, `wide = { x, y, z }`; T-P3-08):
 * a fresh literal is exempt, TypeScript's excess-property check rejects the
 * extra key there. */
function sameType(a: TsirType | undefined, b: TsirType | undefined): boolean {
  return a !== undefined && b !== undefined && keyOfType(a) === keyOfType(b)
}

/** Whether a value whose own keys are those of `from` has those of `to`, nested values included for the deep reading: one type, or
 * two whose records declare the same fields in the same order, as `{ n?: T }` and `{ n?: T | undefined }` do, two records since
 * T-P6-277. What `JSON.stringify` or `Object.keys` reads of the value is then what it reads at its own type. Except of an
 * instance of a class, whose `toJSON` is no field: at another record nothing says that `JSON.stringify` calls it. */
const sameKeys = (from: TsirType | undefined, to: TsirType | undefined, ctx: Pick<Exactness, "deep" | "decls" | "classes">): boolean => walked(sameKeysOf(from, to, ctx, new RelatedPairs()))

function* sameKeysOf(from: TsirType | undefined, to: TsirType | undefined, ctx: Pick<Exactness, "deep" | "decls" | "classes">, pairs: RelatedPairs): Walk<boolean> {
  if (from === undefined || to === undefined) return false
  const [a, b] = [unaliased(from, ctx.decls), unaliased(to, ctx.decls)]
  if (sameType(a, b)) return true
  const each = function* (as: readonly TsirType[], bs: readonly (TsirType | undefined)[]): Walk<boolean> {
    for (const [i, type] of as.entries()) if (!(yield* deeper(sameKeysOf(type, bs[i], ctx, pairs)))) return false
    return true
  }
  if (a.k === "option" && b.k === "option") return a.none === b.none && (yield* each([a.some], [b.some]))
  if (a.k === "array" && b.k === "array") return yield* each([a.elem], [b.elem])
  if (a.k === "tuple" && b.k === "tuple") return yield* each(a.elems, b.elems)
  if (a.k !== "ref" || b.k !== "ref" || (ctx.deep && ctx.classes.has(a.decl))) return false
  // A pair met again is being compared above, and one part that differs makes the whole answer `false`.
  if (!pairs.firstVisit(a, b)) return true
  const [source, target] = [ctx.decls.get(a.decl), ctx.decls.get(b.decl)]
  if (source?.k === "record" && target?.k === "record") {
    const [keys, wanted] = [allFields(source), allFields(target)]
    if (keys.length !== wanted.length || !keys.every((field, i) => field.name === wanted[i]!.name && field.optional === wanted[i]!.optional)) return false
    return !ctx.deep || (yield* each(keys.map((f) => f.type), wanted.map((f) => f.type)))
  }
  if (source?.k === "union" && target?.k === "union") {
    const recordOfTag = (tag: TsirTag): TsirType | undefined => {
      const at = target.variants.find((variant) => variant.tag === tag)
      return at === undefined ? undefined : { k: "ref", decl: at.record }
    }
    return source.tagField === target.tagField && (yield* each(source.variants.map(({ record }) => ({ k: "ref", decl: record })), source.variants.map(({ tag }) => recordOfTag(tag))))
  }
  return source?.k === "typeofUnion" && target?.k === "typeofUnion" && (yield* each(source.members, target.members))
}

/** What a flow check knows: the exact locals / functions for the shallow
 * reading (own keys of the value itself) or the deep one (own keys of every
 * nested value, `JSON.stringify`). */
interface Exactness {
  /** The exact locals, each with the type it is declared at. */
  readonly locals: DeclaredAt
  readonly fns: Members<string>
  /** The exact module constants (`exactConstants`, T-P6-24), each with its type. */
  readonly consts: DeclaredAt
  readonly deep: boolean
  readonly decls: ReadonlyMap<string, TsirTypeDecl>
  /** The records of the program's classes (`classRecords`). */
  readonly classes: ReadonlySet<string>
}

/** The records an instance has: those a constructor (`Class.constructor`, T-P6-09) returns. A class without one is not constructed. */
const classRecords = (functions: readonly TsirFunction[]): ReadonlySet<string> =>
  new Set(functions.flatMap((fn) => (fn.id.endsWith(".constructor") && fn.result.k === "ref" ? [fn.result.decl] : [])))

/** Every value of the type is primitive, so it has no key that the type does not show: also of a union of texts (an `enum`) and of a union of
 * primitive types (T-P6-339). */
function hasNoKeys(type: TsirType | undefined, decls: ReadonlyMap<string, TsirTypeDecl>): boolean {
  if (type === undefined) return false
  if (type.k === "option") return hasNoKeys(type.some, decls)
  const decl = type.k === "ref" ? decls.get(type.decl) : undefined
  return isPrimitiveType(type) || decl?.k === "enum" || (decl?.k === "typeofUnion" && decl.members.every((member) => hasNoKeys(member, decls)))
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
  if (typeKey(from) === typeKey(to) || hasNoKeys(from, decls)) return true
  if (depth > 16) return false
  if (to.k === "option") return keysWithin(from.k === "option" ? from.some : from, to.some, decls, deep, depth + 1)
  if (from.k === "array" && to.k === "array") return !deep || keysWithin(from.elem, to.elem, decls, deep, depth + 1)
  const source = recordOf(from, decls)
  const target = recordOf(to, decls)
  if (source === undefined || target === undefined) return false
  const slots = allFields(target)
  return allFields(source).every((field) => {
    const slot = slots.find((f) => f.name === field.name)
    return slot !== undefined && (!deep || keysWithin(fieldValueType(field), fieldValueType(slot), decls, deep, depth + 1))
  })
}

/** The type a literal lands at: the flow's target (under an option, its
 * payload), or the literal's own type when there is no target. */
function landing(target: TsirType | undefined, own: TsirType): TsirType {
  if (target === undefined) return own
  return target.k === "option" ? target.some : target
}

/** The record of a union with a record member (T-P6-108), under aliases and an option; `undefined` for any other type. */
function recordMemberType(type: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>): TsirType | undefined {
  const at = unaliased(type, decls)
  const held = at.k === "option" ? unaliased(at.some, decls) : at
  const union = held.k === "ref" ? decls.get(held.decl) : undefined
  const record = union?.k === "typeofUnion" ? recordMemberOf(union, decls) : undefined
  return record === undefined ? undefined : { k: "ref", decl: record.id }
}

/** The declared types of the fields of the record `type` names, by name. A constant that the record leaves out has none: its value nests nothing. */
export function slotTypes(type: TsirType | undefined, decls: ReadonlyMap<string, TsirTypeDecl>): ReadonlyMap<string, TsirType> {
  const slots = new Map<string, TsirType>()
  for (const field of recordOf(type, decls)?.fields ?? []) if (!slots.has(field.name)) slots.set(field.name, fieldValueType(field))
  return slots
}

/** Whether each value written into a field of a record `into` is exact at the type of that field. */
function fieldsExact(fields: readonly { readonly name: string; readonly value: TsirExpr }[], into: TsirType | undefined, ctx: Exactness): boolean {
  const slots = slotTypes(into, ctx.decls)
  return fields.every((f) => nestedExact(f.value, slots.get(f.name), ctx))
}

/** Whether `expr` evaluates to an exact value when it flows into a place of
 * type `target` (`undefined`: the value's own type, no widening).
 *
 * Shallow: an allocation in verified code (object or array literal), a spread
 * construction over exact values (at a target whose record names every field
 * of its own type, `keysWithin`), a conditional / logical choice between exact
 * values, an exact local, an exact module constant (`exactConstants`, T-P6-24),
 * or the result of a same-program function in `fns`. A parameter, a field or
 * index read, any other module constant, a cast, and every external or library
 * call are unknown origins.
 *
 * Deep adds: every nested value of a literal is primitive-typed or itself a
 * deeply exact literal. A nested local or call is refused: the field's
 * declared type is not visible here, so a widening cannot be excluded.
 *
 * At a union with a record member (`string | Options`, T-P6-108) a value is judged at that record; a value of another
 * member's kind (`b ? s : { text: s }`) is no record there, so it holds no excess key. */
function flowExact(expr: TsirExpr, given: TsirType | undefined, ctx: Exactness): boolean {
  const target = given === undefined ? undefined : recordMemberType(given, ctx.decls) ?? given
  if (target !== given && ((kind) => kind !== undefined && kind !== "record")(memberKindOf(typeOf(expr)!, (id) => ctx.decls.get(id)?.k))) return true
  if (ctx.deep && hasNoKeys(typeOf(expr), ctx.decls)) return true
  // A local and a result of this type are known for what the computation gives (`madeExact`), not for its own keys.
  if (channelsOf(typeOf(expr), ctx.decls) !== undefined) return false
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
      // That check is against the target's TypeScript type, whose keys are its record's fields for an interface. A record
      // class's are not: its type also has its methods, which the record leaves out, so a literal that must name them
      // (`{ n: 3, m: () => 1 }` returned as `Tag`) carries own keys the record drops (T-P6-05 review F2). A literal whose
      // own record names a field the target record does not declare is not exact there.
      if (recordOf(into, ctx.decls) !== undefined && !keysWithin({ k: "ref", decl: expr.decl }, into, ctx.decls, false)) return false
      return !ctx.deep || fieldsExact(expr.fields, into, ctx)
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
      return spreadInto(expr, target, ctx) && flowExact(expr.base, undefined, ctx) && (!ctx.deep || fieldsExact(expr.fields, into, ctx))
    }
    case "spreadMerge":
      return spreadInto(expr, target, ctx) && (unionMerge(expr, ctx.decls)?.every((way) => sourcesExact(way.sources, way.type, ctx)) ?? sourcesExact(expr.sources, landing(target, expr.type), ctx))
    case "var": {
      const ref = String(expr.ref)
      const declared = ref.startsWith("l:") ? ctx.locals.get(ref) : ref.startsWith("v:") ? ctx.consts.get(ref) : undefined
      return declared !== undefined && keyClaim(declared, expr.type, ctx.decls, ctx.deep) === undefined && (target === undefined || sameKeys(typeOf(expr), target, ctx))
    }
    case "call":
      return ctx.fns.has(String(expr.callee)) && (target === undefined || sameKeys(typeOf(expr), target, ctx))
    default:
      return false
  }
}

/** What a computation of type `type` succeeds and fails with; `undefined` for any other type. */
const channelsOf = (type: TsirType | undefined, decls: ReadonlyMap<string, TsirTypeDecl>): ReturnType<typeof channelTypes> =>
  type === undefined ? undefined : channelTypes(unaliased(type, decls))

/** Whether each value that the computation `expr` can have on `channel` is exact at `to`, the type of that channel where the computation is
 * used (T-P6-342): what a row was given, what the function of a row or a generator returns, and what the computations that a row runs have
 * there (`onChannel`). A name and a call of a function of the program are judged where they are made (`madeExact`), on both channels at
 * once. Any other computation (a parameter, one of a library, one of another type) is an unknown origin. */
function channelExact(expr: TsirExpr, channel: Channel, to: TsirType, ctx: Exactness): boolean {
  const own = channelsOf(typeOf(expr), ctx.decls)?.[channel]
  if (own === undefined) return false
  // No value is on a channel of `never`, whatever the row that runs the computation has there.
  if (own.k === "lib" && own.model === "lib:ts/never#type") return true
  if (!sameKeys(own, to, ctx)) return false
  if (expr.k === "cond") return channelExact(expr.then, channel, own, ctx) && channelExact(expr.else, channel, own, ctx)
  if (expr.k === "var") return sameType(ctx.locals.get(String(expr.ref)), expr.type)
  if (expr.k === "call") return ctx.fns.has(String(expr.callee))
  const isExact = (value: TsirExpr): boolean => hasNoKeys(own, ctx.decls) || flowExact(value, own, ctx)
  return expr.k === "libCall" && onChannel(expr, channel)?.every(({ k, value }) => {
    if (k === "argument") return isExact(value)
    if (k === "computation") return channelExact(value, channel, own, ctx)
    if (value.k !== "lambda") return false
    return lambdaReturns(value).every((returned) => (k === "run" ? channelExact(returned, channel, own, ctx) : isExact(returned)))
  }) === true
}

/** Whether a local or a result of type `to` that `expr` is given holds an exact value, or a computation with exact values on both channels.
 * No key of a computation itself is known: nothing else asks for one (`flowExact`). */
function madeExact(expr: TsirExpr, to: TsirType, ctx: Exactness): boolean {
  const channels = channelsOf(to, ctx.decls)
  return channels === undefined ? flowExact(expr, to, ctx) : channelExact(expr, "success", channels.success, ctx) && channelExact(expr, "failure", channels.failure, ctx)
}

/** The first gap of a widening that exactness does not excuse: a gap at the value needs the value shallowly exact, one
 * below it deeply, and both are judged (T-P6-83). `exact` judges the value at one of the two readings. */
function unexcusedGap(gap: Widening, exact: (deep: boolean) => boolean): string | undefined {
  if (!exact(gap.nested)) return gap.path
  return gap.below === undefined || exact(true) ? undefined : gap.below
}

/** The gap of a function landing at a function type `to` whose result is wider than its own (a `map<NotedRule>` /
 * `flatMap<NotedRule>` callback), or whose parameter is wider than what it is called with, that an excess own key could supply, or
 * `undefined` when none can. `first` is the widening's own first path, the answer when nothing is excused.
 *
 * The result of a lambda (D-02 Decision 6, R-Exact; T-FLOW-30, C01.24). The values that reach it are its returns
 * (an expression body, each `return` of a block body; a nested lambda's returns are its own), and each is judged by `flowExact` at the lambda's
 * own result type, the place the conversion to the calling type's result reads from (for a `flatMap` array arm, that
 * array: every item is read for the element's missing fields). The lambda expression itself
 * is no allocation, so this is the only way it is exact.
 *
 * A parameter takes its value from the caller. A row of `Effect` calls the function with what a computation gives, `handed`, which is
 * judged (`channelExact`, T-P6-342); of any other caller nothing is known. */
function functionGap(value: TsirExpr, to: TsirType, first: string, shallow: Exactness, deep: Exactness, handed: HandedByRow | undefined): string | undefined {
  const src = unaliased(typeOf(value)!, shallow.decls)
  const dst = unaliased(to, shallow.decls)
  if (src.k !== "fn" || dst.k !== "fn") return first
  const taken = alignFunctionParams(src, dst).flatMap((pair) => missingOnWidening(pair.dst, pair.src, shallow.decls) ?? [])
  const computed = handed === undefined ? undefined : channelsOf(typeOf(handed.of), shallow.decls)?.[handed.channel]
  if (taken.some((gap) => unexcusedGap(gap, (nested) => computed !== undefined && channelExact(handed!.of, handed!.channel, computed, nested ? deep : shallow)) !== undefined)) return first
  // The conversion reads the result's missing fields off the value AFTER it landed at the lambda's own result type, so
  // each return is judged there (a `NotedRule` local returned through `(r): Rule => n` keeps its `note`, which the
  // translation drops and refills with `none`), at the depth of each of the result's gaps (`[].note` reads inside the items).
  const gap = missingOnWidening(src.result, dst.result, shallow.decls)
  if (gap === undefined) return taken.length === 0 ? first : undefined
  const returns = value.k === "lambda" ? lambdaReturns(value) : []
  if (returns.length === 0) return first
  const open = unexcusedGap(gap, (nested) => returns.every((ret) => flowExact(ret, src.result, nested ? deep : shallow)))
  if (open === undefined) return undefined
  return open === gap.path ? first : `(result).${open}`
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
  if (hasNoKeys(typeOf(expr), ctx.decls)) return true
  if (expr.k === "var" || expr.k === "call") return false
  return flowExact(expr, slot ?? typeOf(expr), ctx)
}

/** The ways through a merge that makes a tagged union, each with the record of its variant (T-P6-346): what a source gives is judged on each.
 * `undefined` for a merge that makes a record. */
function unionMerge(expr: Extract<TsirExpr, { k: "spreadMerge" }>, decls: ReadonlyMap<string, TsirTypeDecl>): ReturnType<typeof mergesOf> | undefined {
  return recordOf(expr.type, decls) === undefined ? mergesOf(expr.sources, expr.type, decls) : undefined
}

function sourcesExact(sources: ReadonlyArray<ObjectSource>, result: TsirType, ctx: Exactness): boolean {
  return sources.every((source) => {
    // The spread copies EVERY own key of its value: every key the value's type names must be a key of the type the
    // merge is recorded at, or the result holds an excess own key (`{ ...(n > 0 ? a : b) }` with `a: Rule` and
    // `b: NotedRule` is recorded as `Rule` and carries b's `note`; T-FLOW-05 review F2).
    if (source.k === "spread") return flowExact(source.value, undefined, ctx) && keysWithin(typeOf(source.value), result, ctx.decls, ctx.deep)
    if (source.k === "when") return sourcesExact(source.then, result, ctx) && sourcesExact(source.else, result, ctx)
    return !ctx.deep || fieldsExact(source.fields, result, ctx)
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
      if (call !== undefined && !(call.operand !== null && isFreshStorage(call.operand))) writes = true
      if (expr.k === "call" && mutators.has(String(expr.callee))) writes = true
    },
  })
  return writes
}

/** The names whose values are all that a local of type `type` is ever given, each read there as that type: `const y = x` after `isK1(x)`,
 * `b ? x : w`. The local holds the record such a name is stored as (T-P6-401), as it does in the model; a record inside it is converted,
 * so the deep reading does not ask. Empty: it is given something else. */
function renamedValues(defs: readonly TsirExpr[], type: TsirType): readonly string[] {
  const names = defs.flatMap(choices).map((value) => (value.k === "var" && typeKey(value.type) === typeKey(type) ? String(value.ref) : undefined))
  return names.every((name) => name !== undefined) ? names : []
}

/** The values one of which `expr` is. */
const choices = (expr: TsirExpr): readonly TsirExpr[] => (expr.k === "cond" ? [expr.then, expr.else].flatMap(choices) : [expr])

/** The type that all of these names are declared at; `undefined` when one is not exact, or when two differ: the model then converts one of
 * them, which can lose a key. */
function storedAlike(names: readonly (string | undefined)[], exact: Exactness["locals"]): TsirType | undefined {
  const [stored, ...others] = names.map((name) => (name === undefined ? undefined : exact.get(name as LocalId)))
  return stored !== undefined && others.every((other) => other !== undefined && typeKey(other) === typeKey(stored)) ? stored : undefined
}

const isExactName = (expr: TsirExpr, ctx: Exactness): boolean => expr.k === "var" && ctx.locals.has(String(expr.ref))

/** `members`, with each that is asked for given to `reads` ({@link settle}). */
const reading = (members: Members<string>, reads: (member: string) => void): Members<string> => ({ has: (member) => { reads(member); return members.has(member) } })

/** The declared type of each `let` of a function, and every value that each local is given. */
function localDefinitions(fn: TsirFunction): { readonly types: ReadonlyMap<LocalId, TsirType>; readonly defs: ReadonlyMap<LocalId, readonly TsirExpr[]> } {
  const types = new Map<LocalId, TsirType>()
  const defs = new Map<LocalId, TsirExpr[]>()
  const define = (local: LocalId, value: TsirExpr): void => {
    const known = defs.get(local)
    if (known === undefined) defs.set(local, [value])
    else known.push(value)
  }
  walkStmts(fn.body, {
    stmt: (statement) => {
      if (statement.k === "let") {
        types.set(statement.id, statement.type)
        if (statement.init !== null) define(statement.id, statement.init)
        return
      }
      if (statement.k === "assign" && statement.target.k === "local") {
        define(statement.target.local, statement.value)
      }
    },
  })
  return { types, defs }
}

/** The exact locals of one function: the greatest fixpoint of "every
 * definition (the `let` initializer and every whole-local assignment) is
 * exact at the local's declared type". Flow-insensitive, and a fixpoint rather
 * than one pass in source order, so an alias taken before a later rebinding
 * (in a loop) is not exact either. Parameters, `for…of` bindings and lambda
 * parameters have no definition here: never exact. */
function exactLocalsOf(fn: TsirFunction, fns: Members<string>, deep: boolean, mutators: ReadonlySet<string>, decls: ReadonlyMap<string, TsirTypeDecl>, classes: ReadonlySet<string>, consts: DeclaredAt): ReadonlyMap<LocalId, TsirType> {
  if (writesObjects(fn, mutators, deep)) return new Map()
  const { types, defs } = localDefinitions(fn)
  const exact = new Map([...types].filter(([local]) => defs.has(local)))
  const renamed = new Set<LocalId>()
  for (const local of deep ? [] : exact.keys()) {
    const stored = storedAlike(renamedValues(defs.get(local)!, types.get(local)!), exact)
    if (stored === undefined || keyClaim(stored, types.get(local)!, decls, deep) === undefined) continue
    exact.set(local, stored)
    renamed.add(local)
  }
  settle(exact.keys(), (local, reads) => {
    const type = exact.get(local)
    if (type === undefined) return false
    const read = <A>(ask: (name: LocalId) => A) => (name: string): A => { reads(name as LocalId); return ask(name as LocalId) }
    const ctx: Exactness = { locals: { has: read((name) => exact.has(name)), get: read((name) => exact.get(name)) }, fns, consts, deep, decls, classes }
    const defined = defs.get(local)!
    if (renamed.has(local) ? defined.flatMap(choices).every((def) => isExactName(def, ctx)) : defined.every((def) => madeExact(def, type, ctx))) return false
    return exact.delete(local)
  })
  return exact
}

/** The module constants that are exact origins (T-P6-24, spec 007 §6): a `const` whose initializer is an object
 * literal (a TSIR `object`: a literal with a spread lowers to a `spreadUpdate`/`spreadMerge`, which is not one), at
 * the constant's own type, with no `__proto__` member (it would set the prototype, not create a key), whose nested
 * values are exact for the deep reading, and which no code of the program writes. Its runtime key set is then the
 * literal's.
 *
 * Unwritten. Verified code writes no object it did not just allocate: the lowering refuses a receiver-mutating
 * built-in on anything but a fresh temporary (`TSL-E313`) and an interior assignment outside one unaliased `let`
 * shape (`TSL-E314`), and a refused declaration is code the model does not run. The module-state analysis
 * (`lower/module-init.ts`, `TSL-E244`) refuses every module-level object such code can reach and write, with every
 * declaration whose source names it (`TSL-E217`). Here, in addition, a constant is not exact when a body of the
 * program that writes objects (`writesObjects`, or a constant initializer with a write call) mentions it, directly or
 * through the declarations it mentions (a callee, a function value, another constant): the analysis stays sound on a
 * program that keeps such a body (the test-only extraction option that keeps what `TSL-E313`/`TSL-E314` refuse, a hand-built TSIR). */
function exactConstants(functions: readonly TsirFunction[], constants: readonly TsirConst[], deep: boolean, mutators: ReadonlySet<string>, decls: ReadonlyMap<string, TsirTypeDecl>): ReadonlyMap<string, TsirType> {
  const mentions = new Map<string, readonly string[]>()
  const writers: string[] = []
  for (const fn of functions) {
    mentions.set(fn.id, referencedDecls((visitor) => walkStmts(fn.body, visitor)).map((r) => r.id))
    if (writesObjects(fn, mutators, deep)) writers.push(fn.id)
  }
  for (const constant of constants) {
    mentions.set(constant.id, referencedDecls((visitor) => walkExpr(constant.value, visitor)).map((r) => r.id))
    let writes = false
    walkExpr(constant.value, {
      expr: (expr) => {
        const call = writeCallOf(expr)
        if (call !== undefined && !(call.operand !== null && isFreshStorage(call.operand))) writes = true
        if (expr.k === "call" && mutators.has(String(expr.callee))) writes = true
      },
    })
    if (writes) writers.push(constant.id)
  }
  // Everything a writer reaches through what it mentions, transitively.
  const reached = new Set<string>()
  const stack = [...writers]
  while (stack.length > 0) {
    const id = stack.pop() as string
    if (reached.has(id)) continue
    reached.add(id)
    for (const next of mentions.get(id) ?? []) stack.push(next)
  }
  const none: Members<string> = { has: () => false }
  // Only a literal is exact here: no local, call or constant is, so none is asked at another record (`classes`).
  const classes: ReadonlySet<string> = new Set()
  const out = new Map<string, TsirType>()
  for (const constant of constants) {
    const value = constant.value
    if (value.k !== "object" || reached.has(constant.id) || !sameType(constant.type, value.type)) continue
    if (value.fields.some((f) => f.name === "__proto__")) continue
    if (!flowExact(value, undefined, { locals: new Map(), fns: none, consts: new Map(), deep, decls, classes })) continue
    out.set(constant.id, constant.type)
  }
  return out
}

/** The greatest fixpoint of "every return value is exact at the declared
 * result type" over the program's functions: start from all, drop a function
 * with a non-exact return until nothing changes. Sound because a returned
 * value is built by a finite chain of returns that ends at a non-call
 * expression. */
function exactResultFunctions(functions: readonly TsirFunction[], deep: boolean, mutators: ReadonlySet<string>, decls: ReadonlyMap<string, TsirTypeDecl>, classes: ReadonlySet<string>, consts: DeclaredAt): Set<string> {
  const fns = new Set<string>(functions.map((fn) => fn.id))
  const byId = new Map(functions.map((fn) => [fn.id as string, fn] as const))
  settle(byId.keys(), (id, reads) => {
    if (!fns.has(id)) return false
    const fn = byId.get(id)!
    const known = reading(fns, reads)
    const locals = exactLocalsOf(fn, known, deep, mutators, decls, classes, consts)
    const returns: TsirExpr[] = []
    returnValues(fn.body, returns)
    if (returns.every((value) => madeExact(value, fn.result, { locals, fns: known, consts, deep, decls, classes }))) return false
    return fns.delete(id)
  })
  return fns
}

/** The records of the classes that an exact value may be an instance of (T-P6-395, T-P6-812): the type the value is held at does not
 * name them, and its methods and get accessors are no keys of the value. An exact value is built in the program, so its locals and its
 * calls lead to every constructor that can have built it; a value nested in a literal is never a call or a name (`nestedExact`), and a
 * spread copies own keys only. `owner` has the locals of `value`.
 *
 * With a `channel`, `value` is a computation and the values are those that it can have there (T-P6-342), followed as `channelExact` judges
 * them. */
function classesOfExact(value: TsirExpr, channel: Channel | undefined, owner: TsirFunction | undefined, functions: ReadonlyMap<string, TsirFunction>, decls: ReadonlyMap<string, TsirTypeDecl>): readonly RecordTypeDecl[] {
  const built = new Set<RecordTypeDecl>()
  const met = new Set<string>()
  const follow = (from: TsirExpr, within: TsirFunction | undefined): void => {
    const once = (key: string, values: () => readonly TsirExpr[], of: TsirFunction): void => {
      if (met.has(key)) return
      met.add(key)
      for (const next of values()) follow(next, of)
    }
    for (const source of identitySources(from, { acrossRetyping: false })) {
      if (source.k === "var" && within !== undefined) once(`${within.id} ${String(source.ref)}`, () => localDefinitions(within).defs.get(String(source.ref) as LocalId) ?? [], within)
      if (channel !== undefined && source.k === "libCall") {
        for (const { k, value: origin } of onChannel(source, channel) ?? []) {
          for (const next of k === "argument" || k === "computation" ? [origin] : origin.k === "lambda" ? lambdaReturns(origin) : []) follow(next, within)
        }
      }
      const callee = source.k === "call" ? functions.get(String(source.callee)) : undefined
      if (callee === undefined) continue
      const record = callee.id.endsWith(".constructor") ? recordOf(callee.result, decls) : undefined
      if (record !== undefined) built.add(record)
      once(callee.id, () => {
        const returns: TsirExpr[] = []
        returnValues(callee.body, returns)
        return returns
      }, callee)
    }
  }
  follow(value, owner)
  return [...built]
}

/** Whether an instance of the class with this record finds `key` on its prototype. A refused method counts too: it leaves no function in
 * the program, so `notePrototypeKeys` says it. */
const inheritsKey = (record: RecordTypeDecl, key: string): boolean => record.span !== undefined && PROTOTYPE_KEYS.get(record.span)?.has(key) === true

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
 * index 0 of a list that itself has nothing before it is first; only the
 * fields that the sources after it write on every path ({@link alwaysWritten}; in its own list or an enclosing
 * one) count as overriding it. */
function mergeSites(expr: Extract<TsirExpr, { k: "spreadMerge" }>, decls: ReadonlyMap<string, TsirTypeDecl>): readonly SpreadSite[] {
  const out: SpreadSite[] = []
  const visit = (sources: ReadonlyArray<ObjectSource>, nothingBefore: boolean, after: ReadonlySet<string>, result: TsirType): void => {
    sources.forEach((source, index) => {
      const overridden = new Set([...after, ...alwaysWritten(sources.slice(index + 1), decls)])
      const first = nothingBefore && index === 0
      if (source.k === "spread") out.push({ value: source.value, first, overriddenAfter: overridden, result })
      else if (source.k === "when") {
        visit(source.then, first, overridden, result)
        visit(source.else, first, overridden, result)
      }
    })
  }
  for (const { sources, type } of mergesOf(expr.sources, expr.type, decls)) visit(sources, true, new Set(), type)
  return out
}

/** The fields that these sources write, whichever branch each `when` takes: those of explicit properties, and the required ones of a spread
 * value (T-P6-347). These sources follow another one, so the value is a finding of its own unless it is exact, and an exact value has each
 * required key of its type; not {@link ERROR_OWN_NON_ENUMERABLE}, which an instance of a class can hold and a spread does not copy. */
function alwaysWritten(sources: readonly ObjectSource[], decls: ReadonlyMap<string, TsirTypeDecl>): ReadonlySet<string> {
  return new Set(sources.flatMap((source) => {
    if (source.k === "props") return source.fields.map((f) => f.name)
    if (source.k === "spread") {
      const record = recordOf(source.value.type, decls)
      return record === undefined ? [] : allFields(record).filter((f) => !f.optional && !ERROR_OWN_NON_ENUMERABLE.has(f.name)).map((f) => f.name)
    }
    const other = alwaysWritten(source.else, decls)
    return [...alwaysWritten(source.then, decls)].filter((name) => other.has(name))
  }))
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
  const declared = new Set(allFields(source).map((f) => f.name))
  const uncovered = allFields(result).map((f) => f.name).filter((name) => !declared.has(name) && !site.overriddenAfter.has(name))
  if (uncovered.length > 0) {
    return `the result field ${uncovered.map((n) => `\`${n}\``).join(", ")} is neither declared by ${source.name} nor set after the spread (an excess own key of the value would supply it)`
  }
  const hidden = allFields(result).map((f) => f.name).filter((name) => ERROR_OWN_NON_ENUMERABLE.has(name) && !site.overriddenAfter.has(name))
  if (hidden.length > 0) {
    return `the result field ${hidden.map((n) => `\`${n}\``).join(", ")} is copied from ${source.name}, whose value may be an instance of an Error-derived data class (\`Data.TaggedError\`, \`Schema.TaggedError\`) that holds it as an own NON-enumerable property, which a spread does not copy`
  }
  return undefined
}

/** Canonical type key without `readonly` (a readonly and a mutable array are
 * the same Lean type, and the translator converts neither). */
export const typeKey = (t: TsirType): string => keyOfType(t, true)

/** The pairs of types one walk of a flow relation has related (T-P6-82), and the answer to "is this one new?". A walk stops
 * at a pair it met before, never at a depth: the first visit relates everything below the pair, so a second one that asks
 * the same finds nothing more, and a counter would answer "nothing found" for a flow below it. The pairs are finite, and so
 * is what is asked of one, so every walk ends:
 * each side is a part of the type the walk began at or of a declaration, or a type built once from such a part (a field's
 * option, `fieldValueType`; a variant's reference; the entry tuple of a `Map` read as an iterable), and none is built from
 * a built one. A pair is ordered: a function's parameters are related from the target's to the value's. `position` separates
 * visits that do not ask the same: whatever a walk's answer for a pair depends on besides the two types is in it (where the
 * pair is, what is excused there). One value per walk: a finding is reported once per walk, so a value shared by
 * two walks would hide the second one's. */
export class RelatedPairs {
  private readonly seen = new Set<string>()
  private readonly builds = new Map<TsirExpr, number>()

  /** `keysOnly`: the walk asks only which key a value would lose (`nilKey`), and goes on past what is no flow of records. */
  readonly keysOnly: boolean
  constructor(keysOnly = false) {
    this.keysOnly = keysOnly
  }

  /** The `origins` of a value (T-P6-297) that this pair was not asked with before, or undefined where the pair was met and none is
   * new. What a walk finds for a value of several origins is what it finds for one of them, so each is a visit of its own, never
   * their set: the visits are at most the pairs times the origins. Those are finite too: a type is a part of the type of an
   * expression or of a declaration, and a build is an expression written in the value the walk began at. */
  unasked(from: TsirType, to: TsirType, origins: readonly Origin[], position?: string): readonly Origin[] | undefined {
    const met = !this.firstVisit(from, to, position)
    const left = origins.filter((origin) => this.firstVisit(from, to, `${position ?? ""}${this.originKey(origin)}`))
    return met && left.length === 0 ? undefined : left
  }

  /** A type by its key, an expression by its own number in this walk. */
  private originKey({ type, build }: Origin): string {
    if (build === undefined) return typeKey(type)
    const at = this.builds.get(build) ?? this.builds.size
    this.builds.set(build, at)
    return `#${at}`
  }

  firstVisit(from: TsirType, to: TsirType, position = ""): boolean {
    // A line feed cannot occur in JSON text, so the key determines its parts.
    const key = `${typeKey(from)}\n${typeKey(to)}\n${position}`
    if (this.seen.has(key)) return false
    this.seen.add(key)
    return true
  }
}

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
 * path; arrays and tuples element-wise (a tuple has no translator conversion: T-FLOW-21); options (wrapped, or looked through where a
 * narrowed option lands in its payload); functions with variance (a parameter
 * is converted from the target's parameter type to the value's: contravariant;
 * the result from the value's to the target's: covariant). Aliases are
 * resolved on both sides. T-FLOW-05's `convert.test.ts` pairs every absent-field
 * fill with this predicate.
 *
 * The path is the first missing field's. When that one is at the value (`nested` false), `below` is the first one below
 * it, which needs deep exactness although the first does not (T-P6-83); it is found by a second walk that passes over the
 * fields missing at the value.
 *
 * A walk relates a pair of types once at the value itself and once below it (T-P6-82): a recursive record met again below
 * the value has its missing field there too, where shallow exactness does not excuse it. */
export function missingOnWidening(from: TsirType, to: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>): Widening | undefined {
  const first = walked(missingField(from, to, decls, new RelatedPairs(), "value"))
  if (first === undefined || first.nested) return first
  const below = walked(missingField(from, to, decls, new RelatedPairs(), "passed"))
  return below === undefined ? first : { ...first, below: below.path }
}

interface MissingField {
  readonly path: string
  readonly nested: boolean
}

/** What `missingOnWidening` answers. */
interface Widening extends MissingField {
  readonly below?: string
}

/** Where a pair of the walk is: at the value itself (`passed`: its own missing fields are passed over), or below it. A
 * walk begun at `prototype` stays there at every depth and finds only the missing fields a class instance has on its
 * prototype (`inheritedOnWidening`). */
type WalkPosition = "value" | "passed" | "inside" | "prototype"

/** The position of a pair below one at `position`. */
const inner = (position: WalkPosition): WalkPosition => (position === "prototype" ? position : "inside")

/** Where converting a value of type `from` to type `to` would fill a field with `none` that a class instance has on its
 * prototype (T-P6-141): `r(new C())` with `r: (i: I)`, `interface I { inner?: () => number }` and a method or a get accessor
 * `inner` in `C`. A read of it finds the member in JavaScript, so no exactness of the value's own keys excuses it: a
 * fresh instance is refused as any other. The walk is `missingOnWidening`'s. */
function inheritedOnWidening(from: TsirType, to: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>): string | undefined {
  return walked(missingField(from, to, decls, new RelatedPairs(), "prototype"))?.path
}

/** `missingOnWidening` for one pair of a walk. */
function* missingField(from: TsirType, to: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>, pairs: RelatedPairs, position: WalkPosition): Walk<MissingField | undefined> {
  if (typeKey(from) === typeKey(to)) return undefined
  const src = unaliased(from, decls)
  const dst = unaliased(to, decls)
  if (typeKey(src) === typeKey(dst) || !pairs.firstVisit(src, dst, position)) return undefined
  const below = function* (a: TsirType, b: TsirType, step: string): Walk<MissingField | undefined> {
    const found = yield* deeper(missingField(a, b, decls, pairs, inner(position)))
    return found === undefined ? undefined : { path: `${step}.${found.path}`, nested: true }
  }
  if (src.k === "ref" && dst.k === "ref") return yield* widenDeclaration(src, dst, decls, pairs, position)
  if (src.k === "array" && dst.k === "array") return yield* below(src.elem, dst.elem, "[]")
  // A tuple lands in a tuple of the same arity member by member, or in an array in each member (T-FLOW-21: a `flatMap`
  // callback returning a tuple). The translator has no tuple conversion, so a member that needs one is refused here
  // rather than emitted as Lean that does not elaborate.
  if (src.k === "tuple" && (dst.k === "array" || (dst.k === "tuple" && dst.elems.length === src.elems.length))) {
    for (let i = 0; i < src.elems.length; i++) {
      const found = yield* below(src.elems[i] as TsirType, dst.k === "array" ? dst.elem : (dst.elems[i] as TsirType), "[]")
      if (found !== undefined) return found
    }
    return undefined
  }
  if (src.k === "fn" && dst.k === "fn") {
    for (const pair of alignFunctionParams(src, dst)) {
      const found = yield* below(pair.dst, pair.src, pair.label)
      if (found !== undefined) return found
    }
    return yield* below(src.result, dst.result, "(result)")
  }
  if (dst.k === "option" && src.k === "option") return yield* deeper(missingField(src.some, dst.some, decls, pairs, position))
  if (dst.k === "option") return yield* deeper(missingField(src, dst.some, decls, pairs, position))
  if (src.k === "option") return yield* deeper(missingField(src.some, dst, decls, pairs, position))
  return undefined
}

type RecordTypeDecl = Extract<TsirTypeDecl, { readonly k: "record" }>
type UnionTypeDecl = Extract<TsirTypeDecl, { readonly k: "union" }>

/** The target record's fields in order: one the source record lacks is a path when it is optional, one both have is related. A
 * constant is no field of its record, but its value has it, and the conversion writes it (T-P6-337): it is not missing. */
function* widenRecord(source: RecordTypeDecl, target: RecordTypeDecl, decls: ReadonlyMap<string, TsirTypeDecl>, pairs: RelatedPairs, position: WalkPosition): Walk<MissingField | undefined> {
  for (const slot of target.fields) {
    const own = source.fields.find((f) => f.name === slot.name)
    if (own === undefined) {
      if (allFields(source).some((f) => f.name === slot.name)) continue
      const counts = position === "prototype" ? inheritsKey(source, slot.name) : position !== "passed"
      if (counts && fieldValueType(slot).k === "option") return { path: slot.name, nested: false }
      continue
    }
    const found = yield* deeper(missingField(fieldValueType(own), fieldValueType(slot), decls, pairs, inner(position)))
    if (found !== undefined) return { path: `${slot.name}.${found.path}`, nested: true }
  }
  return undefined
}

/** The tag every value of a record has in the field `tagField` (T-P6-337): its own field when it is not optional and is a string or boolean
 * literal; or, when the record has no such field, its constant (EL-COMP-018). The same rule as the translator's (`unions.ts`). */
function tagOfRecord(record: RecordTypeDecl, tagField: string): TsirTag | undefined {
  const own = allFields(record).find((f) => f.name === tagField)
  return own !== undefined && !own.optional && own.type.k === "lit" && typeof own.type.value !== "number" ? own.type.value : undefined
}

/** A record (or each variant of a union) into another declaration. */
function* widenDeclaration(
  src: Extract<TsirType, { readonly k: "ref" }>,
  dst: Extract<TsirType, { readonly k: "ref" }>,
  decls: ReadonlyMap<string, TsirTypeDecl>,
  pairs: RelatedPairs,
  position: WalkPosition,
): Walk<MissingField | undefined> {
  const source = decls.get(src.decl)
  const target = decls.get(dst.decl)
  if (source === undefined || target === undefined) return undefined
  if (target.k === "record") return source.k === "record" ? yield* widenRecord(source, target, decls, pairs, position) : undefined
  // The record member of a union of primitive members (`string | Options`, T-P6-108): a record of another declaration, alone
  // or as another such union's record member, is rebuilt as it.
  if (target.k === "typeofUnion") {
    const into = recordMemberOf(target, decls)
    const own = source.k === "record" ? source : source.k === "typeofUnion" ? recordMemberOf(source, decls) : undefined
    return into === undefined || own === undefined || own.id === into.id ? undefined : yield* widenRecord(own, into, decls, pairs, position)
  }
  if (target.k !== "union") return undefined
  for (const [record, into] of variantInjections(source, target, decls)) {
    const found = yield* widenRecord(record, into, decls, pairs, position)
    if (found !== undefined) return found
  }
  return undefined
}

/** The variant injection (`coerceValue`): a record (or each variant of a union) of ANOTHER declaration lands in the union
 * `target` by the variant its discriminant names, which is rebuilt field by field, or by any when nothing names one; the
 * variant record of this very union is only wrapped. */
function variantInjections(source: TsirTypeDecl, target: UnionTypeDecl, decls: ReadonlyMap<string, TsirTypeDecl>): readonly (readonly [RecordTypeDecl, RecordTypeDecl])[] {
  const sources: { readonly record: RecordTypeDecl; readonly tag: TsirTag | undefined }[] = []
  if (source.k === "record") sources.push({ record: source, tag: tagOfRecord(source, target.tagField) })
  else if (source.k === "union") {
    for (const variant of source.variants) {
      const record = decls.get(variant.record)
      if (record?.k === "record") sources.push({ record, tag: tagOfRecord(record, target.tagField) })
    }
  }
  return sources.flatMap(({ record, tag }) => {
    if (target.variants.some((v) => v.record === record.id)) return []
    return target.variants.flatMap((variant): (readonly [RecordTypeDecl, RecordTypeDecl])[] => {
      const into = decls.get(variant.record)
      return into?.k === "record" && (tag === undefined || variant.tag === tag) ? [[record, into]] : []
    })
  })
}

/** The record of the record member of a union of primitive members (`string | Options`, T-P6-108), when it has one. */
function recordMemberOf(union: Extract<TsirTypeDecl, { readonly k: "typeofUnion" }>, decls: ReadonlyMap<string, TsirTypeDecl>): RecordTypeDecl | undefined {
  for (const member of union.members) {
    const decl = member.k === "ref" ? decls.get(member.decl) : undefined
    if (decl?.k === "record") return decl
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
      // `never` (an Effect channel, the success of `yield* Effect.fail(e)`) has no runtime value: no value lands (T-P5-03b).
      if (type.model === "lib:ts/never#type") return undefined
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
 * arguments. A walk relates a pair of types once for what is excused there (T-P6-82). A record flowing
 * into records with no tag is found too where it may hold a key without a value
 * (`nilKey`): `origins`, what the expression that flows shows of it (`originsOf`), say more of that than its
 * type, at the value and at each place below it that the expression builds.
 * With `bound`, `to` is only what a callee knows of the value, whose type stays its own (the constraint of a type parameter, T-P6-406):
 * a record that declares no field (`object`) then says nothing that a list, a function or a `Date` there could lose. */
export function nonRecordFlow(from: TsirType, to: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>, origins: readonly Origin[] = [typeOrigin(from, decls)], bound = false): { readonly path: string; readonly kind: string } | undefined {
  return walked(nonRecordPart(from, to, decls, new RelatedPairs(), origins, bound))
}

interface NonRecord {
  readonly path: string
  readonly kind: string
}

/** `nonRecordFlow` for one pair of its walk. The walk goes down `origins`, what is known of the value, together with its type.
 * Each is a visit of the pair of its own: a recursive record met again below the value can hold there a key that the build above
 * excludes (T-P6-297). The walk ends, since each origin is asked of a pair once (`RelatedPairs.unasked`). */
function* nonRecordPart(from: TsirType, to: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>, pairs: RelatedPairs, given: readonly Origin[], bound: boolean): Walk<NonRecord | undefined> {
  if (typeKey(from) === typeKey(to)) return undefined
  const src = unaliased(from, decls)
  const dst = unaliased(to, decls)
  const origins = pairs.unasked(src, dst, given, bound ? "bound" : undefined)
  if (origins === undefined) return undefined
  const inner = function* (a: TsirType, b: TsirType, step: string, below: readonly Origin[] = [typeOrigin(a, decls)], known = bound): Walk<NonRecord | undefined> {
    const found = yield* deeper(nonRecordPart(a, b, decls, pairs, below, known))
    return found === undefined ? undefined : { path: found.path === "" ? step : `${step}.${found.path}`, kind: found.kind }
  }
  // One absence taken for the other: a cast (`x as S | null`) and a literal that spreads a value of a type parameter
  // (`{ ...x, f: null }`) are at a type with a place for one of them, and the model holds both as no value.
  if (!pairs.keysOnly && (dst.k === "option" || dst.k === "undef" || dst.k === "null") && !(dst.k === "option" && isUnknownType(unaliased(dst.some, decls)))) {
    const [held, said] = [nilsOf(src, decls), nilsOf(dst, decls)]
    if (held.nil && !said.nil) return { path: "", kind: OTHER_NIL.null }
    if (held.undef && !said.undef) return { path: "", kind: OTHER_NIL.undefined }
  }
  if (dst.k === "option") {
    if (NIL_KINDS.has(src.k)) return undefined
    return yield* deeper(nonRecordPart(src.k === "option" ? src.some : src, dst.some, decls, pairs, origins, bound))
  }
  // An option narrowed away (`r!`, a checked `r !== undefined`): its payload.
  if (src.k === "option") return yield* deeper(nonRecordPart(src.some, dst, decls, pairs, origins, bound))
  const targetDecl = dst.k === "ref" ? decls.get(dst.decl) : undefined
  const sourceUnion = src.k === "ref" ? decls.get(src.decl) : undefined
  if (targetDecl?.k === "typeofUnion") {
    // Into a union with a record member (`string | Options`, T-P6-108): a value of another member's kind is that member, and
    // any other value lands at the record. A union lands member by member.
    const record = recordMemberOf(targetDecl, decls)
    if (record === undefined) return undefined
    const kindOf = (id: string): TsirTypeDecl["k"] | undefined => decls.get(id)?.k
    for (const member of sourceUnion?.k === "typeofUnion" ? sourceUnion.members : [src]) {
      const kind = memberKindOf(member, kindOf)
      if (kind !== "record" && targetDecl.members.some((m) => memberKindOf(m, kindOf) === kind && isDateMember(m) === isDateMember(member))) continue
      const found = yield* deeper(nonRecordPart(member, { k: "ref", decl: record.id }, decls, pairs, origins, bound))
      if (found !== undefined) return found
    }
    return undefined
  }
  if (sourceUnion?.k === "typeofUnion" && (targetDecl?.k === "record" || targetDecl?.k === "union")) {
    // Into its own record member only a cast takes the union (no other member is assignable to it, `types/map-type.ts`
    // `mapRecordMember`): the ASSUMED projection of `x as Options`, as `x as string` is one, a wrong one a model failure.
    if (recordMemberOf(sourceUnion, decls)?.id === targetDecl.id) return undefined
    for (const member of sourceUnion.members) {
      const found = yield* deeper(nonRecordPart(member, dst, decls, pairs, origins, bound))
      if (found !== undefined) return found
    }
    return undefined
  }
  if (bound && targetDecl?.k === "record" && allFields(targetDecl).length === 0) return undefined
  if (targetDecl?.k === "record" || targetDecl?.k === "union") {
    const kind = nonRecordKind(src, decls)
    if (kind !== undefined) return pairs.keysOnly ? undefined : { path: "", kind }
    if (src.k !== "ref") return undefined
    const sourceDecl = decls.get(src.decl)
    if (targetDecl.k === "union") {
      for (const [record, into] of sourceDecl === undefined ? [] : variantInjections(sourceDecl, targetDecl, decls)) {
        const found = yield* deeper(nonRecordPart({ k: "ref", decl: record.id }, { k: "ref", decl: into.id }, decls, pairs, variantOrigins(origins, sourceDecl, record, decls), bound))
        if (found !== undefined) return found
      }
      return undefined
    }
    if (sourceDecl?.k === "union") {
      for (const variant of sourceDecl.variants) {
        const found = yield* deeper(nonRecordPart({ k: "ref", decl: variant.record }, dst, decls, pairs, variantOrigins(origins, sourceDecl, decls.get(variant.record), decls), bound))
        if (found !== undefined) return found
      }
      return undefined
    }
    if (sourceDecl?.k !== "record") return undefined
    const undeclared = sourceDecl.exact ? undefined : undeclaredField(sourceDecl, targetDecl)
    if (undeclared !== undefined && !pairs.keysOnly) return { path: undeclared, kind: UNDECLARED_FIELD }
    const nil = nilKey(sourceDecl, targetDecl, decls, origins)
    if (nil !== undefined) return { path: nil, kind: NIL_KEY }
    for (const slot of targetDecl.fields) {
      const own = sourceDecl.fields.find((f) => f.name === slot.name)
      const found = own === undefined ? undefined : yield* inner(fieldValueType(own), fieldValueType(slot), slot.name, fieldOrigins(origins, slot.name, decls))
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
      const found = yield* inner(a[i] as TsirType, b[i] as TsirType, "[]", elementOrigins(origins, src.k === "tuple" ? i : undefined, a[i] as TsirType, decls))
      if (found !== undefined) return found
    }
    return undefined
  }
  if (src.k === "map" && dst.k === "map") {
    const entries = elementOrigins(origins, undefined, { k: "tuple", elems: [src.key, src.value], readonly: false }, decls)
    return (yield* inner(src.key, dst.key, "(key)")) ?? (yield* inner(src.value, dst.value, "(value)", elementOrigins(entries, 1, src.value, decls)))
  }
  if (src.k === "set" && dst.k === "set") return yield* inner(src.elem, dst.elem, "(element)")
  if (src.k === "fn" && dst.k === "fn") {
    // The place's caller passes its arguments to the value's parameters (a rest parameter aligned by element, T-CHK-25).
    // Those are the types of the value's own function, which reads the argument at them.
    for (const pair of alignFunctionParams(src, dst)) {
      const found = yield* inner(pair.dst, pair.src, pair.label, undefined, false)
      if (found !== undefined) return found
    }
    return yield* inner(src.result, dst.result, "(result)", resultOrigins(origins, src.result, decls))
  }
  if (src.k === "lib" && dst.k === "lib" && src.model === dst.model) {
    for (let i = 0; i < Math.min(src.args.length, dst.args.length); i++) {
      const found = yield* inner(src.args[i] as TsirType, dst.args[i] as TsirType, `(type argument ${i + 1})`)
      if (found !== undefined) return found
    }
  }
  return undefined
}

/** What a value is at a field a member of its union does not declare (`undeclaredField`). */
const UNDECLARED_FIELD = "of any type"

/** What a value may be at a field of records with no tag that some member leaves out (`nilKey`). */
const NIL_KEY = "a key that may hold `undefined` or `null`"

/** What a value may be where the type of the place says the other absence, or a value (`nonRecordFlow`). */
const OTHER_NIL = { null: "the value there may be `null`", undefined: "the value there may be `undefined`" } as const

/** Why `NIL_KEY` is refused, after what names the field. */
const NIL_KEY_REASON =
  "the key may be there and hold `undefined` or `null`, where the presence test `in` answers `true`: the record of the union has the key only with a value, so it would say that the key is absent: leave the key out instead, `...(v !== undefined ? { f: v } : {})` (records with no tag, spec 007 §6)"

/** Added to it where the type says that the key has a value, and the program claims so somewhere (`trustedKeys`). */
const CLAIMED_KEY = " (a cast, a type predicate, the parameter of a method or a literal that spreads a value of a type parameter claims elsewhere in the program that a key of this name has a value, and nothing checks it)"

/** Why a flow `nonRecordFlow` found is refused, `kind` being what the value is there. */
export const flowReason = (kind: string): string =>
  kind === UNDECLARED_FIELD
    ? "a member of the value's union does not declare the field, so the value there may be of any type (records with no tag, spec 007 §6)"
    : kind === NIL_KEY
    ? NIL_KEY_REASON
    : kind === OTHER_NIL.null || kind === OTHER_NIL.undefined
    ? `${kind}, which the type of the place does not say, and the model would hold it as the absence that the type does say (spec 007 §6, One absence for the other)`
    : `the value there is ${kind}, not an object record, so the record's declared fields are not its own enumerable data properties (a spread copies none of them)`

/** The first optional field of the open record `source` (records with no tag, T-P6-160) that `target` declares: a member of
 * the union leaves it out, so a value typed as that member may hold anything under the name, and `target` would read it at
 * the field's type. Another open record that leaves it optional says no more than `source`. */
function undeclaredField(source: RecordTypeDecl, target: RecordTypeDecl): string | undefined {
  const slots = allFields(target)
  return source.fields.find((own) => own.optional && slots.some((slot) => slot.name === own.name && (target.exact || !slot.optional)))?.name
}

/** The type `from` of a value at a place of type `to`: the list of what it gives where a spread puts it into a list (`[...m]`,
 * T-P6-426). A Set, a Map or a text gets to a list in no other way. */
function listedAt(from: TsirType, to: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>): TsirType {
  if (unaliased(to, decls).k !== "array") return from
  const elem = iteratedElementOf(from, decls)
  return elem === undefined ? from : { k: "array", elem, readonly: true }
}

/** The absences a key that is there can hold as its value. */
interface Nils {
  readonly undef: boolean
  readonly nil: boolean
}

/** A declaration in the table `trustedKeys` makes: `valued` says that no value of the program has the key of this optional field with
 * `undefined`. A table without it (a call is related before the program is whole) says so of no field. */
type KnownField = TsirField & { readonly valued?: true }

function nilsOf(type: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>): Nils {
  const at = unaliased(type, decls)
  if (at.k !== "option") return { undef: at.k === "undef" || at.k === "void", nil: at.k === "null" }
  const inside = nilsOf(at.some, decls)
  return { undef: inside.undef || at.none !== "null", nil: inside.nil || at.none !== "undef" }
}

/** The type a part of the value has where `expr` takes it, and the type the checker gives it there: a narrowed read (`storedTypes`), and
 * what a library call hands over of its receiver or an argument (`xs.find(isT)`, `xs.filter(isT)`). Where the two differ a type predicate
 * may have said so, and nothing checks what it says of a key. */
function retypedParts(expr: TsirExpr, locals: Pick<ReadonlyMap<string, TsirType>, "get">, decls: ReadonlyMap<string, TsirTypeDecl>): readonly (readonly [from: TsirType, to: TsirType])[] {
  if (!isCall(expr)) return storedTypes(expr, locals, decls).map((stored) => [stored, expr.type])
  const facts = builtinCallOf(expr)?.row.facts
  const elementOf = (type: TsirType | undefined): readonly TsirType[] => (type === undefined ? [] : elementOrigins([typeOrigin(type, decls)], undefined, type, decls).map((origin) => origin.type))
  const operand = (at: "receiver" | "arg0" | number): TsirType | undefined => (at === "receiver" ? (expr.receiver ?? undefined) : expr.args[at === "arg0" ? 0 : at])?.type
  const given = facts?.result.k === "part" ? elementOf(operand(facts.result.operand)).map((from) => [from, expr.type] as const) : []
  const kept = (facts?.elements ?? []).flatMap((source) => ("elementsOf" in source && source.through === undefined ? elementOf(operand(source.elementsOf)) : []))
  return [...given, ...kept.flatMap((from) => elementOf(expr.type).map((to) => [from, to] as const))]
}

/** What the type of a record says of the key of its field `own`. The `undefined` of an optional field is its absence, so the marker
 * `admitsUndefined` (`tsir/0.19`) says whether the key may be there with it; a field with no marker is believed only where nothing in the
 * program claims it (`trustedKeys`, T-P6-298). In an open record the field with no marker is under the rule of `nilKey` where its value
 * came in, claims included. */
function nilsOfField(record: RecordTypeDecl, own: KnownField, decls: ReadonlyMap<string, TsirTypeDecl>): Nils {
  const { undef, nil } = nilsOf(own.type, decls)
  return { undef: !own.optional ? undef : record.exact ? own.valued !== true : own.admitsUndefined === true, nil }
}

/** Does the slot of an open record have no place for the key a value holds with one of `held`? A slot with the marker takes `undefined`:
 * a member declares the key so, and its presence is not asked (`"f" in x` is refused there). */
function losesKey(held: Nils, slot: TsirField, decls: ReadonlyMap<string, TsirTypeDecl>): boolean {
  return (held.undef && slot.admitsUndefined !== true) || (held.nil && !nilsOf(slot.type, decls).nil)
}

/** The first optional field of the open record `target` (records with no tag, T-P6-160) whose key a value of the record `source`
 * may hold with `undefined` or `null` that `target` does not say (T-P6-297, T-P6-298), by its type and by what is known of it. Presence
 * is `!== undefined` in the model (`"f" in x`, T-P6-178), so a slot with no marker holds a key only with a value: a flow of
 * `{ a: 0, b: undefined }` would lose `b`. A value from outside the program is the located reliance's. */
function nilKey(source: RecordTypeDecl, target: RecordTypeDecl, decls: ReadonlyMap<string, TsirTypeDecl>, origins: readonly Origin[]): string | undefined {
  if (target.exact) return undefined
  return source.fields.find((own) => target.fields.some((slot) => slot.name === own.name && slot.optional && losesKey(nilsOfField(source, own, decls), slot, decls) && mayLoseKey(origins, slot, decls)))?.name
}

/** What a type says of the optional keys of the records in it, at any depth: those that may be there with `undefined` (`loose`), and
 * those that are there only with a value (`tight`). `any`: a part of it may be anything. `fn`: it holds a function. */
interface KeysWithin {
  readonly loose: ReadonlySet<string>
  readonly tight: ReadonlySet<string>
  readonly any: boolean
  readonly fn: boolean
}

function keysOfType(type: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>): KeysWithin {
  const [loose, tight, seen] = [new Set<string>(), new Set<string>(), new Set<string>()]
  const met = new Set<object>()
  let any = false
  let fn = false
  const open = [type]
  for (let part = open.pop(); part !== undefined; part = open.pop()) {
    if (metAgain(part, met)) continue
    if (part.k === "ref") {
      if (seen.has(part.decl)) continue
      seen.add(part.decl)
      const decl = decls.get(part.decl)
      for (const field of decl?.k === "record" ? allFields(decl) : []) {
        const said = field.optional ? field.admitsUndefined === true || isUnknownType(field.type) : nilsOf(field.type, decls).undef
        if (said) loose.add(field.name)
        else if (field.optional && (decl as RecordTypeDecl).exact) tight.add(field.name)
      }
    }
    if (part.k === "opaque" || isUnknownType(part)) any = true
    if (part.k === "fn") fn = true
    pushAll(open, partsOf(part, decls))
  }
  return { loose, tight, any, fn }
}

/** The declarations, each optional field marked whose key every value of the program holds only with a value (T-P6-298): its type says so
 * (`f?: T` under `exactOptionalPropertyTypes`, or a member requires it), and nothing in the program claims it. TypeScript checks what
 * it says of such a key at an assignment, and takes the program's word for it
 *
 *  - in a cast (`x as { f?: T }`), whose operand is a flow site;
 *  - where a type predicate narrows a value, at each read of it, and in what a library call gives back (`xs.filter(isT)`);
 *  - in the parameter of a method, which is compared in both directions;
 *  - in a literal that spreads a value of a type parameter (`{ ...x, f: undefined }`), whose type is the parameter's and more, so it is
 *    a `T` whatever `T` says of the key.
 *
 * A flow keeps the name of a key, so a claim about a name is a claim about each field of that name wherever the value goes after it. A
 * field that is claimed is read as one that may hold `undefined`. */
function trustedKeys(program: TsirProgram, sites: Iterable<FlowSite>, decls: ReadonlyMap<string, TsirTypeDecl>): { readonly known: ReadonlyMap<string, TsirTypeDecl>; readonly claimed: ReadonlySet<string> } {
  const claimed = new Set<string>()
  const records = [...decls.values()].filter((decl) => decl.k === "record")
  const asked = new Set(records.filter((record) => !record.exact).flatMap((record) => record.fields.filter((field) => field.optional).map((field) => field.name)))
  const says = (field: TsirField): boolean => field.optional && field.admitsUndefined !== true && !isUnknownType(field.type) && field.type.k !== "opaque" && asked.has(field.name)
  if (!records.some((record) => record.fields.some(says))) return { known: decls, claimed }
  const within = new Map<string, KeysWithin>()
  const keysOf = (type: TsirType): KeysWithin => {
    const key = type.k === "ref" ? type.decl : typeKey(type)
    const found = within.get(key) ?? keysOfType(type, decls)
    within.set(key, found)
    return found
  }
  const valued = (field: TsirField): KnownField => (says(field) && !claimed.has(field.name) ? { ...field, valued: true } : field)
  const annotated = (): ReadonlyMap<string, TsirTypeDecl> => new Map([...decls].map(([id, decl]) => [id, decl.k === "record" ? { ...decl, fields: decl.fields.map(valued) } : decl] as const))
  // What a record is built of, by the table where no key is claimed: a source that says of its key what the record says claims nothing.
  const unclaimed = annotated()
  const claimBuilt = (expr: TsirExpr): void => {
    const record = isRecordBuild(expr) ? recordOf(expr.type, decls) : undefined
    // One built at records with no tag is refused itself (`nilKeyBuilt`), so no value of it goes further.
    if (record?.exact !== true) return
    for (const field of record.fields) if (says(field) && fieldWriters(originsOf(expr, unclaimed), field.name, unclaimed).some((writer) => writer.nils.undef)) claimed.add(field.name)
  }
  const claim = (from: TsirType, to: TsirType): void => {
    const [held, said] = [keysOf(from), keysOf(to)]
    if (said.tight.size === 0 || (!held.any && held.loose.size === 0)) return
    for (const name of said.tight) if (held.any || held.loose.has(name)) claimed.add(name)
  }
  /** `claim` of each operand of a call at each other one and at its result. For each name it is counted how many of them claim it, and not each pair looked
   * at: a call can have thousands of operands (T-P6-658). One type in memory is one operand, and it claims nothing at itself. */
  const claimAmong = (given: readonly TsirType[], result: TsirType): void => {
    const operands = new Set(given)
    let any = 0
    const loose = new Map<string, number>()
    for (const from of operands) {
      const held = keysOf(from)
      if (held.any) any++
      else for (const name of held.loose) loose.set(name, (loose.get(name) ?? 0) + 1)
    }
    for (const to of new Set([result, ...given])) {
      const said = keysOf(to)
      for (const name of said.tight) if (any + (loose.get(name) ?? 0) > (operands.has(to) && (said.any || said.loose.has(name)) ? 1 : 0)) claimed.add(name)
    }
  }
  for (const site of sites) {
    claim(site.value.type, site.to)
    if (keysOf(site.to).fn) claim(site.to, site.value.type)
  }
  const constants = new Map(program.modules.flatMap((m) => m.constants).map((c) => [String(c.id), c.type] as const))
  const inBody = (params: TsirFunction["params"], visit: (visitor: TsirVisitor) => void): void => {
    const own = localTypes(params, visit, decls)
    const locals = { get: (id: string): TsirType | undefined => own.get(id) ?? constants.get(id) }
    visit({
      expr: (expr) => {
        claimBuilt(expr)
        for (const stored of storedTypes(expr, locals, decls)) claim(stored, expr.type)
        if (!isCall(expr)) return
        claimAmong([...(expr.receiver === null || expr.receiver === undefined ? [] : [expr.receiver]), ...expr.args].map((arg) => arg.type), expr.type)
      },
    })
  }
  for (const module of program.modules) {
    for (const fn of module.functions) inBody(fn.params, (visitor) => walkStmts(fn.body, visitor))
    for (const constant of module.constants) inBody([], (visitor) => walkExpr(constant.value, visitor))
  }
  return { known: annotated(), claimed }
}

/** The types the place that `expr` reads is declared at: a name, a field (of each record its object may be), an element, or the result
 * of a local function. The checker may have narrowed the read. */
function storedTypes(expr: TsirExpr, locals: Pick<ReadonlyMap<string, TsirType>, "get">, decls: ReadonlyMap<string, TsirTypeDecl>): readonly TsirType[] {
  const one = (type: TsirType | undefined): readonly TsirType[] => (type === undefined ? [] : [type])
  if (expr.k === "var") return one(locals.get(String(expr.ref)))
  if (expr.k === "call") {
    // A local function called at the type a predicate gave it (`f is () => { a: S }`).
    const callee = locals.get(String(expr.callee))
    const fn = callee === undefined ? undefined : presentPart(callee, decls)
    return fn?.k === "fn" ? [fn.result] : []
  }
  if (expr.k === "field") return recordsWithin(expr.obj.type, decls).flatMap((record) => allFields(record).filter((slot) => slot.name === expr.name).map(fieldValueType))
  if (expr.k !== "index") return []
  const list = presentPart(expr.arr.type, decls)
  if (list.k === "tuple") return expr.index.k === "lit" ? one(list.elems[Number(expr.index.value)]) : list.elems
  return list.k === "array" ? [list.elem] : []
}

/** One of the things a value may be: what the expression `build` makes (a record, an array or a function written there, or a
 * container a library call allocates and the catalogue says the elements of, T-P6-344), or any value of `type`, an option and an alias looked through. A value of several (the arms of a conditional, the fields two
 * sources of a merge write) has one of each. */
export interface Origin {
  readonly type: TsirType
  readonly build?: Build
}

type RecordBuild = Extract<TsirExpr, { readonly k: "object" | "spreadUpdate" | "spreadMerge" }>
type Call = Extract<TsirExpr, { readonly k: "libCall" | "extCall" }>
type Build = RecordBuild | Call | Extract<TsirExpr, { readonly k: "array" | "lambda" }>

/** An expression that builds a record: an object literal, an update or a merge. */
const isRecordBuild = (expr: TsirExpr): expr is RecordBuild => expr.k === "object" || expr.k === "spreadUpdate" || expr.k === "spreadMerge"

const isCall = (expr: TsirExpr): expr is Call => expr.k === "libCall" || expr.k === "extCall"

/** The operand that `call` restricts and gives back as it was (`Object.freeze(x)`, `Object.seal(x)`, `Object.preventExtensions(x)`). */
function restrictedOperand(call: Call): TsirExpr | undefined {
  const write = writeCallOf(call)
  return write !== undefined && restrictsItsOperand(write) ? (write.operand ?? undefined) : undefined
}

/** The sources of the elements of what `call` allocates (`BuiltinFacts.elements`): none where only their type is known. */
const elementSources = (call: Call): BuiltinFacts["elements"] => builtinCallOf(call)?.row.facts.elements ?? []

/** Origins are a set: each type once, and each build once. */
function distinct(origins: readonly Origin[]): readonly Origin[] {
  if (origins.length < 2) return origins
  return [...new Map(origins.map((origin) => [origin.build ?? typeKey(origin.type), origin] as const)).values()]
}

const typeOrigin = (type: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>): Origin => ({ type: presentPart(type, decls) })

/** What the value of `expr` may be: the arms of a conditional and the operands of `??`, `||` and `&&` each, what is built here, below
 * a cast and a call that restricts it too, and by its type any other value (a name, another call, what a cast makes of one). */
export const originsOf = (expr: TsirExpr, decls: ReadonlyMap<string, TsirTypeDecl>): readonly Origin[] => distinct(shownOrigins(expr, decls))

function shownOrigins(expr: TsirExpr, decls: ReadonlyMap<string, TsirTypeDecl>): readonly Origin[] {
  if (expr.k === "cond") return [...shownOrigins(expr.then, decls), ...shownOrigins(expr.else, decls)]
  if (expr.k === "logic") return [...shownOrigins(expr.l, decls), ...shownOrigins(expr.r, decls)]
  const { type } = typeOrigin(expr.type, decls)
  const restricted = isCall(expr) ? restrictedOperand(expr) : undefined
  if (restricted !== undefined) return shownOrigins(restricted, decls)
  if (expr.k === "assumeCast") return shownOrigins(expr.arg, decls).map((origin) => (origin.build !== undefined || NIL_KINDS.has(origin.type.k) ? origin : { type }))
  return [isRecordBuild(expr) || expr.k === "array" || expr.k === "lambda" || (isCall(expr) && elementSources(expr).length > 0) ? { type, build: expr } : { type }]
}

/** What may put the key of a field into a record: whether it may put it there with `undefined` or `null`, and what the value is. */
interface FieldWriter {
  readonly nils: Nils
  readonly origins: readonly Origin[]
}

/** The writers of the field `name` over every origin of a value. */
function fieldWriters(origins: readonly Origin[], name: string, decls: ReadonlyMap<string, TsirTypeDecl>): readonly FieldWriter[] {
  return origins.flatMap(({ type, build }): readonly FieldWriter[] => {
    if (build !== undefined && isRecordBuild(build)) return writtenBy(sourcesOfBuild(build), name, decls).writers
    return recordsWithin(type, decls).flatMap((record): readonly FieldWriter[] => {
      const own = allFields(record).find((field) => field.name === name)
      return own === undefined ? [] : [{ nils: nilsOfField(record, own, decls), origins: [typeOrigin(own.type, decls)] }]
    })
  })
}

/** The writers of the field `name` in an object literal of these sources, from the last source to one that `always` writes it:
 * nothing before that one shows. */
function writtenBy(sources: readonly ObjectSource[], name: string, decls: ReadonlyMap<string, TsirTypeDecl>): { readonly writers: readonly FieldWriter[]; readonly always: boolean } {
  const writers: FieldWriter[] = []
  for (const source of [...sources].reverse()) {
    if (source.k === "spread") pushAll(writers, fieldWriters(originsOf(source.value, decls), name, decls))
    else if (source.k === "when") {
      const arms = [writtenBy(source.then, name, decls), writtenBy(source.else, name, decls)]
      pushAll(writers, arms.flatMap((arm) => arm.writers))
      if (arms.every((arm) => arm.always)) return { writers, always: true }
    } else {
      const own = source.fields.find((field) => field.name === name)
      if (own === undefined) continue
      writers.push({ nils: nilsOf(own.value.type, decls), origins: originsOf(own.value, decls) })
      return { writers, always: true }
    }
  }
  return { writers, always: false }
}

/** The origins of a value of the tagged union `union` that may be its variant `record`: one with another tag is none, and of one
 * that is any value of a tagged union only the variants with the tag are. So a value nothing more is known of than its type stays
 * one origin at each step down. */
function variantOrigins(origins: readonly Origin[], union: TsirTypeDecl | undefined, record: TsirTypeDecl | undefined, decls: ReadonlyMap<string, TsirTypeDecl>): readonly Origin[] {
  if (union?.k !== "union") return origins
  const own = union.variants.filter((variant) => variant.record === record?.id).map((variant) => variant.tag)
  const mayBeOwn = (tags: readonly TsirTag[] | undefined): boolean => tags === undefined || tags.some((tag) => own.includes(tag))
  return origins.flatMap((origin): readonly Origin[] => {
    const held = origin.build === undefined && origin.type.k === "ref" ? decls.get(origin.type.decl) : undefined
    if (held?.k !== "union") return mayBeOwn(tagsOf(origin, union.tagField, decls)) ? [origin] : []
    const variants = held.variants.map(({ record: id, tag }) => ({ tag, origin: { type: { k: "ref", decl: id } } as const }))
    return variants.filter((variant) => mayBeOwn(held.tagField === union.tagField ? [variant.tag] : tagsOf(variant.origin, union.tagField, decls))).map((variant) => variant.origin)
  })
}

/** The tags that are written at `tagField` in a value of `origin`; undefined where it does not show each. */
function tagsOf(origin: Origin, tagField: string, decls: ReadonlyMap<string, TsirTypeDecl>): readonly TsirTag[] | undefined {
  const written = fieldOrigins([origin], tagField, decls).map(({ type }) => (type.k === "lit" && (typeof type.value === "string" || typeof type.value === "boolean") ? type.value : undefined))
  return written.length === 0 || written.includes(undefined) ? undefined : (written as readonly TsirTag[])
}

/** A record build as the sources it writes, in order. */
function sourcesOfBuild(build: RecordBuild): readonly ObjectSource[] {
  if (build.k === "spreadMerge") return build.sources
  const props: ObjectSource = { k: "props", fields: build.fields }
  return build.k === "object" ? [props] : [{ k: "spread", value: build.base }, props]
}

/** The records a value of `type` may be: a record, the variants of a tagged union, the record beside primitives. */
function recordsWithin(type: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>): readonly RecordTypeDecl[] {
  return recordsOf(recordMemberType(type, decls) ?? type, decls)
}

/** Can a value of these origins hold the key of `slot` with an absence that `slot` does not say? */
const mayLoseKey = (origins: readonly Origin[], slot: TsirField, decls: ReadonlyMap<string, TsirTypeDecl>): boolean => fieldWriters(origins, slot.name, decls).some((writer) => losesKey(writer.nils, slot, decls))

/** What the field `name` of a value may be. */
export const fieldOrigins = (origins: readonly Origin[], name: string, decls: ReadonlyMap<string, TsirTypeDecl>): readonly Origin[] => distinct(fieldWriters(origins, name, decls).flatMap((writer) => writer.origins))

/** What an element of a list may be, or its element `at` where the list is a tuple: the items an array literal writes, each on
 * its own, what a library call builds its result of, and by the type `elem` where nothing shows more. The elements of a map are
 * its entries. */
export function elementOrigins(origins: readonly Origin[], at: number | undefined, elem: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>): readonly Origin[] {
  return distinct(origins.flatMap(({ type, build }): readonly Origin[] => {
    if (build?.k === "array") {
      const placed = at !== undefined && build.items.every((item) => item.k === "item") ? build.items.slice(at, at + 1) : build.items
      return placed.flatMap((item) => (item.k === "item" ? originsOf(item.value, decls) : elementOrigins(originsOf(item.value, decls), undefined, elem, decls)))
    }
    if (build !== undefined && isCall(build)) return builtElements(build, elem, decls)
    if (type.k === "array") return [typeOrigin(type.elem, decls)]
    if (type.k === "tuple") return (at === undefined ? type.elems : type.elems.slice(at, at + 1)).map((part) => typeOrigin(part, decls))
    return [typeOrigin(elem, decls)]
  }))
}

/** What an element of the container that `call` allocates may be, from each of its sources (T-P6-344). */
function builtElements(call: Call, elem: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>): readonly Origin[] {
  const byType = [typeOrigin(elem, decls)]
  return elementSources(call).flatMap((source): readonly Origin[] => {
    const given = ((): readonly Origin[] => {
      if ("arg" in source) return call.args.slice(source.arg).flatMap((arg) => originsOf(arg, decls))
      if (source.unless !== undefined && call.args[source.unless] !== undefined) return byType
      const through = source.through === undefined ? undefined : call.args[source.through]
      // A callback that may be absent leaves the elements as they are where it is.
      if (through !== undefined) return unaliased(through.type, decls).k === "fn" ? resultOrigins(originsOf(through, decls), elem, decls) : byType
      const from = source.elementsOf === "receiver" ? call.receiver : call.args[source.elementsOf]
      // A constructor that is given nothing builds a container that holds nothing.
      return from === null || from === undefined ? [] : elementOrigins(originsOf(from, decls), undefined, elem, decls)
    })()
    return source.spread === undefined ? given : given.flatMap((origin) => opened(origin, decls))
  })
}

/** A value opened one level: the elements of an array or a tuple, and any other value itself. */
function opened(origin: Origin, decls: ReadonlyMap<string, TsirTypeDecl>): readonly Origin[] {
  const { type } = origin
  if (type.k === "array") return elementOrigins([origin], undefined, type.elem, decls)
  if (type.k === "tuple") return type.elems.flatMap((elem, at) => elementOrigins([origin], at, elem, decls))
  const union = type.k === "ref" ? decls.get(type.decl) : undefined
  return union?.k === "typeofUnion" ? union.members.flatMap((member) => opened(typeOrigin(member, decls), decls)) : [origin]
}

/** What a call of a function may return: what a function written here returns, and by the type `result` otherwise. */
export function resultOrigins(origins: readonly Origin[], result: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>): readonly Origin[] {
  return distinct(origins.flatMap(({ type, build }) => {
    if (build?.k === "lambda") return lambdaReturns(build).flatMap((value) => originsOf(value, decls))
    return [typeOrigin(type.k === "fn" ? type.result : result, decls)]
  }))
}

/** The values a lambda returns. */
function lambdaReturns(lambda: Extract<TsirExpr, { readonly k: "lambda" }>): readonly TsirExpr[] {
  if (!Array.isArray(lambda.body)) return [lambda.body as TsirExpr]
  const returns: TsirExpr[] = []
  returnValues(lambda.body as readonly TsirStmt[], returns)
  return returns
}

/** `nilKey` of a record built at an open record itself, with no flow into it: the field, and the record. */
function nilKeyBuilt(expr: TsirExpr, decls: ReadonlyMap<string, TsirTypeDecl>): { readonly name: string; readonly record: RecordTypeDecl } | undefined {
  if (!isRecordBuild(expr)) return undefined
  const record = recordOf(expr.type, decls)
  if (record === undefined || record.exact) return undefined
  const slot = record.fields.find((field) => field.optional && mayLoseKey(originsOf(expr, decls), field, decls))
  return slot === undefined ? undefined : { name: slot.name, record }
}

/** The parts a type is made of: a structural type's components, a declaration's fields, variants or members. */
function partsOf(type: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>): readonly TsirType[] {
  switch (type.k) {
    case "option":
      return [type.some]
    case "array":
    case "set":
      return [type.elem]
    case "tuple":
      return type.elems
    case "map":
      return [type.key, type.value]
    case "fn":
      return [...type.params, type.result]
    case "lib":
      return type.args
    case "ref": {
      const decl = decls.get(type.decl)
      if (decl?.k === "alias") return [decl.target]
      if (decl?.k === "record") return decl.fields.map((field) => field.type)
      if (decl?.k === "union") return decl.variants.map((variant) => ({ k: "ref", decl: variant.record }))
      return decl?.k === "typeofUnion" ? decl.members : []
    }
    default:
      return []
  }
}

/** Is `type` the open record of a union of records with no tag (T-P6-160), or does it hold one at any depth? */
export function holdsOpenRecord(type: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>): boolean {
  const seen = new Set<string>()
  const met = new Set<object>()
  const open = [type]
  for (let part = open.pop(); part !== undefined; part = open.pop()) {
    if (metAgain(part, met)) continue
    if (part.k === "ref") {
      if (seen.has(part.decl)) continue
      seen.add(part.decl)
      const decl = decls.get(part.decl)
      if (decl?.k === "record" && !decl.exact) return true
    }
    pushAll(open, partsOf(part, decls))
  }
  return false
}

/** The declared types of the locals of a body: its parameters, its bindings and those of its lambdas. */
export function localTypes(params: TsirFunction["params"], visit: (visitor: TsirVisitor) => void, decls: ReadonlyMap<string, TsirTypeDecl>): ReadonlyMap<string, TsirType> {
  const types = new Map<string, TsirType>(params.map((p) => [p.id, p.type]))
  visit({
    stmt: (statement) => {
      if (statement.k === "let") types.set(statement.id, statement.type)
      if (statement.k !== "forOf") return
      const iterated = unaliased(statement.iterable.type, decls)
      if (iterated.k === "array" || iterated.k === "set") types.set(statement.binding, iterated.elem)
    },
    expr: (expr) => {
      if (expr.k === "lambda") for (const param of expr.params) types.set(param.id, param.type)
    },
  })
  return types
}

/** The open record (records with no tag, T-P6-160) that the place `expr` reads is, or holds at any depth, where the checker
 * narrowed the read to another record: by an assignment (`const x: { a: S } | { b: S } = { a: s }`) or a type predicate, of
 * the value or of what holds it (`xs is { a: S }[]`). The model does not hold which member the value is, so the read has no
 * conversion. A read of one field of a narrowed place, and the place where the union itself is asked for, are lowered at the
 * open record (T-P6-178, `lower/expr.ts` `atOpenRecord`, `wholeAtOpenRecord`) and are none. */
function narrowedOpenRecord(expr: TsirExpr, locals: Pick<ReadonlyMap<string, TsirType>, "get">, decls: ReadonlyMap<string, TsirTypeDecl>): RecordTypeDecl | undefined {
  for (const stored of storedTypes(expr, locals, decls)) {
    const open = walked(narrowedPart(stored, expr.type, decls, new RelatedPairs()))
    if (open !== undefined) return open
  }
  return undefined
}

/** `type` without its alias and its option. */
function presentPart(type: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>): TsirType {
  const at = unaliased(type, decls)
  return at.k === "option" ? unaliased(at.some, decls) : at
}

/** What a value declared at `stored` may hold of a key, and the type `read` it is narrowed to denies (T-P6-401). Nothing checks what a
 * predicate says of a key that may be absent, and the narrowed type does not say which keys the value has:
 *
 *  - the narrowed type leaves the key out (`x is { k: 1 }` of `x: { n?: number; k: number }`), and the value may have it;
 *  - it says that the key is absent or has a value (`x is { n?: number }` of `x: { n?: number | undefined }`), and the value may hold
 *    `undefined` there, which the model has as an absent key. A field typed `unknown` admits `undefined` with no marker.
 *
 * A record of a union is compared with the one of its tag. The deep reading (`JSON.stringify`) asks the first inside the value too, and
 * not the second, since it leaves out a key with `undefined`. */
interface KeyClaim {
  readonly key: string
  readonly says: "left out" | "valued"
}

const keyClaim = (stored: TsirType, read: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>, deep: boolean): KeyClaim | undefined => walked(keyClaimed(stored, read, decls, deep, new RelatedPairs()))

function* keyClaimed(stored: TsirType, read: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>, deep: boolean, pairs: RelatedPairs): Walk<KeyClaim | undefined> {
  const own = recordMemberType(stored, decls) ?? presentPart(stored, decls)
  const to = recordMemberType(read, decls) ?? presentPart(read, decls)
  if (typeKey(own) === typeKey(to) || !pairs.firstVisit(own, to)) return undefined
  const inside = function* (parts: readonly (readonly [TsirType, TsirType | undefined])[]): Walk<KeyClaim | undefined> {
    for (const [a, b] of deep ? parts : []) {
      const found = b === undefined ? undefined : yield* deeper(keyClaimed(a, b, decls, deep, pairs))
      if (found !== undefined) return found
    }
    return undefined
  }
  if (own.k !== "ref" || to.k !== "ref") {
    if (own.k === "array" && to.k === "tuple") return yield* inside(to.elems.map((elem) => [own.elem, elem]))
    const into = own.k === to.k ? partsOf(to, decls) : []
    return yield* inside(own.k === to.k ? partsOf(own, decls).map((part, i) => [part, into[i]]) : [])
  }
  const union = decls.get(own.decl)
  const held = recordsOf(own, decls)
  for (const record of recordsOf(to, decls)) {
    const tag = union?.k === "union" ? tagOfRecord(record, union.tagField) : undefined
    const from = held.filter((other) => tag === undefined || union?.k !== "union" || tagOfRecord(other, union.tagField) === tag)
    const fields = allFields(record)
    for (const slot of from.flatMap((other) => allFields(other))) {
      const field = fields.find((f) => f.name === slot.name)
      if (field === undefined) return { key: slot.name, says: "left out" }
      if (!deep && field.optional && field.admitsUndefined !== true && (slot.admitsUndefined === true || isUnknownType(slot.type))) return { key: slot.name, says: "valued" }
      const found = yield* inside([[fieldValueType(slot), fieldValueType(field)]])
      if (found !== undefined) return found
    }
  }
  return undefined
}

/** {@link keyClaim} of the names `expr` may be: the arms of a choice, the operands of `??`. */
function keyClaimOf(expr: TsirExpr, types: Pick<ReadonlyMap<string, TsirType>, "get">, decls: ReadonlyMap<string, TsirTypeDecl>, deep: boolean): KeyClaim | undefined {
  for (const leaf of identitySources(expr, { acrossRetyping: false })) {
    const stored = leaf.k === "var" ? types.get(String(leaf.ref)) : undefined
    const claim = stored === undefined ? undefined : keyClaim(stored, leaf.type, decls, deep)
    if (claim !== undefined) return claim
  }
  return undefined
}

const claimReason = ({ key, says }: KeyClaim): string =>
  says === "left out"
    ? `; the type it is read at leaves out \`${key}\`, which the type it is declared at has, and nothing checks that the value has no such key`
    : `; the type it is read at says that \`${key}\` is absent or has a value, where the type it is declared at admits a present \`undefined\`, and nothing checks the claim`

/** Does `expr`, an exact local that a predicate may have narrowed or a choice of such locals, keep its keys where it lands at `to` (`isK1(x) ? f(x) : 0`, `f` taking
 * what `x` is)? The model converts it from the record it is stored as. A record inside it is converted from the type it is read at, so
 * for the deep reading `to` is the type the name is declared at, where nothing is converted, and a choice converts it. */
function keepsItsKeys(expr: TsirExpr, to: TsirType, ctx: Exactness): boolean {
  const declared = storedAlike((ctx.deep ? [expr] : choices(expr)).map((value) => (value.k === "var" ? String(value.ref) : undefined)), ctx.locals)
  return declared !== undefined && (!ctx.deep || typeKey(presentPart(declared, ctx.decls)) === typeKey(presentPart(to, ctx.decls)))
}

/** `narrowedOpenRecord` for one pair of its walk: the type a place is declared at, and the type it is read at. */
function* narrowedPart(stored: TsirType, read: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>, pairs: RelatedPairs): Walk<RecordTypeDecl | undefined> {
  const own = presentPart(stored, decls)
  const to = presentPart(read, decls)
  if (typeKey(own) === typeKey(to) || !pairs.firstVisit(own, to)) return undefined
  const first = function* (parts: readonly (readonly [TsirType, TsirType])[]): Walk<RecordTypeDecl | undefined> {
    for (const [a, b] of parts) {
      const found = yield* deeper(narrowedPart(a, b, decls, pairs))
      if (found !== undefined) return found
    }
    return undefined
  }
  if (own.k === "ref" && to.k === "ref") {
    // The record of a union of primitive members is what a record is read from.
    const [held, into] = [own, to].map((side) => recordOf(recordMemberType(side, decls), decls) ?? decls.get(side.decl))
    if (held === undefined || into === undefined || held.id === into.id) return undefined
    if (into.k === "union") return yield* first(variantInjections(held, into, decls).map(([a, b]) => [{ k: "ref", decl: a.id }, { k: "ref", decl: b.id }]))
    if (into.k !== "record") return undefined
    if (held.k === "union") return yield* first(variantInjections(into, held, decls).map(([a, b]) => [{ k: "ref", decl: b.id }, { k: "ref", decl: a.id }]))
    if (held.k !== "record") return undefined
    if (!held.exact) return held
    return yield* first(held.fields.flatMap((field) => into.fields.filter((slot) => slot.name === field.name).map((slot) => [field.type, slot.type] as const)))
  }
  if (own.k === "array" && to.k === "tuple") return yield* first(to.elems.map((elem) => [own.elem, elem] as const))
  // Any other two types of one shape: part by part.
  if (own.k !== to.k || own.k === "ref") return undefined
  const into = partsOf(to, decls)
  return yield* first(partsOf(own, decls).flatMap((part, i) => (into[i] === undefined ? [] : [[part, into[i]] as const])))
}

/** The open record (records with no tag, T-P6-160) a value of `type` is, absent or not, alone or beside primitives. */
export function openRecordOf(type: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>): RecordTypeDecl | undefined {
  const record = recordOf(recordMemberType(type, decls) ?? presentPart(type, decls), decls)
  return record === undefined || record.exact ? undefined : record
}

/** The optional field of an open record (records with no tag, T-P6-160) that `expr` reads: a member of the union leaves it
 * out, so the value there may be of any type. */
function undeclaredRead(expr: TsirExpr, decls: ReadonlyMap<string, TsirTypeDecl>): RecordTypeDecl | undefined {
  if (expr.k !== "field") return undefined
  const record = openRecordOf(expr.obj.type, decls)
  return record?.fields.some((field) => field.name === expr.name && field.optional) === true ? record : undefined
}

/** The value `expr` compares with `undefined`: `x.f !== undefined`, which `"f" in x` lowers to (T-P6-178). */
function presenceTested(expr: TsirExpr): TsirExpr | undefined {
  if (expr.k !== "eq") return undefined
  const isUndefined = (side: TsirExpr): boolean => side.k === "libConst" && side.type.k === "undef"
  return isUndefined(expr.r) ? expr.l : isUndefined(expr.l) ? expr.r : undefined
}

/** A short rendering of a type for a finding. */
export function describeType(type: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>, depth = 0): string {
  if (depth > 4) return "…"
  switch (type.k) {
    case "ref":
      return decls.get(type.decl)?.name ?? type.decl
    case "array":
      return `${type.elem.k === "option" || type.elem.k === "fn" ? `(${describeType(type.elem, decls, depth + 1)})` : describeType(type.elem, decls, depth + 1)}[]`
    case "option":
      return `${describeType(type.some, decls, depth + 1)} | ${type.none === "null" ? "null" : "undefined"}`
    case "tuple":
      return `${type.readonly ? "readonly " : ""}[${type.elems.map((e) => describeType(e, decls, depth + 1)).join(", ")}]`
    case "fn":
      return `(${type.params.map((p) => describeType(p, decls, depth + 1)).join(", ")}) => ${describeType(type.result, decls, depth + 1)}`
    case "lit":
      return JSON.stringify(type.value)
    case "opaque":
      return isUnknownType(type) ? "unknown" : type.k
    case "num":
      return "number"
    case "str":
      return "string"
    case "bool":
      return "boolean"
    case "map":
      if (type.plain === true) return `{ [key: ${describeType(type.key, decls, depth + 1)}]: ${describeType(type.value, decls, depth + 1)} }`
      return `Map<${describeType(type.key, decls, depth + 1)}, ${describeType(type.value, decls, depth + 1)}>`
    case "set":
      return `Set<${describeType(type.elem, decls, depth + 1)}>`
    case "lib": {
      // `pkg:effect/Option#Option`, `lib:ts/never#type`.
      const [, module, name] = /([^/#]+)#(.+)$/.exec(type.model)!
      return `${name === "type" ? module : name}${type.args.length === 0 ? "" : `<${type.args.map((arg) => describeType(arg, decls, depth + 1)).join(", ")}>`}`
    }
    default:
      return type.k
  }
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
  const functionsById: ReadonlyMap<string, TsirFunction> = new Map(functions.map((fn) => [fn.id, fn]))
  const classes = classRecords(functions)
  const shallowConsts = exactConstants(functions, constants, false, mutators, decls)
  const deepConsts = exactConstants(functions, constants, true, mutators, decls)
  const shallowFns = exactResultFunctions(functions, false, mutators, decls, classes, shallowConsts)
  const deepFns = exactResultFunctions(functions, true, mutators, decls, classes, deepConsts)

  // The constants whose value was made in the program and is only read there (T-P6-786).
  const givenConstants = new Set([...functions.map((fn) => (visitor: TsirVisitor) => walkStmts(fn.body, visitor)), ...constants.map((c) => (visitor: TsirVisitor) => walkExpr(c.value, visitor))].flatMap((visit) => [...givenAway(visit)]))
  const madeConstants = new Set(constants.filter((c) => makesPlainObject(c.value)).map((c) => String(c.id)))
  const keptConstants = new Set([...madeConstants].filter((id) => !givenConstants.has(id)))

  // Every place a value lands in a declared type, enumerated ONCE for the whole program (the `v:` signature
  // table spans modules): exactness has no position list of its own (T-FLOW-04, D-02 Decision 5).
  const flows = programFlows(program, BUILTIN_FLOW_FACTS, writtenType)
  const sitesOf = (decl: DeclId): readonly FlowSite[] => flows.get(decl)?.sites ?? []
  const holdsOpen = [...decls.values()].some((decl) => decl.k === "record" && !decl.exact)
  const { known, claimed: claimedKeys } = trustedKeys(program, [...flows.values()].flatMap((flow) => flow.sites), decls)

  const constantTypes = new Map(constants.map((c) => [String(c.id), c.type] as const))

  /** Check every reflective read and every spread in one body, and both predicates at every flow site. */
  const checkBody = (
    decl: DeclId,
    visit: (visitor: TsirVisitor) => void,
    shallowCtx: Exactness,
    deepCtx: Exactness,
    declaredExact: ReadonlySet<LocalId>,
    params: TsirFunction["params"],
  ): void => {
    // Two lookups, not one merged map: a copy of the program's constants per declaration is quadratic.
    const own = localTypes(params, visit, decls)
    const locals = { get: (id: string): TsirType | undefined => own.get(id) ?? constantTypes.get(id) }
    const classesOf = (value: TsirExpr, channel?: Channel): readonly RecordTypeDecl[] => classesOfExact(value, channel, functionsById.get(decl), functionsById, decls)
    /** The field of the type at a flow site that one of the exact values converted there finds on the prototype of the class that built it:
     * the value itself, or what a function returns and what a row of `Effect` hands to it. */
    const suppliedByClass = ({ value, to, handed }: FlowSite): string | undefined => {
      const read = (classes: readonly RecordTypeDecl[], at: TsirType): string | undefined =>
        classes.map((record) => inheritedOnWidening({ k: "ref", decl: record.id }, at, decls)).find((found) => found !== undefined)
      const src = unaliased(typeOf(value)!, decls)
      const dst = unaliased(to, decls)
      if (src.k !== "fn" || dst.k !== "fn") return read(classesOf(value), to)
      const given = handed === undefined ? [] : classesOf(handed.of, handed.channel)
      return (value.k === "lambda" ? read(lambdaReturns(value).flatMap((returned) => classesOf(returned)), dst.result) : undefined)
        ?? alignFunctionParams(src, dst).map((pair) => read(given, pair.src)).find((found) => found !== undefined)
    }
    const check = (value: TsirExpr, deep: boolean, what: string, site?: SpreadSite): void => {
      if (flowExact(value, undefined, deep ? deepCtx : shallowCtx)) {
        const built = deep ? classesOf(value).find((record) => inheritsKey(record, "toJSON")) : undefined
        if (built !== undefined) {
          violations.push({ decl, code: "TSL-E305", message: `${what} on ${describeValue(value)}, which may be an instance of ${built.name}: \`JSON.stringify\` writes what its \`toJSON\` answers, not its fields, and the type it is held at does not say so (spec 007 R-Exact)` })
        }
        return
      }
      // An `unknown` value (T-P0-45) is no declared type a runtime key set could exceed: its carrier `TsLean.Unknown`
      // holds the value's own keys themselves (the `obj` payload), so a reflective read of it reads them, nothing static.
      if (isUnknownType(value.type)) return
      const claimed = keyClaimOf(value, { get: (id) => (deep ? deepCtx : shallowCtx).locals.get(id) ?? locals.get(id) }, decls, deep)
      if (claimed === undefined && value.k === "var" && declaredExact.has(String(value.ref) as LocalId)) {
        assumptions.push({
          decl,
          param: String(value.ref) as LocalId,
          note: `${what} on ${String(value.ref)} accepted through the declared exact boundary (ASSUMED exact${deep ? ", nested values included, and with no `toJSON`, own or inherited" : ""}; spec 007 §6)`,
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
        message: `${what} on ${describeValue(value)}, whose runtime key set${deep ? " (nested values included)" : ""} is not provably the static type (spec 007 R-Exact)${claimed === undefined ? "" : claimReason(claimed)}${gap === undefined ? "" : `; realm assumption 6 does not admit it: ${gap}`}`,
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
    let madeNames: ReadonlySet<string> | undefined
    /** Whether `value` is an object that is made here, or a name that holds no other one. */
    const made = (value: TsirExpr): boolean => {
      if (value.k !== "var") return makesPlainObject(value)
      const fn = functionsById.get(decl)
      madeNames ??= new Set([...(fn === undefined ? [] : localDefinitions(fn).defs)].filter(([, defs]) => defs.every(makesPlainObject)).map(([local]) => String(local)))
      return madeNames.has(String(value.ref)) || madeConstants.has(String(value.ref))
    }
    // An object which was made in the program and is only read (T-P6-786), asked by `hasOwn` alone.
    let givenNames: ReadonlySet<string> | undefined
    const keeps = (value: TsirExpr): boolean => made(value) && (value.k !== "var" || (madeConstants.has(String(value.ref)) ? keptConstants.has(String(value.ref)) : !(givenNames ??= new Set([...givenAway(visit)].map(String))).has(String(value.ref))))
    const reported = new Set<string>()
    const report = (message: string): void => {
      if (reported.has(message)) return
      reported.add(message)
      violations.push({ decl, code: "TSL-E305", message })
    }
    for (const site of sitesOf(decl)) {
      // The left operand of `??` and `||` lands with a value: its absences choose the other operand.
      const left = site.choosing === true
      const from = listedAt(left ? presentPart(site.value.type, known) : site.value.type, site.to, known)
      const found = left && NIL_KINDS.has(from.k) ? undefined : nonRecordFlow(from, site.to, known, originsOf(site.value, known))
      if (found !== undefined) {
        const at = found.path === "" ? "" : ` at \`${found.path}\``
        report(`structural flow of ${describeValue(site.value)} into ${describeType(site.to, decls)}${at}: ${flowReason(found.kind)}${found.kind === NIL_KEY && claimedKeys.has(found.path.split(".").at(-1)!) ? CLAIMED_KEY : ""} and the translation has no conversion to it (spec 007 R-Exact)`)
      }
      const missing = missingOnWidening(from, site.to, decls)
      if (missing === undefined) continue
      const target = describeType(site.to, decls)
      const inherits = (inherited: string): void => report(`widening of ${describeValue(site.value)} to ${target} reads \`${inherited}\`, which the record of the value's class does not hold: a method or a get accessor of the class supplies it from the prototype (spec 007 R-Exact)`)
      const inherited = inheritedOnWidening(from, site.to, decls)
      if (inherited !== undefined) {
        inherits(inherited)
        continue
      }
      const open = unexcusedGap(missing, (nested) => flowExact(site.value, undefined, nested ? deepCtx : shallowCtx) || keepsItsKeys(site.value, site.to, nested ? deepCtx : shallowCtx))
      const gap = open === undefined ? undefined : functionGap(site.value, site.to, open, shallowCtx, deepCtx, site.handed)
      if (gap !== undefined) {
        report(`widening of ${describeValue(site.value)} to ${target} reads \`${gap}\`, which the value's declared type does not have: an excess own key of the value would supply it (spec 007 R-Exact)`)
        continue
      }
      // The value is exact, or what the function gives and is handed: its type need not be that of its class (T-P6-812, T-P6-342).
      const supplied = suppliedByClass(site)
      if (supplied !== undefined) inherits(supplied)
    }
    // The fields whose presence is tested, noted at the comparison, which the walk visits before its operands.
    const tests = new Set<TsirExpr>()
    const relyOnKind = (span: SourceSpan, asks: string, type: string, is: string): void => {
      direct.push({ decl, span, note: `${decl} relies on realm assumption 6 (${REALM_ASSUMPTIONS[5]}): ${asks} is decided by the static type, so a value typed \`${type}\` is ${is} (spec 007 §6)` })
    }
    // The kind of a value that the program makes is known: of a literal, of what a built-in makes, and of a name that holds no other one.
    // A call of Effect may give back what it is given, or what a function that it is given gives back.
    const canGiveBack = (arg: TsirExpr): boolean => (arg.k === "lambda" ? lambdaReturns(arg).some(canGiveBack) : (arg.type.k === "fn" ? arg.type.result : arg.type).k === "lib" && !isMade(arg))
    const madeHere = (leaf: TsirExpr): boolean => leaf.k === "libCall" && leaf.type.k === "lib" ? !leaf.args.some(canGiveBack) : MADE_KINDS.has(leaf.k) || (leaf.k === "libCall" && isFreshStorage(leaf))
    let definitions: ReadonlyMap<LocalId, readonly TsirExpr[]> | undefined
    const knownNames = new Map<string, boolean>()
    const isMade = (value: TsirExpr): boolean =>
      made(value) || flowExact(value, undefined, shallowCtx) || identitySources(value, { acrossRetyping: true }).every((leaf) => {
        if (leaf.k !== "var") return leaf !== value && leaf.k === "call" ? isMade(leaf) : madeHere(leaf)
        const name = String(leaf.ref)
        const known = knownNames.get(name)
        if (known !== undefined) return known
        // A name that is asked for while it is looked at is no evidence of itself.
        knownNames.set(name, false)
        const fn = functionsById.get(decl)
        const given = (definitions ??= fn === undefined ? new Map() : localDefinitions(fn).defs).get(name as LocalId)
        const all = given !== undefined && given.every(isMade)
        knownNames.set(name, all)
        return all
      })
    /** Whether `each` holds for every element of the list `value`: the ones of a literal, and what the function of a `map` gives back. */
    const holdsMade = (value: TsirExpr, each: (item: TsirExpr) => boolean): boolean =>
      identitySources(value, { acrossRetyping: false }).every((leaf) => {
        if (leaf.k === "array") return leaf.items.every((item) => (item.k === "spread" ? holdsMade(item.value, each) : each(item.value)))
        const callback = leaf.k === "libCall" && builtinCallOf(leaf)?.ref.member === "map" ? leaf.args[0] : undefined
        return callback?.k === "lambda" && lambdaReturns(callback).every(each)
      })
    /** Whether the program makes `value` and all that is in it. */
    const isWhollyMade = (value: TsirExpr): boolean => {
      const own = unaliased(value.type, decls)
      if (own.k === "array" && !holdsNothing(own.elem, decls)) return holdsMade(value, isWhollyMade)
      return isMade(value) && (own.k === "array" || (own.k === "map" && holdsNothing(own.value, decls)))
    }
    const judgeKind = ({ value, ...question }: KindAsked, span: SourceSpan): void => {
      const { asks } = question
      const answers = kindAnswers(value.type, question, decls, (record) => classes.has(record.id))
      if (answers.length === 0 || (asks === "flat" ? holdsMade(value, isMade) : isMade(value))) return
      for (const answer of answers) {
        if (answer.k === "assumed") relyOnKind(span, ASKED_BY[asks], describeType(answer.type, decls), answer.is)
        else report(`${ASKED_BY[asks]} of ${describeValue(value)}: ${PLAIN_NAMES[answer.of]} has the type \`${allFields(answer.record).length === 0 ? "{}" : answer.record.name}\` as it is, and the model answers as for an object. A parameter of the type \`unknown\` holds which kind of value it is (spec 007 §6)`)
      }
    }
    for (const { value, to } of sitesOf(decl)) {
      const given = kindsGivenUp(value.type, to, decls)
      if (given.length > 0 && !isWhollyMade(value)) for (const { type, is } of given) relyOnKind(value.span, "what an `unknown` holds", describeType(type, decls), is)
    }
    // One total walk: every reflective call and every spread construction,
    // in every position (T-P0-38).
    visit({
      expr: (expr) => {
        const open = narrowedOpenRecord(expr, locals, decls)
        if (open !== undefined) report(`${describeValue(expr)} is read as ${describeType(expr.type, decls)}, narrower than the records with no tag it is declared at (${open.name}): the model does not hold which member a value is (spec 007 §6)`)
        for (const [from, to] of holdsOpen ? retypedParts(expr, locals, known) : []) {
          const claimed = walked(nonRecordPart(from, to, known, new RelatedPairs(true), [typeOrigin(from, known)], false))
          if (claimed !== undefined) report(`${describeValue(expr)} is read as ${describeType(to, decls)}${claimed.path === "" ? "" : ` at \`${claimed.path}\``}: ${NIL_KEY_REASON}; nothing checks that the value has no such key`)
        }
        const nil = nilKeyBuilt(expr, known)
        if (nil !== undefined) report(`${describeValue(expr)} builds the records with no tag ${nil.record.name} with \`${nil.name}\`: ${NIL_KEY_REASON}`)
        const present = presenceTested(expr)
        if (present !== undefined) tests.add(present)
        const left = undeclaredRead(expr, decls)
        if (left !== undefined && expr.k === "field") {
          // The presence of the field, and the field where a test, an assignment or a predicate says that it is present
          // (T-P6-178). Of a value built here every key is known; any other may hold what its member does not declare.
          if (!tests.has(expr) && expr.type.k === "option") report(`${describeValue(expr)} reads \`${expr.name}\`, which a member of the records with no tag ${left.name} may not declare, so the value there may be of any type (spec 007 §6)`)
          else if (!flowExact(expr.obj, undefined, shallowCtx)) {
            direct.push({
              decl,
              span: expr.span,
              note: `${decl} relies on realm assumption 6 (${REALM_ASSUMPTIONS[5]}): a value typed as a member of the records with no tag ${left.name} that does not declare \`${expr.name}\` holds no property of that name, own or inherited, so ${tests.has(expr) ? "its presence" : "its value"} is the declared field's (spec 007 §6)`,
            })
          }
        }
        for (const read of reflectiveReads(expr)) check(read.value, read.deep, "reflective operation")
        const indexed = readByIndex(expr, { resolve: (id) => decls.get(id) })
        if (indexed !== undefined) check(indexed, false, "`Array.from`, which reads each index below the `length`,")
        if (expr.k === "libCall" && formOfValue(expr.form)?.seesHiddenKeys === true) {
          const object = expr.args[0]!
          if (!keeps(object)) {
            report(`\`Object.hasOwn\` of ${describeValue(object)}: it may have an own key that is not enumerable, which \`Object.hasOwn\` sees and the model does not hold. The call is accepted for an object that a literal or \`Object.fromEntries\` makes here and that is only read: by key, or by \`Object.keys\`, \`values\`, \`entries\` and \`hasOwn\` (spec 007 R-Exact)`)
          }
        }
        for (const asked of kindsAsked(expr)) judgeKind(asked, expr.span)
        const dated = expr.k === "typeTest" && expr.op === "instanceof" ? recordOf(recordMemberType(expr.arg.type, decls), decls) : undefined
        if (dated !== undefined) relyOnKind(expr.span, "`instanceof Date`", dated.name, "an object record, never an array, a function, a `Date` or a primitive that holds its fields")
        if (expr.k === "spreadUpdate") for (const site of updateSites(expr)) check(site.value, false, "spread construction", site)
        if (expr.k === "spreadMerge") for (const site of mergeSites(expr, decls)) check(site.value, false, "spread construction", site)
      },
      stmt: (stmt) => {
        for (const asked of testedBy(stmt)) judgeKind(asked, asked.value.span)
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
    const shallow = exactLocalsOf(fn, shallowFns, false, mutators, decls, classes, shallowConsts)
    const shallowCtx: Exactness = { locals: shallow, fns: shallowFns, consts: shallowConsts, deep: false, decls, classes }
    const deepCtx: Exactness = { locals: exactLocalsOf(fn, deepFns, true, mutators, decls, classes, deepConsts), fns: deepFns, consts: deepConsts, deep: true, decls, classes }
    checkBody(fn.id, (visitor) => walkStmts(fn.body, visitor), shallowCtx, deepCtx, declaredExact, fn.params)
    exactLocalsByFn.set(fn.id, [...shallow.keys()])
  }
  // A module constant's initializer reflects too (`const K = Object.keys(X)`):
  // it has no locals, only the exact-result functions.
  for (const constant of constants) {
    const none: DeclaredAt = new Map()
    checkBody(constant.id, (visitor) => walkExpr(constant.value, visitor), { locals: none, fns: shallowFns, consts: shallowConsts, deep: false, decls, classes }, { locals: none, fns: deepFns, consts: deepConsts, deep: true, decls, classes }, new Set(), [])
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
  const refsOf = new Map(bodies.map(({ id, refs }) => [id as string, refs] as const))
  addReaching(relying, refsOf.keys(), (id) => refsOf.get(id)!.map((ref) => ref.id))
  for (const { id, refs } of bodies) {
    const through = new Set<string>([id])
    for (const ref of refs) {
      if (!relying.has(ref.id) || through.has(ref.id)) continue
      through.add(ref.id)
      reliances.push({ decl: id, span: ref.span, note: `${id} relies on realm assumption 6 (${REALM_ASSUMPTIONS[5]}) through ${ref.id}` })
    }
  }
  reliances.sort((a, b) => a.decl.localeCompare(b.decl) || a.span.start - b.span.start || a.note.localeCompare(b.note))

  return { exactLocalsByFn, exactResults: [...shallowFns].sort() as DeclId[], violations, assumptions, reliances }
}

// ---------------------------------------------------------------------------
// The own-key list of an exact module constant (T-P6-24, spec 007 §6)
// ---------------------------------------------------------------------------

/** Whether `key` is an array index (ECMA-262 §6.1.7: a canonical numeric string whose value is an integer in
 * [0, 2³² − 2]). OrdinaryOwnPropertyKeys (§10.1.11.1) lists these first, in ascending numeric order. */
export function isArrayIndexKey(key: string): boolean {
  return /^(?:0|[1-9][0-9]*)$/.test(key) && Number(key) < 4294967295
}

/** The own property keys of an object created by a literal whose members define `keys` in source order, in the order
 * `Object.keys` lists them (ECMA-262 OrdinaryOwnPropertyKeys): the array indices ascending, then the other strings in
 * creation order. A key defined twice keeps its first position (a redefinition does not move it). */
export function ownKeysInOrder(keys: readonly string[]): readonly string[] {
  const unique = [...new Set(keys)]
  const indices = unique.filter(isArrayIndexKey).sort((a, b) => Number(a) - Number(b))
  return [...indices, ...unique.filter((key) => !isArrayIndexKey(key))]
}

type ExtCallExpr = Extract<TsirExpr, { readonly k: "extCall" }>

/** The list `Object.keys` / `values` / `entries` returns on the exact module constant `constant` (its value is an
 * `object` literal, `exactConstants`), or undefined when the call is not one of them, or its result type is not the
 * list the elements are built at (a `values` / `entries` element of another type than the field's would need a
 * conversion). `keys` is the key strings, `values` the field reads `c.k`, `entries` the pairs `[k, c.k]`, in the order
 * of `ownKeysInOrder` over the literal's members. */
function listedReflection(call: ExtCallExpr, constant: TsirConst, decls: ReadonlyMap<string, TsirTypeDecl>): TsirExpr | undefined {
  const builtin = builtinCallOf(call)
  if (builtin === undefined || builtin.ref.owner !== "Object" || builtin.ref.placement !== "static") return undefined
  const target = call.args[0]
  const value = constant.value
  const record = recordOf(constant.type, decls)
  if (call.args.length !== 1 || target?.k !== "var" || value.k !== "object" || record === undefined || call.type.k !== "array") return undefined
  const keys = ownKeysInOrder(value.fields.map((f) => f.name))
  const fields = new Map(allFields(record).map((f) => [f.name, f] as const))
  if (keys.length !== fields.size || keys.some((key) => fields.get(key)?.optional !== false)) return undefined
  const span = call.span
  const elem = call.type.elem
  const str = (key: string): TsirExpr => ({ k: "lit", value: key, type: { k: "lit", value: key }, span })
  const read = (key: string): TsirExpr => ({ k: "field", obj: { ...target }, name: key, optionalChain: false, type: fieldValueType(fields.get(key) as TsirField), span })
  let items: readonly TsirExpr[]
  switch (builtin.ref.member) {
    case "keys":
      if (elem.k !== "str") return undefined
      items = keys.map(str)
      break
    case "values":
      items = keys.map(read)
      if (items.some((item) => !sameType(typeOf(item), elem))) return undefined
      break
    case "entries":
      if (elem.k !== "tuple" || elem.elems.length !== 2 || elem.elems[0]?.k !== "str" || keys.some((key) => !sameType(typeOf(read(key)), elem.elems[1]))) return undefined
      items = keys.map((key): TsirExpr => ({ k: "array", items: [{ k: "item", value: str(key) }, { k: "item", value: read(key) }], type: elem, span }))
      break
    default:
      return undefined
  }
  return { k: "array", items: items.map((item) => ({ k: "item" as const, value: item })), type: call.type, span }
}

/** `value` with every `Object.keys` / `values` / `entries` of an exact module constant replaced by its list
 * (`listedReflection`); the same object when nothing below it changes. A type holds no call, so it stays
 * as it is: it is one object at every place that mentions it, and a walk along each path to it may not end (T-P6-649). */
function withListedReflection<T>(value: T, constants: ReadonlyMap<string, TsirConst>, decls: ReadonlyMap<string, TsirTypeDecl>): T {
  if (value === null || typeof value !== "object") return value
  if (Array.isArray(value)) {
    const mapped = value.map((item) => withListedReflection(item, constants, decls))
    return (mapped.some((item, i) => item !== value[i]) ? mapped : value) as T
  }
  const node = value as Record<string, unknown>
  if (isShareable(node)) return value
  if (node["k"] === "extCall" && Array.isArray(node["args"])) {
    const call = node as unknown as ExtCallExpr
    const arg = call.args[0]
    const constant = arg?.k === "var" ? constants.get(String(arg.ref)) : undefined
    const listed = constant === undefined ? undefined : listedReflection(call, constant, decls)
    if (listed !== undefined) return listed as T
  }
  let changed = false
  const out: Record<string, unknown> = {}
  for (const key of Object.keys(node)) {
    out[key] = withListedReflection(node[key], constants, decls)
    if (out[key] !== node[key]) changed = true
  }
  return (changed ? out : value) as T
}

/** Lowers every `Object.keys` / `values` / `entries` of an exact module constant (`exactConstants`, shallow) to the
 * list it returns, computed from the constant's literal (T-P6-24, spec 007 §6): the extraction runs this on the FINAL
 * program, once the ownership and module-state refusals are in, so the constant is still in the program (its readers
 * were refused with it otherwise) and the exactness judgement is the one R-Exact made. A built-in that no call uses any
 * more leaves its module's externals. The read is otherwise an opaque external whose answer the model does not know.
 * Mutates `program` (its `modules`), like `refuseAfterLowering`. */
export function listExactConstantReflection(program: TsirProgram): void {
  const functions = program.modules.flatMap((m) => m.functions)
  const constants = program.modules.flatMap((m) => m.constants)
  const decls = new Map<string, TsirTypeDecl>(program.modules.flatMap((m) => m.types.map((t) => [t.id as string, t] as const)))
  const mutators = new Set(functions.filter((fn) => fn.effects.mutatesParams.length > 0).map((fn) => fn.id))
  const exact = exactConstants(functions, constants, false, mutators, decls)
  const table = new Map(constants.filter((c) => exact.has(c.id)).map((c) => [c.id as string, c] as const))
  if (table.size === 0) return
  ;(program as { modules: readonly TsirModule[] }).modules = program.modules.map((module) => {
    const rewritten = withListedReflection({ functions: module.functions, constants: module.constants }, table, decls)
    if (rewritten.functions === module.functions && rewritten.constants === module.constants) return module
    const used = new Set<string>()
    walkExternals([rewritten.functions, rewritten.constants], used)
    return { ...module, functions: rewritten.functions, constants: rewritten.constants, externals: module.externals.filter((e) => used.has(e.id)) }
  })
}

/** Every external id an `extCall` below `value` names. */
function walkExternals(value: unknown, out: Set<string>): void {
  forEachNode(value, (node) => {
    if (node["k"] === "extCall" && typeof node["ext"] === "string") out.add(node["ext"])
  })
}

// ---------------------------------------------------------------------------
// A wider record value at a record class argument (T-P6-70)
// ---------------------------------------------------------------------------

/** A wider record value at an argument of a program function's call whose parameter is a record class (T-P6-67's
 * refusal, deferred by the lowering, `lower/expr.ts` `widerRecordClassValue`): the conversion to the class's record
 * drops an own property the JavaScript object keeps, which is unobservable when the narrowed value never leaves the
 * callee. `message` is T-P6-67's refusal text; `span` the argument's. `below` is the refusal text of a second flow, below
 * the argument, which no callee excuses (T-P6-83). */
export interface ArgumentNarrowing {
  readonly callee: DeclId | LocalId
  readonly index: number
  readonly message: string
  readonly span: SourceSpan
  readonly below?: string
}

type CallExpr = Extract<TsirExpr, { readonly k: "call" }>

/** The deferred narrowings of each call node, keyed by the call's span object: a rewrite of the lowered program copies a
 * node's fields (`{ ...call, args }`), and the span object with them, so the key survives it. Written only by the
 * lowering (`noteArgumentNarrowings`), read only by `argumentNarrowingRefusals`. */
const ARGUMENT_NARROWINGS = new WeakMap<SourceSpan, readonly ArgumentNarrowing[]>()

/** The lowering's hand-off (T-P6-70): the arguments of `call` whose wider record value it did not refuse. */
export function noteArgumentNarrowings(call: CallExpr, narrowings: readonly Omit<ArgumentNarrowing, "callee">[]): void {
  if (narrowings.length === 0) return
  ARGUMENT_NARROWINGS.set(call.span, narrowings.map((narrowing) => ({ ...narrowing, callee: call.callee })))
}

/** One post-lowering `TSL-E214` refusal: the declaration holding the call, and the reason. */
export interface ArgumentNarrowingRefusal {
  readonly decl: DeclId
  readonly code: "TSL-E214"
  readonly message: string
}

/** T-P6-70: every deferred narrowing of the program whose callee can let the narrowed value out (`narrowingEscape`),
 * as a `TSL-E214` refusal of the declaration that holds the call (T-P6-67's message, the argument's position and the
 * reason). A narrowing whose callee cannot let it out is admitted: the callee reads only fields the class's record holds,
 * and they agree on both sides; one with a second flow below the argument is refused all the same (T-P6-83). Deterministic: declarations in program order, calls in walk order; a repeated finding is
 * folded by `ownershipFindings`. */
export function argumentNarrowingRefusals(program: TsirProgram): readonly ArgumentNarrowingRefusal[] {
  const functions = new Map<string, TsirFunction>(program.modules.flatMap((m) => m.functions.map((fn) => [fn.id as string, fn] as const)))
  const decls = new Map<string, TsirTypeDecl>(program.modules.flatMap((m) => m.types.map((t) => [t.id as string, t] as const)))
  const out: ArgumentNarrowingRefusal[] = []
  const scan = (decl: DeclId, visit: (visitor: TsirVisitor) => void): void => {
    visit({
      expr: (expr) => {
        if (expr.k !== "call") return
        for (const narrowing of ARGUMENT_NARROWINGS.get(expr.span) ?? []) {
          if (narrowing.callee !== expr.callee) continue
          const callee = functions.get(expr.callee)
          const reason = narrowingEscape(callee, narrowing.index, decls)
          // What the callee excuses is the key dropped at the argument itself, not one dropped below it (T-P6-83).
          const found = reason === undefined ? narrowing.below : narrowing.message
          if (found === undefined) continue
          const name = callee?.name ?? String(expr.callee)
          const where = `${found}; it is argument ${narrowing.index + 1} of the call of ${name} at ${narrowing.span.file}:${narrowing.span.line}:${narrowing.span.column}`
          const message = reason === undefined ? where : `${where}, and ${name} can let the narrowed value out: ${reason}`
          out.push({ decl, code: "TSL-E214", message })
        }
      },
    })
  }
  for (const module of program.modules) {
    for (const fn of module.functions) scan(fn.id, (visitor) => walkStmts(fn.body, visitor))
    for (const constant of module.constants) scan(constant.id, (visitor) => walkExpr(constant.value, visitor))
  }
  return out
}

/** Why the callee `fn` can let the value at its parameter `index` out of the call, or `undefined` when it cannot (T-P6-70).
 * It cannot when: it throws nothing (its effect summary's `throws`: transitive over its callees, and set by any external
 * call, since `refineThrowEffects`; it agrees with the typed `TsirFunction.throws` by construction, `effects.ts`); its
 * result type and its other parameters' types hold no record (a narrowed value has nowhere to go but those, and the throw
 * channel: module state and parameter writes are refused at lowering, TSL-E231, TSL-E313); and its body uses the
 * parameter only as the object of field reads (it returns, throws, stores, captures or passes on nothing of it). A callee
 * that is not a function of the program (a refused one, a constant's function value) is judged able to. */
function narrowingEscape(fn: TsirFunction | undefined, index: number, decls: ReadonlyMap<string, TsirTypeDecl>): string | undefined {
  if (fn === undefined) return "it is no function of the extracted program, so its body cannot be judged"
  const param = fn.params[index]
  if (param === undefined || param.rest === true) return "the argument is no parameter of its own"
  if (fn.effects.throws) return "it may throw, and a thrown value can be the narrowed one"
  if (holdsRecord(fn.result, decls, 0)) return "its result type holds a record, which can be the narrowed value"
  for (const other of fn.params) {
    if (other !== param && holdsRecord(other.type, decls, 0)) return `its parameter ${other.name} holds a record, which can be given the narrowed value`
  }
  if (usedBeyondFieldReads(fn.body, param.id)) return `it uses ${param.name} other than by reading its fields (it returns, throws, stores, captures or passes it on)`
  return undefined
}

/** Whether a value of `type` can hold a record (or any value the analysis cannot see into): a reference to a record, a
 * union of records or an unresolved declaration, a library or opaque value (`unknown`, `{}`, an Effect: the model does not
 * see into it), or a container or function type over one. An enum or a primitive union holds none. An alias is read as
 * what it names, at no depth; an alias cycle stays an alias and is judged to hold one. */
function holdsRecord(type: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>, depth: number, met: Set<object> = new Set()): boolean {
  if (depth > 16) return true
  const holds = (inner: TsirType): boolean => holdsRecord(inner, decls, depth + 1, met)
  const resolved = unaliased(type, decls)
  if (metAgain(resolved, met)) return false
  switch (resolved.k) {
    case "ref": {
      const decl = decls.get(resolved.decl)
      if (decl === undefined) return true
      if (decl.k === "enum") return false
      if (decl.k === "typeofUnion") return decl.members.some(holds)
      return true
    }
    case "array":
    case "set":
      return holds(resolved.elem)
    case "option":
      return holds(resolved.some)
    case "tuple":
      return resolved.elems.some(holds)
    case "map":
      return holds(resolved.key) || holds(resolved.value)
    case "fn":
      // Not its thrown type: a function value the callee returns is built or referenced in its body, and a throw of
      // either is the callee's own (`refineThrowEffects` walks lambda bodies and counts a reference as a call).
      return resolved.params.some(holds) || holds(resolved.result)
    case "lib":
    case "opaque":
      return true
    default:
      return false
  }
}

/** Whether the body uses the local `id` other than as the object of a field read (`p.x`): any statement or expression
 * with it as a direct child that is not such a read. A node reachable twice is visited once by the walk, so the test is
 * on each (node, child) pair, which does not depend on where the node sits. */
function usedBeyondFieldReads(body: readonly TsirStmt[], id: LocalId): boolean {
  const isIt = (part: unknown): boolean => !Array.isArray(part) && (part as TsirExpr).k === "var" && (part as { readonly ref: string }).ref === id
  let used = false
  walkStmts(body, {
    stmt: (statement) => {
      if (stmtParts(statement).some(isIt)) used = true
    },
    expr: (expr) => {
      if (expr.k === "field") return
      if (exprParts(expr).some(isIt)) used = true
    },
  })
  return used
}
