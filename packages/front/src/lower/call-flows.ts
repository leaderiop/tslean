import { allFields, fieldValueType, recordsOf, unaliased, type Diagnostic, type TsirExpr, type TsirType, type TsirTypeDecl, metAgain, typeKey } from "@ts-lean/tsir"
import { libTypeFacts } from "@ts-lean/tsir/builtins"
import { certain, SyntaxKind, type CheckerAdapter, type Node, type SignatureRef, type TypeFact } from "../tsapi.ts"
import { typeDiagnostic } from "../types/codes.ts"
import { declarations, type CheckerType, type TypeMapContext } from "../types/context.ts"
import { withDetachedMapper, type DetachedMapper } from "../types/detached.ts"
import { orderedProperties } from "../types/member-order.ts"
import { memberText } from "../types/names.ts"
import { throughSubstitution } from "../types/substitution.ts"
import { describeType, elementOrigins, fieldOrigins, flowReason, nonRecordFlow, originsOf, resultOrigins, type Origin } from "../ownership/exact.ts"
import { spanOf } from "../span.ts"
import { refuseExpr, type LowerContext } from "./context.ts"
import { anyOfCallback, typeArgumentAtItsPlace } from "./expr/demanded-type.ts"
import { LANDED } from "./expr/landing.ts"
import { refuseType } from "./expr/lowered.ts"
import type { Lowered } from "./expr/lowered.ts"

/** Non-record values passed to a library or external call (T-P3-15, spec 007
 * §6 *Non-record values*).
 *
 * A library or external callee is not in the program, so the flow sites of
 * `programFlows` (spec 005 §6.1, consumed by R-Exact in `exact.ts`) cannot see
 * what its parameters are: TSIR
 * keeps the call's arguments and result, not the callee's instantiated
 * signature. Yet the translation builds an external's Lean signature FROM THE
 * CALL SITE (its type variables unify with whatever the arguments are), so a
 * non-record value handed to a record-typed parameter type-checks:
 * `Array.from(xss, (l: Len) => ({ ...l }))` with `xss: number[][]` hands each
 * array to a callback that spreads it as a `Len` (Node: `length` is lost), and
 * `Array.of<Len>(xs)`, `[{ length: 1 }].fill(xs)`,
 * `new Map<string, Len>().set("a", xs)` put an array where the result's type
 * says a `Len` (review of T-P3-15).
 *
 * So at the call itself, each argument's type is related to the parameter type
 * of the checker's RESOLVED signature (type arguments inferred or given
 * explicitly; a rest parameter's element), with `nonRecordFlow` (records
 * field-wise, elements, options, function types with their parameters
 * contravariantly). A parameter type the mapper cannot represent is taken
 * apart by the rule table of `relateArgument` (R1 to R9, spec 007 §6): the
 * relation is TOTAL, so every parameter type is related by a named rule,
 * refused (R9b) or vacuous (R9a): none is silently "unrelated" (T-FLOW-11, C01.7).
 * A parameter whose DECLARED type is a type parameter of the callee's own signature is related through its base constraint, not
 * through the instantiated type (the argument's own: `parameterThrough`, T-FLOW-22, C01.16). A parameter whose declared type MENTIONS a
 * constrained one below its top (`ReadonlyArray<T>`, `Box<T>`, `() => T`) is related as declared with a substitution: the constrained
 * type parameter becomes its base constraint, an unconstrained one its instantiation (`Substitution`, T-FLOW-29, C01.23). A recursive
 * constraint (`T extends Sized<T>`) is related with the substitution below it, and a non-record value where it declares a record shape
 * is a flow (T-FLOW-34, C01.28).
 * A finding refuses the call with a located `TSL-E305` at the argument. */

// ---------------------------------------------------------------------------
// The relation (T-FLOW-11, spec 007 §6: the rule table R1 to R9)
// ---------------------------------------------------------------------------

/** Where a non-record value lands: the type it lands at, a path below the
 * argument (`[]` an element, `(param n)` / `(result)` a function's, a field's
 * name) and what the value is at runtime. */
interface Found {
  readonly to: TsirType
  readonly path: string
  readonly kind: string
}

export type Rule = "R1" | "R2" | "R3" | "R4" | "R5" | "R6" | "R7" | "R8" | "R9a"

/** The outcome of relating one argument to one parameter type. There is no
 * outcome "nothing": the type makes silence unrepresentable (C01.7).
 *  - `related`: no non-record value can land at a declared record, by `rule`;
 *  - `flow`: a non-record value lands at a declared record (TSL-E305, R1 to R7);
 *  - `residual`: the parameter type cannot be taken apart and the argument holds a
 *    non-record value: refused (TSL-E305, R9b).
 * R9c (a residual kind a Node probe shows cannot deliver the flow, recorded as a located
 * realm-6 reliance) has no member: the census (qadi, the fixture apps) refused no
 * declaration by R9b, so no residual kind is justified and there is no producer. */
export type Relation =
  | { readonly k: "related"; readonly rule: Rule }
  | { readonly k: "flow"; readonly to: TsirType; readonly path: string; readonly kind: string; readonly through?: string }
  | { readonly k: "residual"; readonly kind: string; readonly typeText: string; readonly unread?: true }

/** What a rule answers: its verdict, or `NOT_APPLICABLE` when the parameter type
 * is not of its shape (the next rule is asked). R9 ends every walk. */
type Settled = Relation
const NOT_APPLICABLE = Symbol("not applicable")
type Verdict = Settled | typeof NOT_APPLICABLE

/** What the supplied side of a relation is: its TSIR type, the checker type of the value when the
 * argument's own type names it (a union parameter keeps the constituents that checker type is assignable to), and what the
 * lowered argument shows of the value beyond its type (T-P6-297), when it shows something. */
interface Site {
  readonly mapped: TsirType
  readonly source: CheckerType | undefined
  readonly origins?: readonly Origin[] | undefined
}

/** What the argument shows of the element of `site`, a list: of its element `at` where the list is a tuple. */
const elementShown = (walk: Walk, site: Site, elem: TsirType, at?: number): readonly Origin[] | undefined => (site.origins === undefined ? undefined : elementOrigins(site.origins, at, elem, decls(walk)))

/** What the argument shows of the field `name` of `site`, a record. */
const fieldShown = (walk: Walk, site: Site, name: string): readonly Origin[] | undefined => (site.origins === undefined ? undefined : fieldOrigins(site.origins, name, decls(walk)))

interface Walk {
  readonly adapter: CheckerAdapter
  readonly types: TypeMapContext
  readonly scratch: DetachedMapper
  readonly at: Node
  /** The declared reading (T-FLOW-29): what each own type parameter of the callee stands for, by type id; `undefined` elsewhere. */
  readonly substitution: Substitution | undefined
  /** Is the parameter type the constraint of a type parameter (T-P6-406)? It is then what the callee knows of a value that keeps its
   * own type, so a type that names no property (`object`) finds nothing there. */
  readonly bound: boolean
  /** The pairs of types that this relation has asked about, shared by all of its walks. */
  readonly pairs: Pairs
}

/** An answer, and the outermost open pair it rests on (its place in `Pairs.open`; `Infinity`: none). */
interface Answer {
  readonly verdict: Settled
  rests: number
}

/** The pairs of an argument type and a parameter type that one relation asks about, each once (T-P6-663). A pair that is met again
 * below itself is related as far as that way goes: a flow lies at a finite depth, so another way finds it. */
interface Pairs {
  readonly answers: Map<string, Answer>
  /** The pairs that are being related now, outermost first, each with its place. */
  readonly open: Map<string, number>
  /** The answers that rest on an open pair. They go when that pair is not related. */
  readonly resting: string[]
  /** The outermost open pair that what is being related now rests on. */
  rests: number
  asked: number
  readonly builds: Map<object, number>
}

const noPairs = (): Pairs => ({ answers: new Map(), open: new Map(), resting: [], rests: Infinity, asked: 0, builds: new Map() })

/** What an own type parameter of the callee stands for where the declared parameter type mentions it (T-FLOW-29, C01.23):
 *  - `constraint`: its base constraint (the callee knows a value it RECEIVES there only as that); `name` is the type parameter's;
 *  - `instantiation`: an unconstrained one, the type the call gives it (the explicit or the inferred type argument, `typeArgumentsOf`);
 *  - `unanswered`: a declared constraint the checker cannot answer (`T extends U, U extends T`): the type parameter itself, a residual. */
export type Substitute =
  | { readonly k: "constraint"; readonly parameter: CheckerType; readonly type: CheckerType; readonly name: string }
  | { readonly k: "instantiation"; readonly parameter: CheckerType; readonly type: CheckerType }
  | { readonly k: "unanswered"; readonly parameter: CheckerType }
export type Substitution = ReadonlyMap<number, Substitute>

/** The residual kind of an own type parameter whose declared constraint the checker cannot answer. */
const UNANSWERED = "type parameter whose constraint the checker cannot answer"

/** A type that grows at each level (`interface G<T> { next: G<T[]> }`) has no last pair. The relation of one ends at this depth, or
 * after this many pairs, and refuses. The type mapper itself goes 32 levels deep (`TSL-E118`), and an option takes two steps a level. */
const MAX_DEPTH = 100
const MAX_PAIRS = 2_000
const related = (rule: Rule): Settled => ({ k: "related", rule })
const decls = (walk: Walk): ReadonlyMap<string, TsirTypeDecl> => declarations(walk.types)

/** The type facts of a parameter type no declared record is reachable in
 * (R8): the scalar kinds, their literal and enum forms, and the three top and
 * bottom types. */
const INERT_FACTS: ReadonlySet<TypeFact> = new Set<TypeFact>([
  "any", "unknown", "never", "number", "string", "boolean", "bigint", "literal", "undefined", "null", "void", "esSymbol",
  "numberLike", "stringLike", "bigintLike", "booleanLike", "esSymbolLike", "enumLike", "enum",
  "templateLiteral", "stringMapping",
])

/** True when a value of `type` can reach no declared record: every fact it has is inert. The enumeration of
 * the lazy fact set settles every fact natively, so it runs INSIDE `certain` (a contained panic throws). */
