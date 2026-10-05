import { fieldValueType, recordsOf, unaliased, type Diagnostic, type TsirExpr, type TsirType, type TsirTypeDecl } from "@ts-lean/tsir"
import { libTypeFacts } from "@ts-lean/tsir/builtins"
import { certain, type CheckerAdapter, type Node, type TypeFact } from "../tsapi.ts"
import { declarations, withDetachedMapper, type CheckerType, type DetachedMapper, type TypeMapContext } from "../types.ts"
import { describeType, nonRecordFlow } from "../ownership/exact.ts"
import { spanOf } from "../span.ts"
import { refuseExpr, type LowerContext } from "./context.ts"
import type { Lowered } from "./expr.ts"

/** Non-record values passed to a library or external call (T-P3-15, spec 007
 * §6 *Non-record values*).
 *
 * A library or external callee is not in the program, so R-Exact's structural
 * flows (`exact.ts#structuralFlows`) cannot see what its parameters are: TSIR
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
  | { readonly k: "flow"; readonly to: TsirType; readonly path: string; readonly kind: string }
  | { readonly k: "residual"; readonly kind: string; readonly typeText: string }

/** What a rule answers: its verdict, or `NOT_APPLICABLE` when the parameter type
 * is not of its shape (the next rule is asked). R9 ends every walk. */
type Settled = Relation
const NOT_APPLICABLE = Symbol("not applicable")
type Verdict = Settled | typeof NOT_APPLICABLE

/** What the supplied side of a relation is: its TSIR type, and when it is a
 * source argument its checker type too (a union parameter keeps the
 * constituents that checker type is assignable to; an element supplied by an
 * array has none). */
interface Site {
  readonly mapped: TsirType
  readonly source: CheckerType | undefined
}

interface Walk {
  readonly adapter: CheckerAdapter
  readonly types: TypeMapContext
  readonly scratch: DetachedMapper
  readonly at: Node
}

const MAX_DEPTH = 8
const related = (rule: Rule): Settled => ({ k: "related", rule })
const decls = (walk: Walk): ReadonlyMap<string, TsirTypeDecl> => declarations(walk.types)

/** The type facts of a parameter type no declared record is reachable in
 * (R8): the scalar kinds, their literal and enum forms, and the three top and
 * bottom types. */
const INERT_FACTS: ReadonlySet<TypeFact> = new Set<TypeFact>([
  "any", "unknown", "never", "number", "string", "boolean", "bigint", "literal", "undefined", "null", "void", "esSymbol",
  "numberLike", "stringLike", "bigintLike", "booleanLike", "esSymbolLike", "enumLike", "enum",
])

/** True when a value of `type` can reach no declared record: every fact it has is inert. */
function isInert(walk: Walk, type: CheckerType): boolean {
  const facts = [...certain(() => walk.adapter.typeFacts(type))]
  return facts.length > 0 && facts.every((fact) => INERT_FACTS.has(fact))
}

/** True when a TSIR type can hold a declared record at some depth: a record or union declaration, an
 * element, field, entry, parameter or result of one, an opaque value or a library value (unknown). */
function reachesRecord(type: TsirType, table: ReadonlyMap<string, TsirTypeDecl>): boolean {
  const value = unaliased(type, table)
  switch (value.k) {
    case "ref": {
      const decl = table.get(value.decl)
      return decl?.k === "record" || decl?.k === "union"
    }
    case "array":
    case "set":
      return reachesRecord(value.elem, table)
    case "tuple":
      return value.elems.some((e) => reachesRecord(e, table))
    case "option":
      return reachesRecord(value.some, table)
    case "map":
      return reachesRecord(value.key, table) || reachesRecord(value.value, table)
    case "fn":
      return value.params.some((p) => reachesRecord(p, table)) || reachesRecord(value.result, table)
    case "lib":
    case "opaque":
      return true
    default:
      return false
  }
}

/** True when no declared record is reachable in a value of the checker type `type`: inert facts; a type the
 * mapper takes that reaches no record; a union or an intersection of such; an object type (not a mapped one,
 * whose template the checker does not expand) whose properties, index signatures and call signatures are all such.
 * Bounded: a type nested deeper than `MAX_DEPTH` is not shown to hold none. */
