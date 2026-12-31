import { FUNCTION_INPUT_CLAUSES, alignFunctionParams, allFields, deeper, givenArguments, idName, logicLeftFlows, programFlows, programTypeTable, unaliased, walked, walkExpr, walkStmts, type SourceSpan, type TsirConst, type TsirExpr, type TsirFunction, type TsirProgram, type TsirType, type TsirTypeDecl, type TsirVisitor, type Walk } from "@ts-lean/tsir"
import { BUILTIN_FLOW_FACTS, builtinCallOf } from "@ts-lean/tsir/builtins"
import { calledOperands, taken, type FunctionSources } from "./function-sources.ts"
import type { LateRefusal } from "./diagnostics.ts"
import { writtenType } from "./lower/receiver-mutation.ts"
import { localTypes, RelatedPairs, typeKey } from "./ownership/exact.ts"

/** A function that is given more arguments than its type shows (T-P6-303; EL-COMP-013 §3).
 *
 * TypeScript lets a function stand where a type with more parameters is asked for, since JavaScript drops the arguments a function
 * does not take. A type with fewer parameters than the function reads hides that it reads them: `g: (a: number) => number` may be
 * `(a, i = 0) => a + i`, and `xs.map(g)` gives it the index. The model applies `g` to what its type shows, so Lean proved that
 * `[5, 5].map(g)` has two equal elements.
 *
 * - A name that is bound once to such a function of the program keeps what the function takes (`lower/expr/own-parameters.ts`), so a library
 *   function that it is handed to gives it what JavaScript does.
 * - Elsewhere a type may hide a rest list, which changes nothing while each call gives the function what its type shows. It is refused
 *   where the program has a place that gives such a function more ({@link callbackArguments}). An optional parameter is
 *   hidden nowhere: the translator converts no function that has one into a type without it (`TSL-E512`).
 * - A call in the program gives a function more only in the instance of a generic body: `f(1, 2)` with `F extends (a: number, b: number) =>
 *   number` at `F = (a: number) => number`. It is such a place too.
 *   The constraint may be one with a rest list, whose calls hold their arguments in one list: `givenArguments` counts them.
 * - The program does not show the body: the place is stated ({@link furtherByLibrary}, {@link callbackArguments}). The function is assumed
 *   to read none of the arguments past those its type shows.
 * - The body is in the program and takes what its type shows: nothing to say. */

type Decls = { readonly resolve: (id: string) => TsirTypeDecl | undefined }
type Decl = TsirFunction | TsirConst

export const declsOf = (program: TsirProgram): Decls => {
  const types = programTypeTable(program.modules)
  return { resolve: (id) => types.decl(id) }
}
type FunctionType = Extract<TsirType, { readonly k: "fn" }>

/** A function in a value that lands at another type: what its own type shows (`shown`) and what the other one lets a caller give (`given`).
 * `inside`: it is a part of the value, an argument it takes or a result it gives, and not the value itself. */
interface Landing {
  readonly shown: number
  readonly given: number
  readonly from: FunctionType
  readonly to: FunctionType
  readonly inside: boolean
}

/** The functions of a value of type `from` that lands at `to`, where the two types differ in the arguments. Of an argument that the value
 * takes, the place gives it and the value calls it, so the two types change places. */
export function landings(from: TsirType, to: TsirType, decls: Decls): readonly Landing[] {
  const found: Landing[] = []
  walked(noteLandings(from, to, decls, false, new RelatedPairs(), found))
  return found
}

function* noteLandings(from: TsirType, to: TsirType, decls: Decls, inside: boolean, pairs: RelatedPairs, found: Landing[]): Walk<void> {
  const [src, dst] = [unaliased(from, decls), unaliased(to, decls)]
  if (typeKey(src) === typeKey(dst) || !pairs.firstVisit(src, dst)) return
  const at = function* (a: TsirType | undefined, b: TsirType | undefined, within = true): Walk<void> {
    if (a !== undefined && b !== undefined) yield* deeper(noteLandings(a, b, decls, within, pairs, found))
  }
  if (src.k === "option" || dst.k === "option") yield* at(src.k === "option" ? src.some : src, dst.k === "option" ? dst.some : dst, inside)
  else if (src.k === "fn" && dst.k === "fn") {
    const [shown, given] = [taken(src), taken(dst)]
    if (shown !== given) found.push({ shown, given, from: src, to: dst, inside })
    for (const param of alignFunctionParams(src, dst)) yield* at(param.dst, param.src)
    yield* at(src.result, dst.result)
  } else if (src.k === "array" && dst.k === "array") yield* at(src.elem, dst.elem)
  else if (src.k === "tuple") for (const [i, elem] of src.elems.entries()) yield* at(elem, dst.k === "tuple" ? dst.elems[i] : dst.k === "array" ? dst.elem : undefined)
  else if (src.k === "map" && dst.k === "map") yield* at(src.value, dst.value)
  else if (src.k === "lib" && dst.k === "lib") for (const [i, arg] of src.args.entries()) yield* at(arg, dst.args[i])
  else {
    const slots = slotsByName(dst, decls)
    for (const field of fieldsOf(src, decls)) for (const slot of slots.get(field.name) ?? []) yield* at(field.type, slot.type)
  }
}