function isInert(walk: Walk, type: CheckerType): boolean {
  const facts = certain(() => [...walk.adapter.typeFacts(type)])
  return facts.length > 0 && facts.every((fact) => INERT_FACTS.has(fact))
}

/** True when a TSIR type can hold a declared record at some depth: a record or union declaration, an
 * element, field, entry, parameter or result of one, an opaque value or a library value (unknown). */
function reachesRecord(type: TsirType, table: ReadonlyMap<string, TsirTypeDecl>, met: Set<object> = new Set()): boolean {
  const value = unaliased(type, table)
  if (metAgain(value, met)) return false
  switch (value.k) {
    case "ref": {
      const decl = table.get(value.decl)
      return decl?.k === "record" || decl?.k === "union" || (decl?.k === "typeofUnion" && decl.members.some((m) => reachesRecord(m, table, met)))
    }
    case "array":
    case "set":
      return reachesRecord(value.elem, table, met)
    case "tuple":
      return value.elems.some((e) => reachesRecord(e, table, met))
    case "option":
      return reachesRecord(value.some, table, met)
    case "map":
      return reachesRecord(value.key, table, met) || reachesRecord(value.value, table, met)
    case "fn":
      return value.params.some((p) => reachesRecord(p, table, met)) || reachesRecord(value.result, table, met)
    case "lib":
    case "opaque":
      return true
    default:
      return false
  }
}

/** A lost read of the parts of `whole` answers `whole` itself. That says nothing: met again, it would count as looked at, or as related. */
const isPart = (walk: Walk, part: CheckerType, whole: CheckerType): boolean => walk.adapter.typeId(part) !== walk.adapter.typeId(whole)

/** True when no declared record is reachable in a value of the checker type `type`: inert facts; a type the
 * mapper takes that reaches no record; a union or an intersection of such; an object type (not a mapped one,
 * whose template the checker does not expand) whose properties, index signatures and call signatures are all such.
 * Each type is looked at once: one record anywhere decides. A type that grows without end is not shown to hold none. */
function holdsNoRecord(walk: Walk, type: CheckerType, depth = 0, met: Set<number> = new Set()): boolean {
  if (met.has(walk.adapter.typeId(type))) return true
  if (depth > MAX_DEPTH || met.size >= MAX_PAIRS) return false
  met.add(walk.adapter.typeId(type))
  if (isInert(walk, type)) return true
  const mapped = walk.scratch.map(type, walk.at)
  if (mapped !== undefined) return !reachesRecord(mapped, decls(walk))
  const facts = walk.adapter.typeFacts(type)
  if (facts.has("union")) return certain(() => walk.adapter.unionParts(type)).every((part) => isPart(walk, part, type) && holdsNoRecord(walk, part, depth + 1, met))
  if (facts.has("intersection")) return certain(() => walk.adapter.intersectionParts(type)).every((part) => isPart(walk, part, type) && holdsNoRecord(walk, part, depth + 1, met))
  if (!facts.has("object") || facts.has("mapped")) return false
  const properties = certain(() => walk.adapter.properties(type)).map((symbol) => certain(() => walk.adapter.typeOfSymbol(symbol)))
  const indexed = certain(() => walk.adapter.indexInfos(type)).map((info) => info.value)
  const signatures = certain(() => walk.adapter.callSignatures(type)).flatMap((signature) => [certain(() => walk.adapter.signatureShape(signature).returnType)])
  return [...properties, ...indexed, ...signatures].every((member) => member !== undefined && holdsNoRecord(walk, member, depth + 1, met))
}

/** What the parameter type is, for the R9 message: "a <kind>". */
function residualKind(walk: Walk, type: CheckerType): string {
  const facts = walk.adapter.typeFacts(type)
  if (facts.has("typeParameter")) return "type parameter"
  if (facts.has("mapped")) return "mapped type"
  if (facts.has("conditional")) return "conditional type"
  if (facts.has("indexedAccess")) return "indexed access type"
  if (facts.has("templateLiteral") || facts.has("stringMapping")) return "string pattern type"
  if (facts.has("substitution")) return "substitution type"
  if (facts.has("error")) return "unresolved type"
  if (facts.has("object")) return "object type the mapper refuses"
  return "type the mapper refuses"
}

const residualOf = (walk: Walk, type: CheckerType, kind: string = residualKind(walk, type)): Settled => ({ k: "residual", kind, typeText: certain(() => walk.adapter.typeText(type, walk.at)) })

/** The first residual, but one of a type that was not read to its end before any other: it decides (`libraryCallFlowRefusal`). */
const heavier = (first: Settled | undefined, next: Settled): Settled => (first === undefined || (first.k === "residual" && first.unread !== true && next.k === "residual" && next.unread === true) ? next : first)

const firstResidual = (verdicts: readonly Settled[]): Settled | undefined => verdicts.filter((verdict) => verdict.k === "residual").reduce<Settled | undefined>(heavier, undefined)

/** The answer for the pair `key`: `settle` is asked once, and a pair that is open counts as related. Of related, residual and flow,
 * a record has the last one among its parts and a union the first, so what an open pair turns out to be can only move an answer towards a flow.
 * A flow is therefore final, and "related" and a residual that rest on an open pair hold only while that one can still be related. (A union in a
 * constraint can name a flow for a residual, `relateToUnion`. The residual would have left the answer to the reading with the type parameter
 * filled in, so a call can be refused that this one accepts, never the other way.) */
function answerOnce(walk: Walk, key: string, declared: CheckerType, depth: number, settle: () => Settled): Settled {
  const pairs = walk.pairs
  const known = pairs.answers.get(key)
  const place = known === undefined ? pairs.open.get(key) : known.rests
  if (place !== undefined) {
    pairs.rests = Math.min(pairs.rests, place)
    return known?.verdict ?? related("R1")
  }
  pairs.asked += 1
  if (depth > MAX_DEPTH || pairs.asked > MAX_PAIRS) {
    const kind = depth > MAX_DEPTH ? `type nested deeper than ${MAX_DEPTH} levels` : `type of more than ${MAX_PAIRS} parts`
    return { ...residualOf(walk, declared, kind), unread: true } as Settled
  }
  const own = pairs.open.size
  const outer = pairs.rests
  const from = pairs.resting.length
  pairs.open.set(key, own)
  pairs.rests = Infinity
  const verdict = settle()
  pairs.open.delete(key)
  const rests = verdict.k !== "flow" && pairs.rests < own ? pairs.rests : Infinity
  // What rested on this pair rests now on what the pair itself rests on, or on nothing.
  for (const resting of verdict.k === "related" ? pairs.resting.slice(from) : pairs.resting.splice(from)) {
    if (verdict.k === "related") {
      const answer = pairs.answers.get(resting) as Answer
      answer.rests = answer.rests < own ? Math.min(answer.rests, rests) : rests
    } else pairs.answers.delete(resting)
  }
  if (rests === Infinity) pairs.resting.length = from
  else pairs.resting.push(key)
  pairs.answers.set(key, { verdict, rests })
  pairs.rests = Math.min(outer, rests)
  return verdict
}

/** What the reading of a parameter type depends on besides the pair: the substitution (a walk has one, or none) and `bound`. */
const readingKey = (walk: Walk): string => `${walk.substitution === undefined ? "" : "s"}${walk.bound ? "b" : ""}`

/** The site as the key of a pair: its type, the checker's type, and what the argument shows. */
function siteKey(walk: Walk, site: Site): string {
  const { builds } = walk.pairs
  const shown = site.origins?.map(({ type, build }) => {
    if (build !== undefined && !builds.has(build)) builds.set(build, builds.size)
    return [typeKey(type), build === undefined ? null : builds.get(build)]
  })
  return JSON.stringify([typeKey(site.mapped), site.source === undefined ? null : walk.adapter.typeId(site.source), shown ?? null])
}

/** Relate `site` to the parameter type `param`: the rules in order; the first that applies decides. In the declared reading a substituted
 * type parameter is related as what it stands for (with no substitution below: a constraint is related as declared, as at the top),
 * except a recursive constraint (`T extends Sized<T>`), which mentions a substituted type parameter itself and keeps the substitution
 * below it (T-FLOW-34, C01.28). `NoInfer<X>` is related as `X`: no rule takes a substitution type apart, so a flow into one was lost
 * in the declared reading, whose residual gives way to the instantiated one (T-P6-65). */
function relate(walk: Walk, site: Site, declared: CheckerType, depth: number): Settled {
  return answerOnce(walk, `${readingKey(walk)}:${walk.adapter.typeId(declared)}:${siteKey(walk, site)}`, declared, depth, () => relatePair(walk, site, declared, depth))
}

function relatePair(walk: Walk, site: Site, declared: CheckerType, depth: number): Settled {
  const param = throughSubstitution(walk.adapter, declared)
  const substitute = walk.substitution?.get(walk.adapter.typeId(param))
  if (substitute !== undefined) {
    if (substitute.k === "unanswered") return residualOf(walk, param, UNANSWERED)
    const recursive = substitute.k === "constraint" && mentionsSubstituted(walk, substitute.type)
    const verdict = relate({ ...walk, substitution: recursive ? walk.substitution : undefined, bound: substitute.k === "constraint" }, site, substitute.type, depth + 1)
    return substitute.k === "constraint" && verdict.k === "flow" ? { ...verdict, through: substitute.name } : verdict
  }
  for (const rule of [mappedRule, unionRule, intersectionRule, libContainerRule, tupleRule, signatureRule, indexRule, keyedRule, fieldRule, inertRule]) {
    const verdict = rule(walk, site, param, depth)
    if (verdict !== NOT_APPLICABLE) return verdict
  }
  return residualOf(walk, param)
}

/** The container kinds `nonRecordFlow` compares element-wise: it has no case for two different kinds, and a
 * `ReadonlyMap<string, number[]>` is structurally a `ReadonlySet<Len>` (F7). A tuple has no kind of its own: TypeScript accepts
 * it only where an array is (and no tuple where a Set or a Map is), so there is no mismatch to find. */
