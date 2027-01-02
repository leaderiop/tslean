import { resolveDecl, unaliased, walkExpr, walkStmts, type DeclId, type DeclTable, type TsirExpr, type TsirProgram, type TsirType, type TsirTypeDecl, type TsirVisitor } from "@ts-lean/tsir"
import { builtinCallOf, isDateValueType, type BuiltinFacts, type BuiltinRef } from "@ts-lean/tsir/builtins"
import type { LibraryApplications } from "../function-sources.ts"
import { holdsMade, lambdaReturns, madeByProgram, typesHolding } from "./made-by-program.ts"
import { LIBRARY_EFFECTS, LIBRARY_OBJECTS, type LocatedReliance } from "./realm.ts"

/* A library object that the program did not make (T-P6-846, EL-COMP-007 §10). The model answers `m.get(k)`, `[...m]` and `d.getTime()` by the content of
 * the object. JavaScript asks the object: one of `class Counts extends Map { get(k) { … } }` has the type `Map` for TypeScript, and so has an object made
 * by hand with the same members. So each place where such an object is asked has a located entry, unless the program makes it. A write of `m.get = …` by
 * somebody who was handed the object is no case of this: `a:function-input` and `a:unwritten` exclude it. */

type LibraryObject = "Date" | "Map" | "Set"

/** Whether a type is the one of each kind of library object, in the order in which the entries name them; a dictionary is none. */
const LIBRARY_OBJECT: Readonly<Record<LibraryObject, (type: TsirType) => boolean>> = {
  Date: isDateValueType,
  Map: (type) => type.k === "map" && type.plain !== true,
  Set: (type) => type.k === "set",
}
const KINDS = Object.entries(LIBRARY_OBJECT) as readonly (readonly [LibraryObject, (type: TsirType) => boolean])[]

/** Whether a built-in puts its argument at the place `at` into a collection as it is, and asks it nothing. Any other may ask it: `xs.concat(m)` asks `m`
 * whether it is to be spread, and `Array.from(m)` for its elements. No library object is a key of a map (`TSL-E113`). */
const isKept = ({ valueArgs, elements }: BuiltinFacts, at: number): boolean =>
  valueArgs.some(({ arg, rest, into, spread }) => (rest ? at >= arg : at === arg) && spread === undefined && /^(?:element|value)$/.test(into)) ||
  elements.some((source) => "arg" in source && at >= source.arg && source.spread === undefined)

const nameOf = (ref: BuiltinRef): string => (ref.placement === "instance" ? `\`${ref.owner}#${ref.member}\`` : ref.placement === "constructor" ? `\`new ${ref.owner}\`` : `\`${ref.owner}.${ref.member}\``)

/** The kinds of library object that a value of `type` can be itself: the value, or a member of a union. */
function kindsOf(type: TsirType, decls: DeclTable): readonly LibraryObject[] {
  const own = unaliased(type, decls)
  if (own.k === "option") return kindsOf(own.some, decls)
  const union = resolveDecl(own, decls)
  if (union?.k === "typeofUnion") return [...new Set(union.members.flatMap((member) => kindsOf(member, decls)))]
  return KINDS.flatMap(([kind, is]) => (is(own) ? [kind] : []))
}

/** Every place of `program` that asks a library object which the program did not make, per function and constant in the order of the source. */
export function libraryObjectReliances(program: TsirProgram, library: LibraryApplications): LocatedReliance[] {
  const functions = program.modules.flatMap((m) => m.functions)
  const constants = program.modules.flatMap((m) => m.constants)
  const decls = new Map<string, TsirTypeDecl>(program.modules.flatMap((m) => m.types.map((t) => [t.id as string, t] as const)))
  const isMade = madeByProgram(functions, constants, decls)
  const holders = KINDS.map(([kind, is]) => ({ kind, isIn: typesHolding(decls, is) }))
  /** The kinds of library object in a value of `type`, at any depth. */
  const kindsWithin = (type: TsirType): readonly LibraryObject[] => holders.flatMap(({ kind, isIn }) => (isIn(type) ? [kind] : []))
  const ofDecl = (decl: DeclId, visit: (visitor: TsirVisitor) => void): LocatedReliance[] => reliancesOf(decl, visit, decls, library, (value) => isMade(decl, value), kindsWithin)
  return [
    // A condition of a specification asks none: a parameter of such a type is no name there (`TSL-E262`).
    ...functions.flatMap((fn) => ofDecl(fn.id, (visitor) => walkStmts(fn.body, visitor))),
    ...constants.flatMap((constant) => ofDecl(constant.id, (visitor) => walkExpr(constant.value, visitor))),
  ]
}