/** The fields of the records that a value of this type may be. */
function fieldsOf(type: TsirType, decls: Decls): readonly { readonly name: string; readonly type: TsirType }[] {
  const decl = type.k === "ref" ? decls.resolve(type.decl) : undefined
  if (decl?.k === "record") return allFields(decl)
  if (decl?.k === "union") return decl.variants.flatMap((variant) => fieldsOf({ k: "ref", decl: variant.record }, decls))
  if (decl?.k === "typeofUnion") return decl.members.flatMap((member) => fieldsOf(unaliased(member, decls), decls))
  return []
}

/** {@link fieldsOf} by name, each name with all its fields in their order: the records of a union may hold it at different types. A search through the list
 * for each field of a value would cost the square of its fields (T-P6-535). */
function slotsByName(type: TsirType, decls: Decls): ReadonlyMap<string, readonly { readonly type: TsirType }[]> {
  const slots = new Map<string, { readonly type: TsirType }[]>()
  for (const { name, type: held } of fieldsOf(type, decls)) {
    const same = slots.get(name)
    if (same === undefined) slots.set(name, [{ type: held }])
    else same.push({ type: held })
  }
  return slots
}

/** The parts of a value that is built or chosen in place, each with the type of the place where it lands. The type of the whole is no such
 * place: TypeScript gives `g ?? ((...xs) => xs.length)` the type with the rest list, which is not what `g` is called at. */
export function partsOf(value: TsirExpr, to: TsirType, decls: Decls): readonly { readonly value: TsirExpr; readonly to: TsirType }[] | undefined {
  const at = unaliased(to, decls)
  if (value.k === "cond") return [value.then, value.else].map((arm) => ({ value: arm, to }))
  if (value.k === "logic") return (logicLeftFlows(value) ? [value.l, value.r] : [value.r]).map((arm) => ({ value: arm, to }))
  if (value.k === "array" && (at.k === "array" || at.k === "tuple"))
    return value.items.map((item, i) => ({ value: item.value, to: item.k === "spread" ? at : at.k === "array" ? at.elem : at.elems[i] ?? item.value.type }))
  if (value.k !== "object") return undefined
  const slots = slotsByName(at, decls)
  if (slots.size === 0) return undefined
  return value.fields.flatMap((field) => (slots.get(field.name) ?? []).map((slot) => ({ value: field.value, to: slot.type })))
}

/** The function type under aliases and an option. */
function functionType(type: TsirType, decls: Decls): FunctionType | undefined {
  const at = unaliased(type, decls)
  return at.k === "fn" ? at : at.k === "option" ? functionType(at.some, decls) : undefined
}

type LibraryCall = Extract<TsirExpr, { readonly k: "libCall" | "extCall" }>

/** How many arguments a library function gives the function it is handed as argument `i`; `undefined`: the catalogue does not say. */
const givenByLibrary = (call: LibraryCall, i: number): number | undefined => builtinCallOf(call)?.row.facts.callbacks.find((flow) => flow.arg === i)?.params.length

/** Does the library function give argument `i`, a function of the type `type`, more than the type shows? */
const furtherInLibrary = (call: LibraryCall, i: number, type: FunctionType): boolean => (givenByLibrary(call, i) ?? Infinity) > taken(type)

const count = (n: number): string => (n === 0 ? "no parameter" : `${n} parameter${n === 1 ? "" : "s"}`)
const READS_NO_FURTHER = `it is assumed ${FUNCTION_INPUT_CLAUSES.reads}`

/** The functions that `value` is one of: the arms of a conditional and the operands of `??`, `||` and `&&`, at any depth. Each keeps the
 * type it has by itself, which may show less than the type of the choice. */
const choicesOf = (value: TsirExpr, decls: Decls): readonly TsirExpr[] =>
  value.k === "cond" || value.k === "logic" ? (partsOf(value, value.type, decls) ?? []).flatMap((part) => choicesOf(part.value, decls)) : [value]

/** What the entry of a library call adds of the function `operand`, whose body the program does not show: "" when the call gives it no
 * more than its type shows. Of a choice, what it adds of each function there that `isUnknown`. */