const containerKind = (type: TsirType, table: ReadonlyMap<string, TsirTypeDecl>): "array" | "set" | "map" | undefined => {
  const value = unaliased(type, table)
  if (value.k === "option") return containerKind(value.some, table)
  return value.k === "array" || value.k === "set" || value.k === "map" ? value.k : undefined
}

/** What the argument and the parameter are when they are containers of different kinds, else undefined. */
function containerMismatch(argument: TsirType, param: TsirType, table: ReadonlyMap<string, TsirTypeDecl>): string | undefined {
  const given = containerKind(argument, table)
  const taken = containerKind(param, table)
  return given === undefined || taken === undefined || given === taken ? undefined : `${taken} type whose argument is a ${given}`
}

/** R1: a parameter type the mapper takes is related by the non-record flow of the
 * mapped types; an index-signature Map mapping also receives a record argument's fields. Two containers of
 * different kinds (a Map given where a Set is taken: it iterates entries, not elements) are not related by
 * their element types: a residual (R9b, or vacuous by R9a). */
function mappedRule(walk: Walk, site: Site, param: CheckerType, depth: number): Verdict {
  // A declared type that mentions a substituted type parameter is not the type the call passes: the mapper must not read it.
  if (mentionsSubstituted(walk, param)) return NOT_APPLICABLE
  const mapped = walk.scratch.map(param, walk.at)
  if (mapped === undefined) return NOT_APPLICABLE
  const found = nonRecordFlow(site.mapped, mapped, decls(walk), site.origins, walk.bound)
  if (found !== undefined) return { k: "flow", to: mapped, ...found }
  // A tuple says what is at each position; its index signature is only the union of them all, which no position takes (T-P6-426).
  const viaTuple = tupleRule(walk, site, param, depth)
  const inside = viaTuple === NOT_APPLICABLE ? indexRule(walk, site, param, depth) : viaTuple
  if (inside !== NOT_APPLICABLE) return inside.k === "flow" ? inside : related("R1")
  const mismatch = containerMismatch(site.mapped, mapped, decls(walk))
  return mismatch === undefined ? related("R1") : residualOf(walk, param, mismatch)
}

/** R2: a union is related by the constituents the argument is assignable to. The argument is split first into its
 * own constituents (`X | undefined` is `X` and `undefined`), and each one must be related. A
 * constituent with a checker type keeps only the parameter constituents it is assignable to: it is related when one
 * of them is, a flow only when EVERY one has one, else the residual of one that could not be related. A constituent
 * with no checker type (an element, a function result or a field the argument's type does not name) or assignable
 * to none leaves every parameter constituent a candidate, and then ALL must be related: a vacuous constituent
 * (`undefined`, `number`) the value cannot be assigned to must not absorb the flow of the record-bearing one (F2).
 * In a constraint (T-P6-406) a constituent that finds nothing only because it names no property (`object`) says nothing about the
 * others: `Len | object` is a flow of an array into `Len`.
 * A checker panic is loud (`certain`): a candidate wrongly kept would lose the refusal. */
function unionRule(walk: Walk, site: Site, param: CheckerType, depth: number): Verdict {
  if (!walk.adapter.typeFacts(param).has("union")) return NOT_APPLICABLE
  const parts = certain(() => walk.adapter.unionParts(param))
  if (!parts.every((part) => isPart(walk, part, param))) return residualOf(walk, param)
  let flow: Settled | undefined
  let residual: Settled | undefined
  for (const constituent of argumentConstituents(walk, site)) {
    const verdict = relateToUnion(walk, constituent, parts, depth)
    if (verdict.k === "flow") flow ??= verdict
    else if (verdict.k === "residual") residual = heavier(residual, verdict)
  }
  return residual ?? flow ?? related("R2")
}

/** The argument's own constituents when its checker type is a union (`X | undefined` is `X` and `undefined`: the
 * absent one lands at the parameter's `undefined`); the argument itself otherwise. */
function argumentConstituents(walk: Walk, site: Site): readonly Site[] {
  const source = site.source
  if (source === undefined || !walk.adapter.typeFacts(source).has("union")) return [site]
  const whole = unaliased(site.mapped, decls(walk))
  const present = whole.k === "option" ? whole.some : site.mapped
  const kept = certain(() => walk.adapter.unionParts(source))
  return kept.map((part) => ({ mapped: walk.scratch.map(part, walk.at) ?? present, source: part, origins: site.origins }))
}

/** One constituent of the argument against the constituents of a union parameter. */
function relateToUnion(walk: Walk, site: Site, parts: readonly CheckerType[], depth: number): Settled {
  const checker = site.source
  const decided = checker === undefined ? [] : parts.filter((part) => certain(() => walk.adapter.isAssignable(checker, standsFor(walk, part))) !== false)
  // A constituent that mentions a substituted type parameter (`readonly U[]`) takes no value by the checker, whatever it stands for. The
  // argument was accepted, so it is a value of the only such one when it is assignable to no other (T-P6-334).
  const undecided = checker === undefined || decided.length > 0 ? [] : parts.filter((part) => standsFor(walk, part) === part && mentionsSubstituted(walk, part))
  const assignable = undecided.length === 1 ? undecided : decided
  let flow: Settled | undefined
  let residual: Settled | undefined
  for (const part of assignable.length > 0 ? assignable : parts) {
    const verdict = relate(walk, site, part, depth + 1)
    if (verdict.k === "related" && assignable.length > 0 && (!walk.bound || relate({ ...walk, bound: false }, site, part, depth + 1).k === "related")) return related("R2")
    if (verdict.k === "flow") flow ??= verdict
    else if (verdict.k === "residual") residual = heavier(residual, verdict)
  }
  return residual ?? flow ?? related("R2")
}

/** R3: an intersection is related by its constituents: a flow when ANY has one. */
function intersectionRule(walk: Walk, site: Site, param: CheckerType, depth: number): Verdict {
  if (!walk.adapter.typeFacts(param).has("intersection")) return NOT_APPLICABLE
  let residual: Settled | undefined
  for (const part of certain(() => walk.adapter.intersectionParts(param))) {
    if (!isPart(walk, part, param)) return residualOf(walk, param)
    const verdict = relate(walk, site, part, depth + 1)
    if (verdict.k === "flow") return verdict
    if (verdict.k === "residual") residual = heavier(residual, verdict)
  }
  return residual ?? related("R3")
}

/** The path of a flow found below one element. */
const below = (verdict: Settled, step: string): Settled =>
  verdict.k === "flow" ? { ...verdict, path: verdict.path === "" ? step : `${step}.${verdict.path}` } : verdict

/** The first flow of `verdicts`, else the first residual, else related by `rule`. */
function combine(verdicts: Iterable<Settled>, rule: Rule, step: string): Settled {
  let residual: Settled | undefined
  for (const verdict of verdicts) {
    if (verdict.k === "flow") return below(verdict, step)
    if (verdict.k === "residual") residual = heavier(residual, verdict)
  }
  return residual ?? related(rule)
}

/** R4: a reference whose target the catalogue gives an element argument
 * (`libTypeFacts`: `ArrayLike<T>`, `Iterable<T>`, …) is related by that type
 * argument against EVERY element the argument supplies. */
function libContainerRule(walk: Walk, site: Site, param: CheckerType, depth: number): Verdict {
  const element = elementArgument(walk, param)
  if (element === NOT_APPLICABLE) return NOT_APPLICABLE
  const supplied = suppliedElements(site.mapped, walk.types)
  const sites = supplied !== "unknown" ? suppliedSites(walk, site, supplied) : elementsOfChecker(walk, site)
  if (sites === "unknown") return holdsNoRecord(walk, element) ? related("R4") : residualOf(walk, param, "iterable-like type whose argument supplies unknown elements")
  return combine(sites.map((supplied) => relate(walk, supplied, element, depth + 1)), "R4", "[]")
}

/** The element type argument of a catalogue container reference. */
function elementArgument(walk: Walk, param: CheckerType): CheckerType | typeof NOT_APPLICABLE {
  const name = certain(() => walk.adapter.libraryTypeName(param))
  const facts = name === undefined ? undefined : libTypeFacts(name)
  const element = facts === undefined ? undefined : certain(() => walk.adapter.typeArguments(param))?.[facts.elementArg]
  return element === undefined ? NOT_APPLICABLE : element
}

/** The checker type of the elements of `source`, when it is a catalogue container reference. A Map's elements are its
 * entries: the checker's own `[K, V]` tuple, read as the element of what its `entries()` returns. */
function elementSource(walk: Walk, source: CheckerType | undefined): CheckerType | undefined {
  if (source === undefined) return undefined
  const name = certain(() => walk.adapter.libraryTypeName(source))
  if (name === "Map" || name === "ReadonlyMap") return elementSource(walk, returnTypeOf(walk, memberSource(walk, source, "entries")))
  const element = elementArgument(walk, source)
  return element === NOT_APPLICABLE ? undefined : element
}

/** The checker type `string` a character of a string-like value has: the value's own type when it is `string`, else the
 * return type of its `charAt`, read through the apparent type. NOT the value's own literal or enum type: a character
 * is a plain string, so a constituent equal to the literal or the enum must not absorb its flow (F5). */
function characterSource(walk: Walk, source: CheckerType | undefined): CheckerType | undefined {
  if (source === undefined) return undefined
  const facts = walk.adapter.typeFacts(source)
  if (facts.has("union")) return characterSource(walk, certain(() => walk.adapter.unionParts(source)).find((part) => isPart(walk, part, source)))
  return returnTypeOf(walk, memberSource(walk, source, "charAt"))
}

/** The elements a source argument of a catalogue container type supplies, from its
 * own element argument (`Generator<T, …>`, `IterableIterator<T>`): mapped, or unknown. */
function elementsOfChecker(walk: Walk, site: Site): readonly Site[] | "unknown" {
  const element = elementSource(walk, site.source)
  const mapped = element === undefined ? undefined : walk.scratch.map(element, walk.at)
  return element === undefined || mapped === undefined ? "unknown" : [{ mapped, source: element }]
}