function holdsNoRecord(walk: Walk, type: CheckerType, depth = 0): boolean {
  if (depth > MAX_DEPTH) return false
  if (isInert(walk, type)) return true
  const mapped = walk.scratch.map(type, walk.at)
  if (mapped !== undefined) return !reachesRecord(mapped, decls(walk))
  const facts = walk.adapter.typeFacts(type)
  if (facts.has("union")) return certain(() => walk.adapter.unionParts(type)).every((part) => holdsNoRecord(walk, part, depth + 1))
  if (facts.has("intersection")) return certain(() => walk.adapter.intersectionParts(type)).every((part) => holdsNoRecord(walk, part, depth + 1))
  if (!facts.has("object") || facts.has("mapped")) return false
  const properties = certain(() => walk.adapter.properties(type)).map((symbol) => certain(() => walk.adapter.typeOfSymbol(symbol)))
  const indexed = certain(() => walk.adapter.indexInfos(type)).map((info) => info.value)
  const signatures = certain(() => walk.adapter.callSignatures(type)).flatMap((signature) => [certain(() => walk.adapter.signatureShape(signature).returnType)])
  return [...properties, ...indexed, ...signatures].every((member) => member !== undefined && holdsNoRecord(walk, member, depth + 1))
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

/** Relate `site` to the parameter type `param`: the rules in order; the first that applies decides. */
function relate(walk: Walk, site: Site, param: CheckerType, depth: number): Settled {
  if (depth > MAX_DEPTH) return residualOf(walk, param, `type nested deeper than ${MAX_DEPTH} levels`)
  for (const rule of [mappedRule, unionRule, intersectionRule, libContainerRule, tupleRule, signatureRule, indexRule, inertRule]) {
    const verdict = rule(walk, site, param, depth)
    if (verdict !== NOT_APPLICABLE) return verdict
  }
  return residualOf(walk, param)
}

/** R1: a parameter type the mapper takes is related by the non-record flow of the
 * mapped types; an index-signature Map mapping also receives a record argument's fields. */
function mappedRule(walk: Walk, site: Site, param: CheckerType, depth: number): Verdict {
  const mapped = walk.scratch.map(param, walk.at)
  if (mapped === undefined) return NOT_APPLICABLE
  const found = nonRecordFlow(site.mapped, mapped, decls(walk))
  if (found !== undefined) return { k: "flow", to: mapped, ...found }
  const viaIndex = indexRule(walk, site, param, depth)
  return viaIndex !== NOT_APPLICABLE && viaIndex.k === "flow" ? viaIndex : related("R1")
}

/** R2: a union is related by the constituents the argument is assignable to (every
 * one when the argument has no checker type, or none is assignable): related when
 * one is, a flow only when EVERY candidate has one, else the residual of one that
 * could not be related. A checker panic is loud (`certain`): a candidate wrongly kept
 * would lose the refusal. */
function unionRule(walk: Walk, site: Site, param: CheckerType, depth: number): Verdict {
  if (!walk.adapter.typeFacts(param).has("union")) return NOT_APPLICABLE
  const parts = certain(() => walk.adapter.unionParts(param))
  const checker = site.source
  const assignable = checker === undefined ? parts : parts.filter((part) => certain(() => walk.adapter.isAssignable(checker, part)) !== false)
  let flow: Settled | undefined
  let residual: Settled | undefined
  for (const part of assignable.length > 0 ? assignable : parts) {
    const verdict = relate(walk, site, part, depth + 1)
    if (verdict.k === "related") return related("R2")
    if (verdict.k === "flow") flow ??= verdict
    else residual ??= verdict
  }
  return residual ?? flow ?? related("R2")
}

/** R3: an intersection is related by its constituents: a flow when ANY has one. */
function intersectionRule(walk: Walk, site: Site, param: CheckerType, depth: number): Verdict {
  if (!walk.adapter.typeFacts(param).has("intersection")) return NOT_APPLICABLE
  let residual: Settled | undefined
  for (const part of certain(() => walk.adapter.intersectionParts(param))) {
    const verdict = relate(walk, site, part, depth + 1)
    if (verdict.k === "flow") return verdict
    if (verdict.k === "residual") residual ??= verdict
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
    if (verdict.k === "residual") residual ??= verdict
  }
  return residual ?? related(rule)
}

/** R4: a reference whose target the catalogue gives an element argument
 * (`libTypeFacts`: `ArrayLike<T>`, `Iterable<T>`, …) is related by that type
 * argument against EVERY element the argument supplies. */
function libContainerRule(walk: Walk, site: Site, param: CheckerType, depth: number): Verdict {
  const element = elementArgument(walk, param)
  if (element === NOT_APPLICABLE) return NOT_APPLICABLE
  const supplied = suppliedElements(site.mapped, decls(walk))
  const elements = supplied !== "unknown" ? supplied : elementsOfChecker(walk, site)
  if (elements === "unknown") return holdsNoRecord(walk, element) ? related("R4") : residualOf(walk, param, "iterable-like type whose argument supplies unknown elements")
  return combine(elements.map((e) => relate(walk, { mapped: e, source: undefined }, element, depth + 1)), "R4", "[]")
}

/** The element type argument of a catalogue container reference. */
function elementArgument(walk: Walk, param: CheckerType): CheckerType | typeof NOT_APPLICABLE {
  const name = certain(() => walk.adapter.referenceName(param))
  const facts = name === undefined ? undefined : libTypeFacts(name)
  const element = facts === undefined ? undefined : certain(() => walk.adapter.typeArguments(param))?.[facts.elementArg]
  return element === undefined ? NOT_APPLICABLE : element
}

/** The elements a source argument of a catalogue container type supplies, from its
 * own element argument (`Generator<T, …>`, `IterableIterator<T>`): mapped, or unknown. */
function elementsOfChecker(walk: Walk, site: Site): readonly TsirType[] | "unknown" {
  if (site.source === undefined) return "unknown"
  const element = elementArgument(walk, site.source)
  const mapped = element === NOT_APPLICABLE ? undefined : walk.scratch.map(element, walk.at)
  return mapped === undefined ? "unknown" : [mapped]
}

/** R5: a tuple the mapper does not take (`tupleElements`) is related element-wise by
 * kind: required and optional positions against the elements supplied at them, rest
 * and variadic against the remaining ones. An argument whose elements are unknown
 * relates only to inert element types. */
function tupleRule(walk: Walk, site: Site, param: CheckerType, depth: number): Verdict {
  const slots = certain(() => walk.adapter.tupleElements(param))
  if (slots === undefined) return NOT_APPLICABLE
  const arg = unaliased(site.mapped, decls(walk))
  if (arg.k !== "tuple" && arg.k !== "array") return slots.every((slot) => holdsNoRecord(walk, slot.type)) ? related("R5") : residualOf(walk, param, "tuple type whose argument supplies unknown elements")
  const at = (i: number): readonly TsirType[] => (arg.k === "tuple" ? arg.elems.slice(i, i + 1) : [arg.elem])
  const from = (i: number): readonly TsirType[] => (arg.k === "tuple" ? arg.elems.slice(i) : [arg.elem])
  const verdicts: Settled[] = []
  slots.forEach((slot, i) => {
    switch (slot.kind) {
      case "required":
      case "optional":
        for (const e of at(i)) verdicts.push(relate(walk, { mapped: e, source: undefined }, slot.type, depth + 1))
        break
      case "rest":
        for (const e of from(i)) verdicts.push(relate(walk, { mapped: e, source: undefined }, slot.type, depth + 1))
        break
      case "variadic":
        verdicts.push(relate(walk, { mapped: arg.k === "tuple" ? { k: "tuple", elems: from(i), readonly: false } : arg, source: undefined }, slot.type, depth + 1))
        break
    }
  })
  return combine(verdicts, "R5", "[]")
}

/** R6: a type with call signatures (`String#replace`'s
 * `(substring: string, ...args: any[]) => string`) is related to a function
 * argument: each parameter the callee passes against the function's own
 * (contravariantly), the function's result against the signature's result. A
 * passed or returned type the mapper does not take is related when it is inert
 * (or, passed, when the function's own parameter reaches no declared record) and
 * residual otherwise. */
function signatureRule(walk: Walk, site: Site, param: CheckerType, depth: number): Verdict {
  const arg = unaliased(site.mapped, decls(walk))
  if (arg.k !== "fn") return NOT_APPLICABLE
  const signatures = certain(() => walk.adapter.callSignatures(param))
  if (signatures.length === 0) return NOT_APPLICABLE
  let residual: Settled | undefined
  for (const signature of signatures) {
    for (let i = 0; i < arg.params.length; i++) {
      const passed = certain(() => walk.adapter.parameterType(signature, i))
      if (passed === undefined) continue
      const own = arg.params[i] as TsirType
      const supplied = walk.scratch.map(passed, walk.at)
      if (supplied === undefined) {
        // An unmapped value the callee passes could be anything: it only matters when the function takes a declared record there.
        const facts = walk.adapter.typeFacts(passed)
        if (!isInert(walk, passed) || facts.has("any") || facts.has("unknown")) {
          if (nonRecordFlow({ k: "num" }, own, decls(walk)) !== undefined) residual ??= residualOf(walk, passed, "callback argument type the mapper refuses")
        }
        continue
      }
      const found = nonRecordFlow(supplied, own, decls(walk))
      if (found !== undefined) return { k: "flow", to: own, path: found.path === "" ? `(param ${i + 1})` : `(param ${i + 1}).${found.path}`, kind: found.kind }
    }
    const returned = certain(() => walk.adapter.signatureShape(signature).returnType)
    if (returned === undefined) continue
    const verdict = relate(walk, { mapped: arg.result, source: undefined }, returned, depth + 1)
    if (verdict.k === "flow") return { ...verdict, path: verdict.path === "" ? "(result)" : `(result).${verdict.path}` }
    if (verdict.k === "residual") residual ??= verdict
  }
  return residual ?? related("R6")
}

/** R7: a type with index signatures (`Object.values<T>`'s `{ [s: string]: T }`) is
 * related by its value type against the argument's property values (a numeric index:
 * the index fields only; an array's or a tuple's elements). */
function indexRule(walk: Walk, site: Site, param: CheckerType, depth: number): Verdict {
  const infos = certain(() => walk.adapter.indexInfos(param))
  if (infos.length === 0) return NOT_APPLICABLE
  const arg = unaliased(site.mapped, decls(walk))
  if (arg.k !== "array" && arg.k !== "tuple" && recordsOf(arg, decls(walk)).length === 0) return NOT_APPLICABLE
  let residual: Settled | undefined
  for (const info of infos) {
    for (const [label, value] of indexedValues(site.mapped, decls(walk), info.key === "string")) {
      const verdict = relate(walk, { mapped: value, source: undefined }, info.value, depth + 1)
      if (verdict.k === "flow") return { ...verdict, path: verdict.path === "" ? label : `${label}.${verdict.path}` }
      if (verdict.k === "residual") residual ??= verdict
    }
  }
  return residual ?? related("R7")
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
function suppliedElements(arg: TsirType, table: ReadonlyMap<string, TsirTypeDecl>): readonly TsirType[] | "unknown" {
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
      return records.length === 0 ? "unknown" : records.flatMap((r) => r.fields.filter((f) => isIndexKey(f.name)).map(fieldValueType))
    }
    default:
      return "unknown"
  }
}