export function furtherByLibrary(call: LibraryCall, operand: TsirExpr, decls: Decls, isUnknown: (part: TsirExpr) => boolean): string {
  const i = call.args.indexOf(operand)
  const given = givenByLibrary(call, i)
  const added = choicesOf(operand, decls).filter(isUnknown).flatMap((part) => {
    const type = functionType(part.type, decls)
    if (type === undefined || !furtherInLibrary(call, i, type)) return []
    const whose = part === operand ? "its type" : `the type of${named(part) || " a function"} in it`
    return [`; ${whose} shows ${count(type.params.length)} and the call ${given === undefined ? "may give more" : `gives ${given}`}: ${READS_NO_FURTHER}`]
  })
  return [...new Set(added)].join("")
}

/** A place where a function whose body the program does not show lands at a type that lets a caller give it more arguments. */
export interface FurtherArguments {
  readonly span: SourceSpan
  readonly note: string
}

/** The places of the program where a function is given more arguments than its type shows, or may be. */
export interface CallbackArguments {
  /** The places to state, by declaration. */
  readonly stated: ReadonlyMap<string, readonly FurtherArguments[]>
  /** The declarations to refuse, each at its first place. */
  readonly refused: readonly LateRefusal[]
}

const REST_HIDDEN = "a function with a rest parameter stands at a type that does not show it, and it is given more arguments than the type shows"
const REST_ADVICE = "the model gives a function what its type shows. Write the parameters out, or give the place a type with the rest parameter"

/** A place that gives a function of the type `type` more than the type shows. */
interface GivesMore {
  readonly type: FunctionType
  readonly at: string
}

/** How many arguments `call` gives a function of the type `type` that takes fewer by it (`Infinity`: a spread leaves that open);
 * `undefined`: no more than it shows. The constraint of an instance may have a rest list where its type has none. */
function furtherInCall(call: Extract<TsirExpr, { readonly k: "call" }>, type: FunctionType | undefined): number | undefined {
  const given = givenArguments(call).count
  return type !== undefined && given > taken(type) ? given : undefined
}

/** Is the parameter `id` of `fn` named only where it is called, with what its type shows? Then the function it is given goes nowhere
 * else, and is given no more. */
function isOnlyCalled(fn: TsirFunction, id: string, type: FunctionType | undefined): boolean {
  let kept = true
  walkStmts(fn.body, { expr: (e) => void (kept &&= !(e.k === "var" && String(e.ref) === id) && !(e.k === "call" && String(e.callee) === id && furtherInCall(e, type) !== undefined)) })
  return kept
}

const PLAIN: ReadonlySet<TsirType["k"]> = new Set(["num", "str", "bool", "void"])

/** May a function that stands at a place of type `from` be what stands at one of type `to`? Not where it takes more, or where an argument
 * or the answer is a number at one and a text at the other. Any answer may stand where a `void` is asked for. */
function mayReach(from: FunctionType, to: FunctionType, decls: Decls): boolean {
  const differ = (a: TsirType | undefined, b: TsirType | undefined): boolean => {
    if (a === undefined || b === undefined) return false
    const [x, y] = [unaliased(a, decls).k, unaliased(b, decls).k]
    return x !== y && PLAIN.has(x) && PLAIN.has(y)
  }
  const answersVoid = unaliased(to.result, decls).k === "void"
  return taken(to) <= taken(from) && !to.params.some((param, i) => differ(param, from.params[i])) && (answersVoid || !differ(from.result, to.result))
}