/** The elements `supplied` by an argument, each with its checker type where the argument's own type names it: an
 * array's or a Set's element argument, a Map's entry tuple, a tuple's slots, `string` for the characters of a string,
 * a string literal or a string enum. Elsewhere (a record's index fields) there is none, and a union parameter then
 * relates by every constituent (F2). */
function suppliedSites(walk: Walk, site: Site, supplied: readonly TsirType[]): readonly Site[] {
  const value = unaliased(site.mapped, decls(walk))
  const source = site.source
  const slots = source === undefined || value.k !== "tuple" ? undefined : certain(() => walk.adapter.tupleElements(source))
  const sourceAt = (i: number): CheckerType | undefined => {
    switch (value.k) {
      case "array":
      case "set":
      case "map":
        return elementSource(walk, source)
      case "tuple":
        return slots?.length === value.elems.length ? slots[i]?.type : undefined
      case "str":
      case "lit":
        return characterSource(walk, source)
      case "ref":
        return isEnumDecl(walk, value.decl) ? characterSource(walk, source) : undefined
      default:
        return undefined
    }
  }
  return supplied.map((mapped, i) => ({ mapped, source: sourceAt(i), origins: elementShown(walk, site, mapped, value.k === "tuple" ? i : undefined) }))
}

/** The checker type of the member `name` of an object type. */
function memberSource(walk: Walk, source: CheckerType | undefined, name: string): CheckerType | undefined {
  if (source === undefined || walk.adapter.typeFacts(source).has("union")) return undefined
  const member = certain(() => walk.adapter.properties(source)).find((symbol) => walk.adapter.symbolName(symbol) === name)
  return member === undefined ? undefined : certain(() => walk.adapter.typeOfSymbol(member))
}

const isEnumDecl = (walk: Walk, decl: TsirTypeDecl["id"]): boolean => decls(walk).get(decl)?.k === "enum"

/** R5: a tuple the mapper does not take (`tupleElements`) is related element-wise by
 * kind: required and optional positions against the elements supplied at them, rest
 * and variadic against the remaining ones, each with the checker type of the element where the
 * argument's type names it (a union slot then keeps the constituents it is assignable to). An argument
 * whose elements are unknown relates only to inert element types. */
function tupleRule(walk: Walk, site: Site, param: CheckerType, depth: number): Verdict {
  const slots = certain(() => walk.adapter.tupleElements(param))
  if (slots === undefined) return NOT_APPLICABLE
  const arg = unaliased(site.mapped, decls(walk))
  if (arg.k !== "tuple" && arg.k !== "array") return slots.every((slot) => holdsNoRecord(walk, slot.type)) ? related("R5") : residualOf(walk, param, "tuple type whose argument supplies unknown elements")
  const argParts = tupleParts(walk, site, arg)
  const elementSite = (k: number): Site => (arg.k === "tuple" ? { mapped: arg.elems[k] as TsirType, source: argParts?.[k], origins: elementShown(walk, site, arg.elems[k] as TsirType, k) } : { mapped: arg.elem, source: elementSource(walk, site.source), origins: elementShown(walk, site, arg.elem) })
  const at = (i: number): readonly Site[] => (arg.k === "tuple" ? (i < arg.elems.length ? [elementSite(i)] : []) : [elementSite(0)])
  const from = (i: number): readonly Site[] => (arg.k === "tuple" ? arg.elems.slice(i).map((_, k) => elementSite(i + k)) : [elementSite(0)])
  const verdicts: Settled[] = []
  slots.forEach((slot, i) => {
    switch (slot.kind) {
      case "required":
      case "optional":
        for (const e of at(i)) verdicts.push(relate(walk, e, slot.type, depth + 1))
        break
      case "rest":
        for (const e of from(i)) verdicts.push(relate(walk, e, slot.type, depth + 1))
        break
      case "variadic":
        verdicts.push(relate(walk, { mapped: arg.k === "tuple" ? { k: "tuple", elems: from(i).map((e) => e.mapped), readonly: false } : arg, source: undefined }, slot.type, depth + 1))
        break
    }
  })
  return combine(verdicts, "R5", "[]")
}

/** The checker types of the members of a tuple-valued site: the slots of its checker type
 * when they match the mapped tuple one to one. */
function tupleParts(walk: Walk, site: Site, arg: TsirType): readonly (CheckerType | undefined)[] | undefined {
  if (arg.k !== "tuple") return undefined
  const source = site.source
  const slots = source === undefined ? undefined : certain(() => walk.adapter.tupleElements(source))
  return slots?.length === arg.elems.length ? slots.map((slot) => slot.type) : undefined
}

/** R6: a type with call signatures (`String#replace`'s
 * `(substring: string, ...args: any[]) => string`) is related to a function
 * argument: each parameter the callee passes against the function's own
 * (contravariantly), the function's result against the signature's result. A
 * passed type the mapper does not take (`any`, `unknown`, a value in a container) could be anything:
 * it is related when it is inert or the function's own parameter reaches no declared record
 * at any depth (`reachesRecord`: an array, a Map, a tuple or an option of one counts), and residual otherwise.
 * The last parameter of a function type that carries the rest flag is a rest parameter, which receives every remaining
 * argument, each of the element type: the arguments from it on are related at that element (T-CHK-25). */
function signatureRule(walk: Walk, site: Site, param: CheckerType, depth: number): Verdict {
  const arg = unaliased(site.mapped, decls(walk))
  if (arg.k !== "fn") return NOT_APPLICABLE
  const signatures = certain(() => walk.adapter.callSignatures(param))
  if (signatures.length === 0) return NOT_APPLICABLE
  const own = arg.params
  const last = own.length - 1
  // Only a function type that carries the rest flag (`tsir/0.6`, T-CHK-25) has a rest parameter: its last parameter is the list
  // of every remaining argument; for any other function a last array parameter is an ordinary parameter.
  const rest = last >= 0 && arg.rest === true ? unaliased(own[last] as TsirType, decls(walk)) : undefined
  const resultSource = returnTypeOf(walk, site.source)
  let residual: Settled | undefined
  for (const signature of signatures) {
    // The callee passes up to its own parameter count (a rest parameter counts once: every further argument has its type).
    const passedCount = certain(() => walk.adapter.signatureShape(signature).parameters.length)
    for (let i = 0; i < Math.max(own.length, passedCount); i++) {
      // A REST parameter (`...rest: ReadonlyArray<Len>`, the flag of the function type) receives every remaining argument, each of
      // the ELEMENT type, in place of the list itself; any other parameter receives the argument at its own position.
      const targets: TsirType[] = []
      if (rest?.k === "array" && i >= last) targets.push(rest.elem)
      else if (i < own.length) targets.push(own[i] as TsirType)
      if (targets.length === 0) continue
      const declared = i < passedCount ? certain(() => walk.adapter.parameterType(signature, i)) : undefined
      if (declared === undefined) continue
      // A type parameter of the callee that the call instantiates is passed as what it stands for (`T` of `Array.from`, T-P6-334).
      const substitute = walk.substitution?.get(walk.adapter.typeId(declared))
      const passed = substitute?.k === "instantiation" ? substitute.type : declared
      const supplied = walk.scratch.map(passed, walk.at)
      if (supplied === undefined) {
        // An unmapped value the callee passes could be anything, at any depth below it (`any`, `unknown`, a value in an array,
        // a Map or a tuple): it matters when the function takes a declared record anywhere in that parameter.
        const facts = walk.adapter.typeFacts(passed)
        if (!isInert(walk, passed) || facts.has("any") || facts.has("unknown")) {
          if (targets.some((target) => reachesRecord(target, decls(walk)))) residual ??= residualOf(walk, passed, "callback argument type the mapper refuses")
        }
        continue
      }
      for (const target of targets) {
        const found = nonRecordFlow(supplied, target, decls(walk))
        if (found !== undefined) return { k: "flow", to: target, path: found.path === "" ? `(param ${i + 1})` : `(param ${i + 1}).${found.path}`, kind: found.kind }
      }
    }
    const returned = certain(() => walk.adapter.signatureShape(signature).returnType)
    if (returned === undefined) continue
    const verdict = relate(walk, { mapped: arg.result, source: resultSource, origins: site.origins === undefined ? undefined : resultOrigins(site.origins, arg.result, decls(walk)) }, returned, depth + 1)
    if (verdict.k === "flow") return { ...verdict, path: verdict.path === "" ? "(result)" : `(result).${verdict.path}` }
    if (verdict.k === "residual") residual = heavier(residual, verdict)
  }
  return residual ?? related("R6")
}

/** The return type of the one call signature of `source`, when it has exactly one. */
function returnTypeOf(walk: Walk, source: CheckerType | undefined): CheckerType | undefined {
  const signatures = source === undefined ? [] : certain(() => walk.adapter.callSignatures(source))
  const only = signatures.length === 1 ? signatures[0] : undefined
  return only === undefined ? undefined : certain(() => walk.adapter.signatureShape(only).returnType)
}

/** R7: a type with index signatures (`Object.values<T>`'s `{ [s: string]: T }`) is
 * related by its value type against the argument's property values (a numeric index:
 * the index fields only; an array's or a tuple's elements). A record argument's field is also related against the parameter's
 * property of its name, when it has one (T-FLOW-36, C01.30): `{ readonly a?: Len; readonly [k: string]: unknown }` reads `x.a` as a
 * `Len` whatever its `unknown` index relates. */