function reliancesOf(decl: DeclId, visit: (visitor: TsirVisitor) => void, decls: DeclTable, library: LibraryApplications, isMade: (value: TsirExpr) => boolean, kindsWithin: (type: TsirType) => readonly LibraryObject[]): LocatedReliance[] {
  const found: LocatedReliance[] = []
  const rely = (at: TsirExpr, assumed: string, what: string): void => void found.push({ decl, span: at.span, note: `${decl} relies on realm assumption 7 (${assumed}): ${what} (spec 007 §10)` })
  /** Whether the program makes each library object that is in `value`. */
  const isMadeThroughout = (value: TsirExpr): boolean => {
    const own = unaliased(value.type, decls)
    if (kindsWithin(own).length === 0) return true
    if (own.k === "array") return holdsMade(value, isMadeThroughout)
    return isMade(value) && ((own.k === "map" && kindsWithin(own.key).length + kindsWithin(own.value).length === 0) || own.k === "set" || isDateValueType(own))
  }
  /** The kinds of library object that `value` is, unless the program makes it. */
  const given = (value: TsirExpr): readonly LibraryObject[] => {
    const kinds = kindsOf(value.type, decls)
    return kinds.length === 0 || isMade(value) ? [] : kinds
  }
  const asksFor = (at: TsirExpr, by: string, kinds: readonly LibraryObject[]): void => {
    if (kinds.length > 0) rely(at, LIBRARY_OBJECTS, `${by} asks a ${[...new Set(kinds)].map((kind) => `\`${kind}\``).join(" or a ")} that may come from code that is not verified`)
  }
  const operandsOf = (call: Extract<TsirExpr, { readonly k: "libCall" }>): { readonly operands: readonly TsirExpr[]; readonly by: string } | undefined => {
    const applied = library.applied(call)
    return applied !== undefined && "operands" in applied ? applied : undefined
  }
  /** Whether `value` is an `Effect` that the program does not make, or a function that may give one back. What a call of the library gives is made by the
   * library, and the call has an entry of its own for what it is given. */
  const givesEffect = (value: TsirExpr): boolean => {
    if (value.k === "lambda") return lambdaReturns(value).some(givesEffect)
    if (value.k === "libCall" && operandsOf(value) !== undefined) return false
    const type = value.type.k === "fn" ? value.type.result : value.type
    return type.k === "lib" && library.computation(type.model) && !isMade(value)
  }
  /** An `Effect` is asked and not only run: with a `value` of its own, `Effect.succeed(1)` gives 7 by `yield*` and by `Effect.catch`, and 1 by `Effect.map`. */
  const runsEffect = (at: TsirExpr, by: string): void => rely(at, LIBRARY_EFFECTS, `${by} runs an \`Effect\` that may come from code that is not verified`)
  const ofCall = (call: Extract<TsirExpr, { readonly k: "libCall" | "extCall" }>): void => {
    const applied = call.k === "libCall" ? operandsOf(call) : undefined
    if (applied?.operands.some(givesEffect)) runsEffect(call, applied.by)
    const builtin = builtinCallOf(call)
    if (builtin === undefined) return
    const { ref, row: { facts } } = builtin
    const keeps = call.args.some((_, at) => isKept(facts, at))
    const asked = [...(call.receiver ? [call.receiver] : []), ...call.args.filter((_, at) => !isKept(facts, at))]
    // A built-in without a model may ask all that is in what it is given: `ds.join()` asks each date for its text.
    const kinds = call.k === "libCall" || keeps ? asked.flatMap(given) : asked.filter((value) => value.type.k !== "fn" && !isMadeThroughout(value)).flatMap((value) => kindsWithin(value.type))
    asksFor(call, nameOf(ref), kinds)
  }
  visit({
    expr: (expr) => {
      if (expr.k === "libCall" || expr.k === "extCall") ofCall(expr)
      // `m.size`
      else if (expr.k === "field") asksFor(expr, `\`${expr.name}\``, given(expr.obj))
      else if (expr.k === "typeTest" && expr.op === "instanceof") asksFor(expr, "`instanceof`", given(expr.arg))
      else if (expr.k === "array") for (const { k, value } of expr.items) { if (k === "spread") asksFor(value, "a spread", given(value)) }
      // A `yield*` is of an `Effect` always: of anything else it is refused (`TSL-E401`).
      else if (expr.k === "yieldStar" && givesEffect(expr.arg)) runsEffect(expr, "`yield*`")
    },
    stmt: (stmt) => { if (stmt.k === "forOf") asksFor(stmt.iterable, "`for…of`", given(stmt.iterable)) },
  })
  return found
}