/** {@link CallbackArguments} of `program`, whose function values come from `origins`. */
export function callbackArguments(program: TsirProgram, origins: FunctionSources): CallbackArguments {
  const decls = declsOf(program)
  const table = new Map<string, TsirTypeDecl>(program.modules.flatMap((module) => module.types.map((type) => [String(type.id), type] as const)))
  const constants = new Map(program.modules.flatMap((module) => module.constants).map((constant) => [String(constant.id), constant.type]))
  const flows = programFlows(program, BUILTIN_FLOW_FACTS, writtenType)
  const stated = new Map<string, readonly FurtherArguments[]>()
  const functions = new Map(program.modules.flatMap((module) => module.functions).map((fn) => [String(fn.id), fn]))
  // Where a function goes from the type that hides its rest list is not followed: any place that gives one of that type more counts.
  const givesMore: GivesMore[] = []
  const hiding: { readonly decl: string; readonly span: SourceSpan; readonly type: FunctionType }[] = []
  const judge = (decl: Decl): void => {
    const scope = origins.scopeOf(decl)
    const found: FurtherArguments[] = []
    /** A field of a literal that lands is a place by itself and as a part of the literal: each place is stated once. */
    const state = (at: FurtherArguments): void => {
      if (!found.some((other) => other.note === at.note && other.span.start === at.span.start && other.span.end === at.span.end)) found.push(at)
    }
    const more = (type: FunctionType, span: SourceSpan): void => void givesMore.push({ type, at: `line ${span.line} of ${span.file}` })
    const isUnknown = (value: TsirExpr): boolean => origins.of(value, scope).includes("unknown")
    /** May `value` be a function with a rest list? */
    const mayHaveRest = (value: TsirExpr): boolean => origins.of(value, scope).some((source) => source === "unknown" || source.rest)
    /** `value` lands at a place of type `to`; `called`: a library function calls it, which its own entry judges; `kept`: the place is a
     * parameter that is only called, with what its type shows. */
    const land = (value: TsirExpr, to: TsirType, called = false, kept = false): void => {
      const parts = partsOf(value, to, decls)
      if (parts !== undefined) {
        for (const part of parts) land(part.value, part.to, called, kept)
        return
      }
      for (const { shown, given, from, to: at, inside } of landings(value.type, to, decls)) {
        if (called && !inside) continue
        if (shown === Infinity && (inside || !kept)) hiding.push({ decl: decl.id, span: value.span, type: at })
        if (given <= shown) continue
        if (inside || mayHaveRest(value)) more(from, value.span)
        if (inside || isUnknown(value)) {
          const where = given === Infinity ? "a rest parameter" : count(given)
          state({ span: value.span, note: `the function value${named(value)}${inside ? ", or one in it," : ""} whose body the program does not show stands where a type shows ${where}, and its own type shows ${count(shown)}: ${READS_NO_FURTHER}` })
        }
      }
    }
    const library = new Set<TsirExpr>()
    const walk = (visitor: TsirVisitor): void => ("body" in decl ? walkStmts(decl.body, visitor) : walkExpr(decl.value, visitor))
    const locals = localTypes("body" in decl ? decl.params : [], walk, table)
    const onlyCalled = new Set<TsirExpr>()
    const visitor = {
      expr: (e: TsirExpr): void => {
        if (e.k === "call") {
          const callee = functions.get(String(e.callee))
          callee?.params.forEach(({ id, type }, i) => isOnlyCalled(callee, id, functionType(type, decls)) && onlyCalled.add(e.args[i]!))
          const type = locals.get(String(e.callee)) ?? constants.get(String(e.callee))
          const shows = type === undefined ? undefined : functionType(type, decls)
          const given = furtherInCall(e, shows)
          if (type !== undefined && shows !== undefined && given !== undefined) {
            const value: TsirExpr = { k: "var", ref: e.callee, type, span: e.span }
            if (mayHaveRest(value)) more(shows, e.span)
            if (isUnknown(value)) state({ span: e.span, note: `the function value${named(value)} whose body the program does not show is called here with ${given === Infinity ? "a spread, which may give more" : `${given} argument${given === 1 ? "" : "s"}`}, and its type shows ${count(taken(shows))}: ${READS_NO_FURTHER}` })
          }
        }
        if (e.k !== "libCall" && e.k !== "extCall") return
        for (const operand of calledOperands(e, origins).operands) {
          library.add(operand)
          for (const part of [operand, ...choicesOf(operand, decls)]) {
            const type = functionType(part.type, decls)
            if (type !== undefined && furtherInLibrary(e, e.args.indexOf(operand), type) && mayHaveRest(part)) more(type, part.span)
          }
        }
      },
    }
    walk(visitor)
    const sites = flows.get(decl.id)?.sites ?? []
    const placed = new Set(sites.flatMap(({ value, to }) => partsOf(value, to, decls) ?? []).map((part) => part.value))
    for (const { value, to, rule } of sites) if (!placed.has(value) || (rule !== "self" && rule !== "element")) land(value, to, library.has(value), onlyCalled.has(value))
    if (found.length > 0) stated.set(decl.id, found)
  }
  for (const module of program.modules) for (const decl of [...module.functions, ...module.constants]) judge(decl)
  const refused = hiding.flatMap(({ decl, span, type }) => {
    const place = givesMore.find((other) => mayReach(type, other.type, decls))
    return place === undefined ? [] : [{ decl, code: "TSL-E214" as const, message: `line ${span.line}: ${REST_HIDDEN}, at ${place.at} or later: ${REST_ADVICE}`, span }]
  })
  return { stated, refused }
}

const named = (e: TsirExpr): string => (e.k === "var" ? ` \`${idName(e.ref)}\`` : e.k === "field" ? ` \`${e.name}\`` : "")