function indexRule(walk: Walk, site: Site, param: CheckerType, depth: number): Verdict {
  const infos = certain(() => walk.adapter.indexInfos(param))
  if (infos.length === 0) return NOT_APPLICABLE
  const arg = unaliased(site.mapped, decls(walk))
  const records = arg.k === "array" || arg.k === "tuple" ? [] : recordsOf(arg, decls(walk))
  if (arg.k !== "array" && arg.k !== "tuple" && records.length === 0) return NOT_APPLICABLE
  const elementOfArray = arg.k === "array" ? elementSource(walk, site.source) : undefined
  const argParts = tupleParts(walk, site, arg)
  let residual: Settled | undefined
  const properties = records.length === 0 ? [] : certain(() => walk.adapter.properties(param))
  for (const field of records.flatMap((record) => allFields(record))) {
    const property = properties.find((symbol) => walk.adapter.symbolName(symbol) === field.name)
    if (property === undefined) continue
    const type = certain(() => walk.adapter.typeOfSymbol(property))
    const verdict = type === undefined ? residualOf(walk, param) : relate(walk, { mapped: fieldValueType(field), source: memberSource(walk, site.source, field.name), origins: fieldShown(walk, site, field.name) }, type, depth + 1)
    if (verdict.k === "flow") return below(verdict, field.name)
    if (verdict.k === "residual") residual = heavier(residual, verdict)
  }
  for (const info of infos) {
    const values = indexedValues(site.mapped, walk.types, info.key === "string")
    for (const [k, [label, value]] of values.entries()) {
      const source = arg.k === "array" ? elementOfArray : arg.k === "tuple" ? argParts?.[k] : memberSource(walk, site.source, label)
      const origins = arg.k === "array" ? elementShown(walk, site, value) : arg.k === "tuple" ? elementShown(walk, site, value, k) : fieldShown(walk, site, label)
      const verdict = relate(walk, { mapped: value, source, origins }, info.value, depth + 1)
      if (verdict.k === "flow") return { ...verdict, path: verdict.path === "" ? label : `${label}.${verdict.path}` }
      if (verdict.k === "residual") residual = heavier(residual, verdict)
    }
  }
  return residual ?? related("R7")
}

/** R1 in the declared reading (T-FLOW-29): an object type that mentions a substituted type parameter (`Box<T>`), which the mapper
 * therefore does not read, is related as R1 relates a mapped record: each field of the record argument against the parameter's property
 * of that name. A non-record argument there is a flow when the parameter is a record shape (`recordShape`, T-FLOW-34, C01.28: a
 * spread of `[1, 2]` where `Sized<T>` is declared loses `length`). A constraint the mapper refuses (`{ a: Len | object }`) is related
 * field-wise too (T-P6-406). */
function fieldRule(walk: Walk, site: Site, param: CheckerType, depth: number): Verdict {
  const substituted = mentionsSubstituted(walk, param)
  if (!substituted && !walk.bound) return NOT_APPLICABLE
  const records = recordsOf(unaliased(site.mapped, decls(walk)), decls(walk))
  if (records.length === 0 && !substituted) return NOT_APPLICABLE
  if (records.length === 0) return recordShape(walk, param) ? shapeFlow(walk, site, param) : NOT_APPLICABLE
  const properties = certain(() => walk.adapter.properties(param))
  let residual: Settled | undefined
  for (const field of records.flatMap((record) => allFields(record))) {
    const property = properties.find((symbol) => walk.adapter.symbolName(symbol) === field.name)
    const type = property === undefined ? undefined : certain(() => walk.adapter.typeOfSymbol(property))
    if (type === undefined) continue
    const verdict = relate(walk, { mapped: fieldValueType(field), source: memberSource(walk, site.source, field.name), origins: fieldShown(walk, site, field.name) }, type, depth + 1)
    if (verdict.k === "flow") return below(verdict, field.name)
    if (verdict.k === "residual") residual = heavier(residual, verdict)
  }
  return residual ?? related("R1")
}

/** A declared object type with properties, not a mapped type (whose template the checker does not expand: residual by design): a record
 * shape whatever its type arguments (`Sized<T>`), as the mapper makes a record of `Sized<Len>` or of `{ slice(): number[] }` once its
 * type arguments are bound. (A union or an intersection is taken apart by R2 / R3 before `fieldRule` asks.) */
function recordShape(walk: Walk, param: CheckerType): boolean {
  const facts = walk.adapter.typeFacts(param)
  return facts.has("object") && !facts.has("mapped") && certain(() => walk.adapter.properties(param)).length > 0
}

/** The flow of a non-record argument into a record shape (`fieldRule`): what the argument is at runtime, at the shape the checker names
 * (the mapper has no declaration for it). Records are not flows (a record is related field-wise), and neither is a library value: the
 * shape may be the library type itself (`Effect.Effect<A1, E1, R1>` is an object type with properties), which the relation cannot tell
 * from its declaration, so the instantiated reading decides there as before. (The type mapper never yields an `opaque` value.) */
function shapeFlow(walk: Walk, site: Site, param: CheckerType): Verdict {
  // An option does not reach here: a shape that takes `undefined` is a union, which R2 takes apart first (strict null checks).
  const value = unaliased(site.mapped, decls(walk))
  if (value.k === "lib") return NOT_APPLICABLE
  const probeTable = new Map(decls(walk)).set(PROBE, { k: "record", id: PROBE, name: "NonRecord", fields: [], exact: false })
  const found = nonRecordFlow(site.mapped, { k: "ref", decl: PROBE }, probeTable)
  if (found === undefined) return NOT_APPLICABLE
  // The checker's text of the shape names it (`Sized<T>`), read where a residual reads it (one contained read for both).
  const { typeText } = residualOf(walk, param, "record shape") as Extract<Settled, { readonly k: "residual" }>
  return { k: "flow", to: { k: "ref", decl: typeText as TsirTypeDecl["id"] }, ...found }
}

/** R1's Map comparison in the declared reading (T-FLOW-29): a Map or index-signature parameter type that mentions a substituted type
 * parameter (`ReadonlyMap<string, T>`, `{ readonly [k: string]: T }`), which the mapper therefore does not read, against a Map argument
 * (a `Map`, a `ReadonlyMap` or an index-signature object): the argument's keys against the parameter's key type and its values against
 * the value type, as R1 compares two mapped Maps (at `(key)`, `(value)`). An index signature's keys are strings or numbers (inert). */
function keyedRule(walk: Walk, site: Site, param: CheckerType, depth: number): Verdict {
  if (!mentionsSubstituted(walk, param)) return NOT_APPLICABLE
  const arg = unaliased(site.mapped, decls(walk))
  if (arg.k !== "map") return NOT_APPLICABLE
  const sides = keyedSides(walk, param)
  if (sides === undefined) return NOT_APPLICABLE
  const source = keyedSides(walk, site.source)
  const verdicts: Settled[] = []
  if (sides.key !== undefined) verdicts.push(below(relate(walk, { mapped: arg.key, source: source?.key }, sides.key, depth + 1), "(key)"))
  verdicts.push(below(relate(walk, { mapped: arg.value, source: source?.value }, sides.value, depth + 1), "(value)"))
  const flow = verdicts.find((verdict) => verdict.k === "flow")
  return flow ?? firstResidual(verdicts) ?? related("R1")
}

/** The key and value types of a `Map` / `ReadonlyMap` reference (its type arguments), or the value type of an object type's index
 * signature (the string one first; no key type: an index key is a string or a number). */
function keyedSides(walk: Walk, type: CheckerType | undefined): { readonly key: CheckerType | undefined; readonly value: CheckerType } | undefined {
  if (type === undefined || walk.adapter.typeFacts(type).has("union")) return undefined
  const name = certain(() => walk.adapter.libraryTypeName(type))
  if (name === "Map" || name === "ReadonlyMap") {
    const [key, value] = certain(() => walk.adapter.typeArguments(type)) ?? []
    return key === undefined || value === undefined ? undefined : { key, value }
  }
  const infos = certain(() => walk.adapter.indexInfos(type))
  const info = infos.find((candidate) => candidate.key === "string") ?? infos[0]
  return info === undefined ? undefined : { key: undefined, value: info.value }
}

/** True in the declared reading when `type` mentions a type parameter the substitution replaces. */
function mentionsSubstituted(walk: Walk, type: CheckerType): boolean {
  const substitution = walk.substitution
  return substitution !== undefined && certain(() => walk.adapter.mentionsTypeParameter(type, [...substitution.values()].map((substitute) => substitute.parameter))) !== false
}

/** What a member of a union parameter is assignable from: in the declared reading, a substituted type parameter is what it stands for. */
function standsFor(walk: Walk, part: CheckerType): CheckerType {
  const substitute = walk.substitution?.get(walk.adapter.typeId(part))
  return substitute === undefined || substitute.k === "unanswered" ? part : substitute.type
}

/** R8: a parameter type no declared record is reachable in is related vacuously, so no
 * non-record value can land at one: its facts are all inert (`any`, `unknown`, `never`, the
 * scalars, `undefined`, `null`, `void`, `symbol`), or it is an object type (`String.raw`'s
 * `{ raw: readonly string[] | ArrayLike<string> }`) all of whose members are such. */
function inertRule(walk: Walk, _site: Site, param: CheckerType): Verdict {
  return holdsNoRecord(walk, param) ? related("R8") : NOT_APPLICABLE
}

/** A canonical array index (`"0"`, `"12"`): the keys `ArrayLike`'s and a
 * numeric index signature's values are read from. */
const isIndexKey = (name: string): boolean => /^(0|[1-9][0-9]*)$/.test(name)

/** The elements an argument supplies to an iterable-like or array-like
 * parameter: an array's, a Set's or a tuple's elements, a string's characters
 * (strings), a Map's `[key, value]` entries (arrays), an array-like record's
 * index fields; `"unknown"` when its elements are unknown. */
function suppliedElements(arg: TsirType, types: TypeMapContext): readonly TsirType[] | "unknown" {
  const table = declarations(types)
  const value = unaliased(arg, table)
  switch (value.k) {
    case "array":
    case "set":
      return [value.elem]
    case "tuple":
      return value.elems
    case "str":
      return [{ k: "str" }]
    case "lit":
      return typeof value.value === "string" ? [{ k: "str" }] : "unknown"
    case "map":
      return [{ k: "tuple", elems: [value.key, value.value], readonly: false }]
    case "ref": {
      // A string enum member is a string: its characters are what an iterable-like parameter receives.
      if (table.get(value.decl)?.k === "enum") return [{ k: "str" }]
      const records = recordsOf(value, table)
      return records.length === 0 ? "unknown" : records.flatMap((r) => allFields(r).filter((f) => isIndexKey(f.name)).map(fieldValueType))
    }
    default:
      return "unknown"
  }
}