/** The values an argument holds under an index signature's keys: a record's
 * fields (a numeric index: its index fields only), an array's or a tuple's
 * elements. */
function indexedValues(arg: TsirType, table: ReadonlyMap<string, TsirTypeDecl>, isString: boolean): readonly (readonly [string, TsirType])[] {
  const value = unaliased(arg, table)
  if (value.k === "array") return [["[]", value.elem]]
  if (value.k === "tuple") return value.elems.map((e) => ["[]", e] as const)
  return recordsOf(value, table).flatMap((r) => r.fields.filter((f) => isString || isIndexKey(f.name)).map((f) => [f.name, fieldValueType(f)] as const))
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

/** Relate an argument of checker type `arg` (mapped: `argMapped`) to the parameter
 * type `param` of a callee the program does not contain: the rule table of spec 007
 * §6 (R1 to R8), then R9 for a parameter type none of them takes apart:
 *  - (a) the argument holds no non-record value at any depth: related vacuously;
 *  - (b) otherwise a `residual`, refused by the caller (TSL-E305).
 * `scratch` is the open detached-mapper session `argMapped` was mapped in. The
 * answer is total: a parameter is never silently unrelated. */
export function relateArgument(adapter: CheckerAdapter, types: TypeMapContext, scratch: DetachedMapper, arg: CheckerType, argMapped: TsirType, param: CheckerType, at: Node): Relation {
  const walk: Walk = { adapter, types, scratch, at }
  const settled = relate(walk, { mapped: argMapped, source: arg }, param, 0)
  if (settled.k !== "residual") return settled
  const table = declarations(types)
  const probeTable = new Map(table).set(PROBE, { k: "record", id: PROBE, name: "NonRecord", fields: [], exact: false })
  return nonRecordWithin(argMapped, table, probeTable) === null ? related("R9a") : settled
}

/** A located `TSL-E305` when a library, external or adapter call (or a `new`
 * on a library constructor) hands a non-record value to a parameter whose
 * resolved type is a declared record (at any depth), or undefined. */
function libraryCallFlowRefusal(ctx: LowerContext, node: Node, callee: string): Diagnostic | undefined {
  const args = (node as unknown as { readonly arguments?: readonly Node[] }).arguments ?? []
  if (args.length === 0) return undefined
  const signature = certain(() => ctx.adapter.resolvedSignature(node))
  const finding = withDetachedMapper(ctx.types, (scratch) => {
    for (let i = 0; i < args.length; i++) {
      const at = args[i] as Node
      const argType = certain(() => ctx.adapter.typeAt(at))
      const paramType = certain(() => (signature === undefined ? ctx.adapter.contextualType(at) : ctx.adapter.parameterType(signature, i)))
      if (argType === undefined || paramType === undefined) continue
      const argMapped = scratch.map(argType, at)
      if (argMapped === undefined) continue
      const relation = relateArgument(ctx.adapter, ctx.types, scratch, argType, argMapped, paramType, at)
      if (relation.k === "flow") {
        const where = relation.path === "" ? "" : ` at \`${relation.path}\``
        return { at, message: `structural flow of argument ${i + 1} of ${callee} (${describeType(argMapped, declarations(ctx.types))}) into its parameter type ${describeType(relation.to, declarations(ctx.types))}${where}: the value there is ${relation.kind}, not an object record, so the record's declared fields are not its own enumerable data properties (a spread copies none of them) (spec 007 R-Exact, T-P3-15)` }
      }
      if (relation.k === "residual") {
        return { at, message: `the parameter type \`${relation.typeText}\` of ${callee} (a ${relation.kind}) cannot be related to argument ${i + 1}: a non-record value could land at a declared record there (spec 007 §6)` }
      }
    }
    return undefined
  })
  return finding === undefined ? undefined : refuseExpr(ctx, "TSL-E305", finding.at, finding.message)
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
 * so a new lowering path cannot skip it. A located `TSL-E305` is returned (never
 * thrown) when the relation finds a flow; the node otherwise, with the span of
 * `at`. `describe` names the callee in the refusal message. */
export function lowerOpaqueCall(ctx: LowerContext, site: OpaqueCallSite, node: OpaqueCallNode, at: Node, describe: string): Lowered {
  if ("call" in site) {
    const refused = libraryCallFlowRefusal(ctx, site.call, describe)
    if (refused !== undefined) return refused
  }
  const span = spanOf(at, ctx.sf, ctx.repoRoot)
  return "libCall" in node ? { k: "libCall", ...node.libCall, span } : { k: "extCall", ...node.extCall, span }
}