/** The values an argument holds under an index signature's keys: a record's
 * fields (a numeric index: its index fields only), an array's or a tuple's
 * elements. */
function indexedValues(arg: TsirType, types: TypeMapContext, isString: boolean): readonly (readonly [string, TsirType])[] {
  const table = declarations(types)
  const value = unaliased(arg, table)
  if (value.k === "array") return [["[]", value.elem]]
  if (value.k === "tuple") return value.elems.map((e) => ["[]", e] as const)
  return recordsOf(value, table).flatMap((r) => allFields(r).filter((f) => isString || isIndexKey(f.name)).map((f) => [f.name, fieldValueType(f)] as const))
}

/** The id of the empty record `nonRecordWithin` probes with. */
const PROBE = "t:relation.probe#NonRecord" as TsirTypeDecl["id"]

/** What a value of `type` is at runtime when it is not an object record, at any
 * depth below it: through record fields, a union's variants and options (the kind
 * the exactness analysis names, asked by relating the type to an empty record), or
 * null when everything below is a record (R9a). */
function nonRecordWithin(type: TsirType, table: ReadonlyMap<string, TsirTypeDecl>, probeTable: ReadonlyMap<string, TsirTypeDecl>, seen: Set<string> = new Set()): string | null {
  const value = unaliased(type, table)
  if (value.k === "option") return nonRecordWithin(value.some, table, probeTable, seen)
  if (value.k === "ref") {
    const decl = table.get(value.decl)
    if (decl?.k !== "record" && decl?.k !== "union") return nonRecordFlow(value, { k: "ref", decl: PROBE }, probeTable)?.kind ?? null
    if (seen.has(value.decl)) return null
    seen.add(value.decl)
    const inner = decl.k === "record" ? decl.fields.map(fieldValueType) : decl.variants.map((v): TsirType => ({ k: "ref", decl: v.record }))
    for (const t of inner) {
      const kind = nonRecordWithin(t, table, probeTable, seen)
      if (kind !== null) return kind
    }
    return null
  }
  return nonRecordFlow(value, { k: "ref", decl: PROBE }, probeTable)?.kind ?? null
}

/** True when a mapped value holds no non-record value at any depth (R9a). */
function holdsOnlyRecords(types: TypeMapContext, mapped: TsirType): boolean {
  const table = declarations(types)
  const probeTable = new Map(table).set(PROBE, { k: "record", id: PROBE, name: "NonRecord", fields: [], exact: false })
  return nonRecordWithin(mapped, table, probeTable) === null
}

/** The rule table for a mapped argument, then R9a: a residual is related vacuously when the argument holds no non-record value. */
function relateSite(walk: Walk, site: Site, param: CheckerType, depth: number): Settled {
  const settled = relate(walk, site, param, depth)
  return settled.k === "residual" && holdsOnlyRecords(walk.types, site.mapped) ? related("R9a") : settled
}

/** The residual kind of a parameter type an argument the mapper does not map cannot be related to. */
const UNMAPPED = "type an argument the mapper does not map cannot be related to"

/** Relate an argument the detached mapper does NOT map (T-FLOW-33, C01.27: it used to be skipped unrelated) by its checker type `arg`:
 *  - a type the mapper maps (a member, a key, a value of it) is related as any mapped argument is (`relateSite`: R1 to R9);
 *  - the parameter type itself (outside the declared reading: the instantiated parameter of `Promise.all(xs)` is the argument's own type)
 *    is related (R1): a value lands where its own type is, so no non-record value lands at a record that type does not already hold;
 *  - a union argument (two Maps) by each member: a flow when any has one, else a residual when any has one;
 *  - a union parameter by the members the argument is assignable to (as R2 relates a constituent, `relateToUnion`);
 *  - a Map, or an object whose only member is one index signature (`Readonly<Record<string, X>>`, a mapped type), against a parameter of
 *    the same kind: a Map's keys against the parameter's key type and its values against the value type, as R1 compares two Maps (`(key)`,
 *    `(value)`); an index-signature object's values against EVERY index signature (`(value)`) and every property (at its name) of the
 *    parameter, since they land under any key (`{ readonly a?: Len; readonly [k: string]: unknown }`, review F1); the declared reading
 *    reads a substituted type parameter there as what it stands for (`Readonly<Record<string, T>>`);
 *  - a function value (the generator function of `Effect.gen`) against a parameter type with call signatures (R6): what each signature
 *    passes against the function's own parameters (in the instantiated reading only: the declared reading's type parameters are the
 *    callee's, and what it passes there is the caller's own value), the function's result against each signature's result;
 *  - two references to one generic declaration (`Generator<Y, R, N>`, `Effect<A, E, R>`) type argument by type argument, in BOTH
 *    directions in the instantiated reading (a type argument may be read or written by the callee: read invariantly, whatever its variance);
 *  - a catalogue container (`MapIterator<Len>` into `Iterable<Len>`, `Promise<X>[]` into `ArrayLike<Promise<X>>`) by its element type
 *    against the parameter's element argument (R4, at `[]`);
 *  - a tuple against a tuple parameter of the same slots (the literal `[a, b]` of `Promise.all([a, b])`) slot by slot (R5, at `[]`);
 *  - a parameter type that holds no declared record (R8, outside the declared reading: a substituted type parameter holds one);
 *  - anything else is a residual (R9b): the checker type does not say that no value in it is a non-record, so R9a never relates it. */
function relateUnmapped(walk: Walk, arg: CheckerType, declared: CheckerType, depth: number): Settled {
  return answerOnce(walk, `${readingKey(walk)}:${walk.adapter.typeId(declared)}:${walk.adapter.typeId(arg)}`, declared, depth, () => relateUnmappedPair(walk, arg, declared, depth))
}

function relateUnmappedPair(walk: Walk, arg: CheckerType, declared: CheckerType, depth: number): Settled {
  const param = throughSubstitution(walk.adapter, declared)
  const mapped = walk.scratch.map(arg, walk.at)
  if (mapped !== undefined) return relateSite(walk, { mapped, source: arg }, param, depth)
  const substitute = walk.substitution?.get(walk.adapter.typeId(param))
  if (substitute !== undefined) {
    if (substitute.k === "unanswered") return residualOf(walk, param, UNANSWERED)
    const verdict = relateUnmapped({ ...walk, substitution: undefined, bound: substitute.k === "constraint" }, arg, substitute.type, depth + 1)
    return substitute.k === "constraint" && verdict.k === "flow" ? { ...verdict, through: substitute.name } : verdict
  }
  if (walk.substitution === undefined && walk.adapter.typeId(arg) === walk.adapter.typeId(param)) return related("R1")
  if (walk.adapter.typeFacts(arg).has("union")) return firstOf(certain(() => walk.adapter.unionParts(arg)).map((part) => (isPart(walk, part, arg) ? relateUnmapped(walk, part, param, depth + 1) : residualOf(walk, param))), "R2")
  if (walk.adapter.typeFacts(param).has("union")) {
    const parts = certain(() => walk.adapter.unionParts(param))
    if (!parts.every((part) => isPart(walk, part, param))) return residualOf(walk, param)
    const assignable = parts.filter((part) => certain(() => walk.adapter.isAssignable(arg, standsFor(walk, part))) !== false)
    const verdicts = (assignable.length > 0 ? assignable : parts).map((part) => relateUnmapped(walk, arg, part, depth + 1))
    const says = (part: CheckerType, verdict: Settled | undefined): boolean =>
      verdict?.k === "related" && (!walk.bound || relateUnmapped({ ...walk, bound: false }, arg, part, depth + 1).k === "related")
    return assignable.some((part, i) => says(part, verdicts[i])) ? related("R2") : firstOf(verdicts, "R2", true)
  }
  const given = keyedArgument(walk, arg)
  const taken = given === undefined || given.map !== isMapReference(walk, param) ? undefined : keyedSides(walk, param)
  if (given !== undefined && taken !== undefined) {
    const verdicts: Settled[] = []
    if (given.sides.key !== undefined && taken.key !== undefined) verdicts.push(below(relateUnmapped(walk, given.sides.key, taken.key, depth + 1), "(key)"))
    if (given.map) verdicts.push(below(relateUnmapped(walk, given.sides.value, taken.value, depth + 1), "(value)"))
    else {
      // An index-signature argument's values may land under ANY key of the parameter: at each of its index signatures (string and
      // number) and at each of its properties (`{ readonly a?: Len; readonly [k: string]: unknown }`), not only at its string index.
      for (const info of certain(() => walk.adapter.indexInfos(param))) verdicts.push(below(relateUnmapped(walk, given.sides.value, info.value, depth + 1), "(value)"))
      for (const property of orderedProperties(walk.adapter, param)) {
        const type = certain(() => walk.adapter.typeOfSymbol(property))
        verdicts.push(type === undefined ? residualOf(walk, param, UNMAPPED) : below(relateUnmapped(walk, given.sides.value, type, depth + 1), memberText(walk.adapter, property)))
      }
    }
    return firstOf(verdicts, "R1")
  }
  const slots = certain(() => walk.adapter.tupleElements(arg))
  const paramSlots = slots === undefined ? undefined : certain(() => walk.adapter.tupleElements(param))
  if (slots !== undefined && paramSlots?.length === slots.length && slots.every((slot, i) => slot.kind === paramSlots[i]?.kind)) {
    return firstOf(slots.map((slot, i) => below(relateUnmapped(walk, slot.type, (paramSlots[i] as typeof slot).type, depth + 1), "[]")), "R5")
  }
  const own = certain(() => walk.adapter.callSignatures(arg))
  const signatures: readonly SignatureRef[] = own.length === 1 ? certain(() => walk.adapter.callSignatures(param)) : []
  if (own.length === 1 && signatures.length > 0) return firstOf(signatures.map((signature) => relateSignature(walk, own[0] as SignatureRef, signature, depth)), "R6")
  const pairs = sameReference(walk, arg, param)
  if (pairs !== undefined) {
    const instantiated = walk.substitution === undefined
    return firstOf(pairs.flatMap(([given, declared], i) => [
      below(relateUnmapped(walk, given, declared, depth + 1), `(type argument ${i + 1})`),
      ...(instantiated ? [below(relateUnmapped(walk, declared, given, depth + 1), `(type argument ${i + 1})`)] : []),
    ]), "R1")
  }
  const element = elementArgument(walk, param)
  const supplied = element === NOT_APPLICABLE ? undefined : elementSource(walk, arg)
  if (element !== NOT_APPLICABLE && supplied !== undefined) return below(relateUnmapped(walk, supplied, element, depth + 1), "[]")
  if (!mentionsSubstituted(walk, param) && holdsNoRecord(walk, param)) return related("R8")
  return residualOf(walk, param, UNMAPPED)
}

/** R6 for a function value the mapper does not map: each parameter `taken` passes against the function's own at that position (the
 * instantiated reading only), the function's result against the signature's result. */
function relateSignature(walk: Walk, own: SignatureRef, taken: SignatureRef, depth: number): Settled {
  const verdicts: Settled[] = []
  if (walk.substitution === undefined) {
    const passedCount = certain(() => walk.adapter.signatureShape(taken).parameters.length)
    for (let i = 0; i < passedCount; i++) {
      const passed = certain(() => walk.adapter.parameterType(taken, i))
      const receives = certain(() => walk.adapter.parameterType(own, i))
      if (passed !== undefined && receives !== undefined) verdicts.push(below(relateUnmapped(walk, passed, receives, depth + 1), `(param ${i + 1})`))
    }
  }
  const result = certain(() => walk.adapter.signatureShape(own).returnType)
  const expected = certain(() => walk.adapter.signatureShape(taken).returnType)
  if (result !== undefined && expected !== undefined) verdicts.push(below(relateUnmapped(walk, result, expected, depth + 1), "(result)"))
  return firstOf(verdicts, "R6")
}

/** The type arguments of `arg` and `param`, pair by pair, when both are references to one generic declaration (one symbol). */
function sameReference(walk: Walk, arg: CheckerType, param: CheckerType): readonly (readonly [CheckerType, CheckerType])[] | undefined {
  const given = certain(() => walk.adapter.typeArguments(arg))
  const declared = given === undefined || given.length === 0 ? undefined : certain(() => walk.adapter.typeArguments(param))
  if (given === undefined || declared?.length !== given.length) return undefined
  const target = certain(() => walk.adapter.typeSymbol(arg))
  const other = target === undefined ? undefined : certain(() => walk.adapter.typeSymbol(param))
  if (target === undefined || other === undefined) return undefined
  // A type's own symbol is its declaration's (never an import alias), so the ids compare the declarations.
  return walk.adapter.symbolId(target) === walk.adapter.symbolId(other) ? given.map((type, i) => [type, declared[i] as CheckerType] as const) : undefined
}

/** The first flow of `verdicts`, else the first residual, else related by `rule` (`residualFirst`: the first residual, else the first flow). */
function firstOf(verdicts: readonly Settled[], rule: Rule, residualFirst = false): Settled {
  const flow = verdicts.find((verdict) => verdict.k === "flow")
  const residual = firstResidual(verdicts)
  return (residualFirst ? residual ?? flow : flow ?? residual) ?? related(rule)
}

/** True when `type` is a `Map` or a `ReadonlyMap` reference. */
function isMapReference(walk: Walk, type: CheckerType): boolean {
  const name = certain(() => walk.adapter.libraryTypeName(type))
  return name === "Map" || name === "ReadonlyMap"
}

/** The key and value sides of an argument all of whose values are one of them: a Map, or an object type whose only member is one index
 * signature (a property or a second index signature would hold values the sides do not name). */
function keyedArgument(walk: Walk, arg: CheckerType): { readonly map: boolean; readonly sides: NonNullable<ReturnType<typeof keyedSides>> } | undefined {
  const map = isMapReference(walk, arg)
  const sole = map || (certain(() => walk.adapter.properties(arg)).length === 0 && certain(() => walk.adapter.indexInfos(arg)).length === 1)
  const sides = sole ? keyedSides(walk, arg) : undefined
  return sides === undefined ? undefined : { map, sides }
}

/** Relate an argument of checker type `arg` (mapped: `argMapped`) to the parameter
 * type `param` of a callee the program does not contain: the rule table of spec 007
 * §6 (R1 to R8), then R9 for a parameter type none of them takes apart:
 *  - (a) the argument holds no non-record value at any depth: related vacuously;
 *  - (b) otherwise a `residual`, refused by the caller (TSL-E305).
 * An argument the mapper does not map (`argMapped` undefined) is related by its checker type (`relateUnmapped`, T-FLOW-33).
 * `scratch` is the open detached-mapper session `argMapped` was mapped in. With a `substitution`, `param` is a DECLARED parameter type
 * and each own type parameter it mentions is related as what the substitution says it stands for (T-FLOW-29). The
 * answer is total: a parameter is never silently unrelated. `value` is the lowered argument, where the caller has it.
 * With `bound`, `param` is the constraint of the callee's type parameter (`Walk.bound`). */
export function relateArgument(adapter: CheckerAdapter, types: TypeMapContext, scratch: DetachedMapper, arg: CheckerType, argMapped: TsirType | undefined, param: CheckerType, at: Node, substitution?: Substitution, value?: TsirExpr, bound = false): Relation {
  const walk: Walk = { adapter, types, scratch, at, substitution, bound, pairs: noPairs() }
  return argMapped === undefined ? relateUnmapped(walk, arg, param, 0) : relateSite(walk, { mapped: argMapped, source: arg, origins: value === undefined ? undefined : originsOf(value, declarations(types)) }, param, 0)
}

/** What a callee parameter is related through (T-FLOW-22, C01.16). A parameter whose DECLARED type is a type parameter of the callee's
 * own signature (`<T extends Iterable<Len>>(x: T)`) is instantiated at the argument's own type, so the instantiated parameter type
 * would relate the argument to itself (R1) and say nothing about what the callee can do with it: the callee only knows the value as
 * its constraint, so the argument is related to the base constraint as declared.
 *  - `instantiated`: the checker's instantiated parameter type (every parameter that mentions no constrained type parameter of the
 *    callee's own: an unconstrained one, a class's or an enclosing function's: T-FLOW-11 unchanged);
 *  - `constraint`: the base constraint of the callee's type parameter; a recursive one that mentions an own type parameter
 *    (`T extends Sized<T>`) is related with the substitution `recursionOf` gives, so its record shape is taken apart (T-FLOW-34, C01.28);
 *    The constraint only ADDS flows: unless it finds a flow, the instantiated reading decides (so a constraint the relation cannot take
 *    apart, or one that is looser than an explicit type argument, never lifts a refusal T-FLOW-11 gave);
 *  - `unanswered`: the type parameter declares a constraint the checker cannot answer (a circular `T extends U, U extends T`): the
 *    declared type parameter is related instead, which is a residual (R9b) unless the argument holds no non-record value (R9a),
 *    never the instantiated type;
 *  - `substituted` (T-FLOW-29, C01.23): the declared parameter MENTIONS a constrained (or unanswered) own type parameter below its top
 *    (`ReadonlyArray<T>`, `T | undefined`, `() => T`): it is related as declared, each own type parameter replaced as the substitution
 *    says (a constrained one by its base constraint, an unconstrained one by its instantiation). Like the constraint it only adds flows
 *    (and the residual of an unanswered one); otherwise the instantiated reading decides. */
type Through =
  | { readonly k: "instantiated"; readonly param: CheckerType }
  | { readonly k: "constraint"; readonly param: CheckerType; readonly typeParameter: string }
  | { readonly k: "unanswered"; readonly param: CheckerType }
  | { readonly k: "substituted"; readonly param: CheckerType; readonly substitution: Substitution }

function parameterThrough(adapter: CheckerAdapter, call: Node, signature: SignatureRef, index: number, instantiated: CheckerType): Through {
  const declared = certain(() => adapter.declaredSignature(signature))
  const declaredParam = declared === undefined ? undefined : certain(() => adapter.parameterType(declared, index))
  if (declared === undefined || declaredParam === undefined) return { k: "instantiated", param: instantiated }
  const id = adapter.typeId(declaredParam)
  const own = certain(() => adapter.signatureShape(declared).typeParameters)
  if (!own.some((parameter) => adapter.typeId(parameter) === id)) return substitutedThrough(adapter, call, signature, own, declaredParam, instantiated)
  const constraint = certain(() => adapter.baseConstraint(declaredParam))
  if (constraint !== undefined) return { k: "constraint", param: constraint, typeParameter: certain(() => adapter.typeText(declaredParam)) }
  return certain(() => adapter.declaresConstraint(declaredParam)) === true ? { k: "unanswered", param: declaredParam } : { k: "instantiated", param: instantiated }
}

/** The substitution a base constraint is related with when it mentions a constrained or unanswered own type parameter of the callee
 * (a recursive constraint, `T extends Sized<T>`: T-FLOW-34, C01.28), else undefined (related as declared, T-FLOW-22). */
function recursionOf(adapter: CheckerAdapter, call: Node, signature: SignatureRef, constraint: CheckerType): Substitution | undefined {
  const declared = certain(() => adapter.declaredSignature(signature))
  return declared === undefined ? undefined : substitutionOf(adapter, call, signature, certain(() => adapter.signatureShape(declared).typeParameters), constraint)
}

/** The declared reading of a parameter that is no own type parameter itself (T-FLOW-29): `substituted` when it mentions a constrained or
 * unanswered own type parameter, else `instantiated`. An unconstrained one stands for its instantiation; when the call does not say
 * what that is (`typeArgumentsOf` misses), it is left as it is declared (a type parameter the relation cannot take apart: no flow). */
function substitutedThrough(adapter: CheckerAdapter, call: Node, signature: SignatureRef, own: readonly CheckerType[], declaredParam: CheckerType, instantiated: CheckerType): Through {
  const substitution = substitutionOf(adapter, call, signature, own, declaredParam)
  return substitution === undefined ? { k: "instantiated", param: instantiated } : { k: "substituted", param: declaredParam, substitution }
}

/** What each own type parameter of the callee stands for at a call whose place fixes `placed`, which the checker inferred from a callback. */
function placedSubstitution(adapter: CheckerAdapter, call: Node, signature: SignatureRef, placed: { readonly parameter: CheckerType; readonly type: CheckerType }): Substitution {
  const inferred = certain(() => adapter.typeArgumentsOf(signature, call)).flatMap(({ parameter, argument }) => (argument === undefined ? [] : [{ parameter, type: argument }]))
  return new Map([...inferred, placed].map(({ parameter, type }) => [adapter.typeId(parameter), { k: "instantiation", parameter, type }]))
}

/** What each own type parameter stands for where `declared` mentions a constrained or unanswered one (`Substitution`), else undefined. */
function substitutionOf(adapter: CheckerAdapter, call: Node, signature: SignatureRef, own: readonly CheckerType[], declared: CheckerType): Substitution | undefined {
  if (own.length === 0) return undefined
  const bound = new Map<number, Substitute>()
  for (const parameter of own) {
    const constraint = certain(() => adapter.baseConstraint(parameter))
    if (constraint !== undefined) bound.set(adapter.typeId(parameter), { k: "constraint", parameter, type: constraint, name: certain(() => adapter.typeText(parameter)) })
    else if (certain(() => adapter.declaresConstraint(parameter)) === true) bound.set(adapter.typeId(parameter), { k: "unanswered", parameter })
  }
  const parameters = [...bound.values()].map((substitute) => substitute.parameter)
  if (parameters.length === 0 || certain(() => adapter.mentionsTypeParameter(declared, parameters)) === false) return undefined
  const substitution = new Map(bound)
  for (const { parameter, argument } of certain(() => adapter.typeArgumentsOf(signature, call))) {
    if (argument !== undefined && !substitution.has(adapter.typeId(parameter))) substitution.set(adapter.typeId(parameter), { k: "instantiation", parameter, type: argument })
  }
  return substitution
}

/** True when `node` is an inline generator function expression (`function* () { … }`). */
const isGeneratorFunction = (node: Node): boolean =>
  node.kind === SyntaxKind.FunctionExpression && (node as unknown as { readonly asteriskToken?: unknown }).asteriskToken !== undefined

/** The expression whose lowering is that of `node`: parentheses and `satisfies` are erased (`lowerExpr`), so what they hold has the
 * place of the lowered value. A cast and `!` are expressions of the model. */
const loweredNode = (node: Node): Node =>
  node.kind === SyntaxKind.ParenthesizedExpression || node.kind === SyntaxKind.SatisfiesExpression ? loweredNode((node as unknown as { readonly expression: Node }).expression) : node

/** A located `TSL-E305`, or `TSL-E100` for a callback that gives an `any` back, when a library, external or adapter call (or a `new`
 * on a library constructor) hands a non-record value to a parameter whose
 * resolved type is a declared record (at any depth), or undefined. `lowered` are the operands of the call as it is lowered: the one
 * at the place of a source argument is its value, which shows more than its type (T-P6-297). */
function libraryCallFlowRefusal(ctx: LowerContext, node: Node, callee: string, lowered: readonly TsirExpr[] = []): Diagnostic | undefined {
  const args = (node as unknown as { readonly arguments?: readonly Node[] }).arguments ?? []
  if (args.length === 0) return undefined
  const signature = certain(() => ctx.adapter.resolvedSignature(node))
  const finding = withDetachedMapper(ctx.types, (scratch) => {
    for (let i = 0; i < args.length; i++) {
      const at = args[i] as Node
      const argType = certain(() => ctx.adapter.typeAt(at))
      const paramType = certain(() => (signature === undefined ? ctx.adapter.contextualType(at) : ctx.adapter.parameterType(signature, i)))
      if (argType === undefined || paramType === undefined) continue
      // An inline `function*` lowers only as the body of a registered block owner (`Effect.gen`, `lowerGeneratorFunction`; E251 refuses it
      // anywhere else): its returns are the flow sites of the block at the owner's success channel (T-FLOW-18) and its yields are checked
      // against the requirement channel (E405), so the program relates them there, each at its own position, not here at the call.
      if (isGeneratorFunction(at)) continue
      // An argument the mapper does not map is related by its checker type, never skipped (T-FLOW-33, C01.27).
      // One that is lowered at the type its place demands (`{ n, kids: [] }` at a record) is of that type (T-P6-386).
      const place = spanOf(loweredNode(at), ctx.sf, ctx.repoRoot)
      const value = lowered.find((operand) => operand.span.start === place.start && operand.span.end === place.end)
      const argMapped = value !== undefined && LANDED.has(value) ? value.type : scratch.map(argType, at)
      let through: Through = signature === undefined ? { k: "instantiated", param: paramType } : parameterThrough(ctx.adapter, node, signature, i, paramType)
      // `qs.map((q) => ({ ...q, kids: [] }))` at an `F[]`: the type parameter stands for `F`, not for what the checker inferred (T-P6-334).
      const placed = value !== undefined && LANDED.has(value) ? typeArgumentAtItsPlace(ctx, node, i) : undefined
      const declaredParam = placed === undefined ? undefined : certain(() => ctx.adapter.parameterType(ctx.adapter.declaredSignature(signature!)!, i))
      if (placed !== undefined && declaredParam !== undefined) through = { k: "substituted", param: declaredParam, substitution: placedSubstitution(ctx.adapter, node, signature!, placed) }
      let relation = relateArgument(ctx.adapter, ctx.types, scratch, argType, argMapped, through.param, at, through.k === "substituted" ? through.substitution : through.k === "constraint" && signature !== undefined ? recursionOf(ctx.adapter, node, signature, through.param) : undefined, value, through.k === "constraint")
      const named = through.k === "constraint" ? through.typeParameter : relation.k === "flow" ? relation.through : undefined
      let via = named === undefined ? "" : ` (the constraint of its type parameter \`${named}\`)`
      // An unanswered constraint is related by the type parameter itself: its residual decides (at the top, or where the declared type mentions it).
      // So does the residual of a declared type that was not read to its end: a flow could lie below (T-P6-663).
      const unanswered = relation.k === "residual" && (through.k === "unanswered" || (through.k === "substituted" && relation.kind === UNANSWERED) || relation.unread === true)
      if (through.k !== "instantiated" && placed === undefined && relation.k !== "flow" && !unanswered) {
        // The constraint finds nothing (it relates the argument, or it is a residual the relation cannot take apart: `Effect<any, any, any>`,
        // `object`, a second type parameter of the callee as in `Object.freeze`'s `{ [idx: string]: U | null | undefined | object }`), so the
        // reading T-FLOW-11 gave decides: the constraint adds FLOWS and never lifts a refusal. It is not the argument's own type when the
        // call instantiates the type parameter explicitly (`idE<Len>(xs)` with `T extends {}`: the value is typed `Len` by the caller).
        relation = relateArgument(ctx.adapter, ctx.types, scratch, argType, argMapped, paramType, at, undefined, value)
        via = ""
      }
      if (relation.k === "flow") {
        const where = relation.path === "" ? "" : ` at \`${relation.path}\``
        const given = argMapped === undefined ? certain(() => ctx.adapter.typeText(argType, at)) : describeType(argMapped, declarations(ctx.types))
        return { at, index: i, message: `structural flow of argument ${i + 1} of ${callee} (${given}) into its parameter type ${describeType(relation.to, declarations(ctx.types))}${via}${where}: ${flowReason(relation.kind)} (spec 007 R-Exact)` }
      }
      if (relation.k === "residual") {
        const kind = through.k === "unanswered" ? UNANSWERED : relation.kind
        return { at, index: i, message: `the parameter type \`${relation.typeText}\` of ${callee} (a ${kind}) cannot be related to argument ${i + 1}: a non-record value could land at a declared record there (spec 007 §6)` }
      }
    }
    return undefined
  })
  if (finding === undefined) return undefined
  // No type of the program relates to an `any`, so the relation says nothing of a callback that gives one back (T-P6-487).
  const given = anyOfCallback(ctx, node, finding.index)
  if (given !== undefined) return refuseType(ctx, { refusal: typeDiagnostic(ctx.types, "TSL-E100", finding.at, `the callback gives back \`${certain(() => ctx.adapter.typeText(given, finding.at))}\`, which has an \`any\` in it`) })
  return refuseExpr(ctx, "TSL-E305", finding.at, finding.message)
}

/** Where an opaque call comes from: a source call (or `new`, or adapter call)
 * node whose arguments are related to the resolved signature, or a node the
 * lowering synthesizes with no source arguments (`yield* Tag`), whose relation
 * is vacuous and whose reason is recorded here. */
export type OpaqueCallSite =
  | { readonly call: Node }
  | { readonly synthesized: string }

/** The fields of a `libCall` or an `extCall`, without its tag and span (the
 * constructor adds both: no other file writes the node literal). */
export type OpaqueCallNode =
  | { readonly libCall: Omit<Extract<TsirExpr, { k: "libCall" }>, "k" | "span"> }
  | { readonly extCall: Omit<Extract<TsirExpr, { k: "extCall" }>, "k" | "span"> }

/** The only constructor of `libCall` / `extCall` nodes (T-FLOW-08, D-02
 * Decision 7). It always runs the non-record relation between every source
 * argument and the checker-resolved parameter type before it returns the node,
 * so a new lowering path cannot skip it. A located `TSL-E305` or `TSL-E100` is returned (never
 * thrown) when the relation finds a flow; the node otherwise, with the span of
 * `at`. `describe` names the callee in the refusal message. */
export function lowerOpaqueCall(ctx: LowerContext, site: OpaqueCallSite, node: OpaqueCallNode, at: Node, describe: string): Lowered {
  if ("call" in site) {
    const refused = libraryCallFlowRefusal(ctx, site.call, describe, "libCall" in node ? node.libCall.args : node.extCall.args)
    if (refused !== undefined) return refused
  }
  const span = spanOf(at, ctx.sf, ctx.repoRoot)
  return "libCall" in node ? { k: "libCall", ...node.libCall, span } : { k: "extCall", ...node.extCall, span }
}
