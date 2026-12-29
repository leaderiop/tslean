import { allFields, fieldValueType, isUnknownType, recordsOf, typeTable, type Diagnostic, type TsirExpr, type TsirField, type TsirType, canonicalJson, typeKey } from "@ts-lean/tsir"
import { BUILTIN_FLOW_FACTS, functionOperand, givenLength, handedByOperands, type BuiltinRef, type TypeResolver } from "@ts-lean/tsir/builtins"
import { certain, SyntaxKind, type Node, type SignatureRef, type SymbolRef, type TypeRef } from "../tsapi.ts"
import { resolveOrigin } from "../origin.ts"
import { declarations } from "../types.ts"
import { literalValue } from "../types/naming.ts"
import { knownValues, type KnownValue } from "./expr/constant-value.ts"
import { unionMembers } from "../types/substitution.ts"
import { findEmbeddedDiagnostic } from "../types/codes.ts"
import { refuseExpr, type LowerContext } from "./context.ts"

/** What the ES library only CLAIMS of a call no form models (T-P6-301).
 *
 * Such a call is an opaque Lean constant whose type is the one TypeScript gives the call, so every test the type decides is a
 * constant: `Array.from<number>({ length: 1 }).every((x) => typeof x === "number")` was `true`, and Node, whose list holds
 * `undefined`, answers `false`. The type is a fact only where an argument carries a value of it. A signature can say more in two
 * ways: a type parameter of its own that no argument carries a value of (`from<T>(arrayLike: ArrayLike<T>): T[]`), and an `any`
 * it hands to a callback, whose parameter then has whatever type the program writes (`replace(s, (m, at: string) => …)`).
 *
 * {@link CLAIMS} answers every ES member with such a signature, and one that has no answer is refused: a new member of the
 * library is never believed. `test/claimed-element-types.test.ts` reads the library's own declarations against the table. */

/** One call, as the rules read it. */
interface ClaimedCall {
  readonly ctx: LowerContext
  readonly ref: BuiltinRef
  readonly member: string
  readonly node: Node
  readonly signature: SignatureRef
  readonly receiver: TsirExpr | null
  readonly args: readonly TsirExpr[]
  readonly argNodes: readonly Node[]
  /** The TSIR type of the call. */
  readonly type: TsirType
  readonly types: TypeResolver
  /** Is an optional key of this property absent, or present with a value of its type: never present with `undefined`? */
  readonly absentOrValue: (property: SymbolRef) => boolean
  /** What a name of the program always stands for: the initialiser of its `const`, or its own declaration. */
  readonly definitionOf: (name: Node) => Node | undefined
}

/** The claim JavaScript does not keep, and the node that decides it. */
interface Broken {
  readonly at: Node
  readonly why: string
}

/** The answer for a member:
 *  - `carried`: JavaScript guarantees the declared type, because an argument carries a value of each type parameter;
 *  - `elsewhere`: another rule judges every call before it can be an external, or the translation relates the claim;
 *  - a rule, which finds the claim a call breaks. */
type Answer = "carried" | "elsewhere" | ((call: ClaimedCall) => Broken | undefined)

const UNDEF: TsirType = { k: "undef" }
const NULL: TsirType = { k: "null" }
const STR: TsirType = { k: "str" }
const NUM: TsirType = { k: "num" }
/** A value of which nothing is known: only a parameter that takes every value takes it. */
const ANY_VALUE: TsirType = { k: "opaque", origin: { k: "lib", name: "value" } }

/** Can every value of type `given` be at a place of type `place`, by the two types alone? `false` when the types do not say it. */
function admits(place: TsirType, given: TsirType, call: ClaimedCall): boolean {
  const { types } = call
  const to = types.resolve(place)
  const from = types.resolve(given)
  if (isUnknownType(to)) return true
  if (from.k === "option") {
    const values: readonly TsirType[] = [from.some, ...(from.none === "null" ? [] : [UNDEF]), ...(from.none === "undef" ? [] : [NULL])]
    return values.every((value) => admits(to, value, call))
  }
  if (from.k === "undef" || from.k === "void") return to.k === "undef" || to.k === "void" || (to.k === "option" && to.none !== "null")
  if (from.k === "null") return to.k === "null" || (to.k === "option" && to.none !== "undef")
  const values = alternativesOf(from, call)
  if (values !== undefined) return values.every((value) => admits(to, value, call))
  if (to.k === "option") return admits(to.some, from, call)
  if (alternativesOf(to, call)?.some((member) => admits(member, from, call)) === true) return true
  if (from.k === "lit" && to.k !== "lit") return to.k === (typeof from.value === "string" ? "str" : typeof from.value === "number" ? "num" : "bool")
  return canonicalJson(to) === canonicalJson(from)
}

/** The types a value of a union is one of: the members of a union of kinds (`string | number`), the texts of an enum (`"a" | "b"`);
 * `undefined` for every other type. */
function alternativesOf(type: TsirType, call: ClaimedCall): readonly TsirType[] | undefined {
  const decl = type.k === "ref" ? declarations(call.ctx.types).get(type.decl) : undefined
  if (decl?.k === "enum") return decl.members.map((value) => ({ k: "lit", value }))
  return decl?.k === "typeofUnion" ? decl.members : undefined
}

/** The function an argument is, without the `undefined` of an optional one. */
function functionOf(arg: TsirExpr | undefined, call: ClaimedCall): Extract<TsirType, { readonly k: "fn" }> | undefined {
  const type = arg === undefined ? undefined : call.types.resolve(arg.type)
  const value = type?.k === "option" ? call.types.resolve(type.some) : type
  return value?.k === "fn" ? value : undefined
}

/** Does the function `callback` leave its parameter at `index` unread (the `_` of `(_, i) => i`)? It says nothing of the value then.
 * A function that is not written at the call is taken to read each one. The id is looked for in the whole body, so that every
 * expression, statement and place that names the parameter counts. */
function unread(callback: TsirExpr, index: number): boolean {
  const param = callback.k === "lambda" ? callback.params[index] : undefined
  return callback.k === "lambda" && param !== undefined && !canonicalJson(callback.body).includes(JSON.stringify(param.id))
}

/** What the library hands to the function at argument 1, at each position the types of its values (`handedByOperands`). */
const handedTo = (call: ClaimedCall): readonly (readonly TsirType[])[] | undefined =>
  handedByOperands(call.ref, call.args, 1, declarations(call.ctx.types))?.map((type) => [type ?? ANY_VALUE])

/** The external call with each parameter its functions leave unread at the type of what the library hands them (`(_: string, i) => i`,
 * where no element is a `string`): the type such a parameter declares says nothing, and no value of the call has it. */
export function withUnreadParameters(call: Extract<TsirExpr, { readonly k: "extCall" }>, ctx: LowerContext): TsirExpr {
  const handed = BUILTIN_FLOW_FACTS.parameterTypes(call, typeTable(declarations(ctx.types)))
  const args = call.args.map((arg, i): TsirExpr => {
    const given = functionOperand(handed?.[i], declarations(ctx.types))?.fn.params
    if (arg.k !== "lambda" || arg.type.k !== "fn" || arg.type.rest === true || given === undefined) return arg
    const types = arg.type.params.map((type, p) => (unread(arg, p) ? given[p]! : type))
    return { ...arg, params: arg.params.map((param, p) => ({ ...param, type: types[p]! })), type: { ...arg.type, params: types } }
  })
  return { ...call, args }
}

/** The first parameter of the function `callback` that is read and does not take what the library hands it: at each position, any value
 * of the types of `handed`. A rest parameter takes every value from its position on. */
function mistakenParameter(callback: TsirExpr, handed: readonly (readonly TsirType[])[], call: ClaimedCall): number | undefined {
  const fn = functionOf(callback, call)!
  const last = fn.params.length - 1
  for (const [index, param] of fn.params.entries()) {
    if (unread(callback, index)) continue
    const list = index === last && fn.rest === true ? call.types.resolve(param) : undefined
    const taken = list?.k === "array" ? list.elem : param
    const values = list === undefined ? (handed[index] ?? [UNDEF]) : handed.slice(index).flat()
    if (!values.every((value) => admits(taken, value, call))) return index
  }
  return undefined
}

// ---------------------------------------------------------------------------
// The rules
// ---------------------------------------------------------------------------

const ordinal = (index: number): string => ["first", "second", "third"][index] ?? `${index + 1}th`

/** Does every value of `type` carry the elements a copy of it has: an array, a tuple, a set, a map or a text (ECMA-262 iterates
 * each)? A record does not: `ArrayLike<T>` is any object with a `length`. */
function carriesElements(type: TsirType, call: ClaimedCall): boolean {
  const value = call.types.resolve(type)
  switch (value.k) {
    case "array":
    case "tuple":
    case "set":
    case "str":
      return true
    case "map":
      // An object read by key is no `Map`. No program reaches it today: `Array.from` takes an iterable or an object that declares a
      // `length`, and the mapper gives the second a record or refuses it (TSL-E104).
      return value.plain !== true
    case "lit":
      return typeof value.value === "string"
    case "ref":
      return alternativesOf(value, call)?.every((member) => carriesElements(member, call)) ?? false
    default:
      return false
  }
}

/** `from(items, mapfn?)` (ECMA-262 §23.1.2.1 steps 7 to 12): an array-like that is no iterable is read by index, so an index it
 * does not have gives `undefined`, to the mapping function or to the list. */
function elementsOfArrayLike(call: ClaimedCall): Broken | undefined {
  const [items, mapfn] = call.args
  if (items === undefined || carriesElements(items.type, call) || givenLength(items) !== undefined) return undefined
  const absent = "an object with a `length` need not have the elements, and `undefined` is read in the place of each one it does not have"
  if (mapfn !== undefined && functionOf(mapfn, call) !== undefined) {
    const index = mistakenParameter(mapfn, handedTo(call) ?? [[UNDEF], [NUM]], call)
    return index === undefined ? undefined : { at: call.argNodes[1]!, why: `${absent}, which the ${ordinal(index)} parameter of the mapping function does not take: write its type with \`undefined\`, or leave the element out of the function` }
  }
  const result = call.types.resolve(call.type)
  if (result.k === "array" && admits(result.elem, UNDEF, call)) return undefined
  return { at: call.argNodes[0]!, why: `${absent}, which the element type of the result does not say: write the type argument with \`undefined\` (\`Array.from<T | undefined>(…)\`), or give a mapping function that makes each element` }
}

/** The checker's type at a node. */
const typeOf = (ctx: LowerContext, node: Node): TypeRef | undefined => certain(() => ctx.adapter.typeAt(node))

/** A type of the call as a message names it. */
const textOf = (call: ClaimedCall, type: TypeRef | undefined): string => (type === undefined ? "a type that is not known" : `\`${certain(() => call.ctx.adapter.typeText(type, call.node))}\``)

/** The property `name` of an object of the checker's type `object`. */
const ownKey = (ctx: LowerContext, object: TypeRef | undefined, name: string): SymbolRef | undefined =>
  object === undefined ? undefined : certain(() => ctx.adapter.properties(object)).find((symbol) => ctx.adapter.symbolName(symbol) === name)

/** `Object.values(o)` and `Object.entries(o)` (ECMA-262 §7.3.23): the values of ALL the own keys, where the declared
 * `ArrayLike<T>` types those at an index only: `Object.values<string>({ length: 1 })` gives `[1]`. */
function valuesOfArrayLike(call: ClaimedCall): Broken | undefined {
  const { adapter } = call.ctx
  const [operand] = call.args
  const node = call.argNodes[0]
  if (operand === undefined || node === undefined) return undefined
  const records = recordsOf(call.types.resolve(operand.type), declarations(call.ctx.types))
  if (records.length === 0) return undefined
  const given = typeOf(call.ctx, node)
  // `T` of the result: `T[]` of `values`, `[string, T][]` of `entries`.
  const list = typeOf(call.ctx, call.node)
  const elem = list === undefined ? undefined : certain(() => adapter.typeArguments(list))?.[0]
  const claimed = elem === undefined || call.member === "values" ? elem : certain(() => adapter.tupleElements(elem))?.[1]?.type
  for (const field of records.flatMap((record) => allFields(record))) {
    const property = ownKey(call.ctx, given, field.name)
    const declared = property === undefined ? undefined : certain(() => adapter.typeOfSymbol(property))
    // A key that is absent gives no value: its field is read without the `undefined` of its absence.
    const value = declared === undefined || !field.optional || !call.absentOrValue(property!) ? declared : certain(() => adapter.nonNullable(declared))
    if (value === undefined || claimed === undefined || certain(() => adapter.isAssignable(value, claimed)) !== true) {
      return { at: node, why: `the values of every key of the object are taken, and the one of \`${field.name}\` is no ${textOf(call, claimed)}` }
    }
  }
  return undefined
}

/** `Object.assign(target, ...sources)`: the declared `T & U` gives a key both sides have the type of both, and JavaScript gives it the
 * value of the last side that has the key: `Object.assign({ k: 1 }, o)` holds `undefined` for `o: { k?: number | undefined }`, where
 * `T & U` says `number`. */
function mergedValues(call: ClaimedCall): Broken | undefined {
  const { adapter } = call.ctx
  const table = declarations(call.ctx.types)
  const merged = recordsOf(call.types.resolve(call.type), table).flatMap((record) => allFields(record))
  for (const [index, arg] of call.args.entries()) {
    const given = typeOf(call.ctx, call.argNodes[index]!)
    for (const field of recordsOf(call.types.resolve(arg.type), table).flatMap((record) => allFields(record))) {
      const property = ownKey(call.ctx, given, field.name)
      const value = !field.optional || (property !== undefined && call.absentOrValue(property)) ? field.type : fieldValueType(field)
      if (!merged.some((into) => into.name === field.name && admits(fieldValueType(into), value, call))) {
        return { at: call.argNodes[index]!, why: `the result holds the value of \`${field.name}\` this object gives, and the declared type of that key does not take each one` }
      }
    }
  }
  return undefined
}

/** The deepest `flat` the library's `FlatArray` counts (`lib.es2019.array.d.ts`: its table ends at 20, the depth below 21). */
const COUNTED_DEPTH = 21

/** `xs.flat(depth)`: the declared `FlatArray<A, D>` counts the type parameter `D` down, not the argument. A `D` that takes every
 * `number` is the union of every depth, so it holds whatever is given. Any other one counts right only when the depth is one it names,
 * and a whole number of 0 to {@link COUNTED_DEPTH} (`[[1]].flat(-1)` is typed `number[][][]` and copies the list). The depth is what
 * the program writes, never what its type says: `flat(n as 2)`, and a parameter `d: 2`, may be given any number (T-P6-407). An absent
 * depth and `undefined` are the depth 1 (ECMA-262 §23.1.3.13 step 3), whatever `D` says: `d?: 2` gives `D` the type `2`. */
function countedDepth(call: ClaimedCall): Broken | undefined {
  const { adapter, types } = call.ctx
  const node = call.argNodes[0]
  const at = node ?? call.node
  const membersOf = (type: TypeRef | undefined): readonly TypeRef[] => (type === undefined ? [] : unionMembers(adapter, type))
  const isUndefined = (part: TypeRef): boolean => adapter.typeFacts(part).has("undefined")
  // The parameter is `depth?: D`.
  const parameter = certain(() => adapter.parameterType(call.signature, 0))
  const counted = membersOf(parameter).filter((part) => !isUndefined(part))
  if (counted.some((part) => adapter.typeFacts(part).has("number"))) return undefined
  const depths = counted.map((part) => literalValue(types, part))
  const names = counted.map((part) => textOf(call, part)).join(" | ")
  const type = node === undefined ? undefined : typeOf(call.ctx, node)
  if ((node === undefined || membersOf(type).some(isUndefined)) && !depths.includes(1)) {
    return { at, why: `a depth that is absent or \`undefined\` flattens one level, and the declared result counts ${names}: write the depth, or give the parameter the default 1` }
  }
  if (node === undefined) return undefined
  const given = knownValues(call.ctx, node)
  if ("why" in given) return { at, why: `the declared result counts the depth ${names} that the type of the argument says, and the program does not fix its value: ${given.why}: write the depth as a number` }
  const isDepth = (value: KnownValue): boolean => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= COUNTED_DEPTH
  const wrong = given.find((value) => value !== undefined && !isDepth(value))
  if (wrong !== undefined) return { at, why: `the declared result counts the depth down from a whole number of 0 to ${COUNTED_DEPTH}, and \`${String(wrong)}\` is not one` }
  const others = given.filter((value) => !depths.includes(value ?? 1))
  return others.length === 0 ? undefined : { at, why: `the declared result counts the depth ${names}, and the depth given ${given.length === 1 ? "is" : "may be"} ${others.map((value) => (value === undefined ? "`undefined`, which flattens one level" : `\`${String(value)}\``)).join(" or ")}` }
}

/** Did the checker itself prove what the predicate `node` claims: a function of the program that writes no result type (TypeScript
 * infers `x is S` from its tests) and calls nothing, since a call may be to another predicate, which only claims? `Array.isArray` is
 * a test. */
function provenPredicate(call: ClaimedCall, node: Node): boolean {
  const { adapter, program } = call.ctx
  let at: Node | undefined = node
  // Two constants may name each other (`const p: P = q` before `const q: P = p`).
  const names = new Set<Node>()
  while (at?.kind === SyntaxKind.Identifier && !names.has(at)) {
    names.add(at)
    at = call.definitionOf(at)
  }
  const written = at as (Node & { readonly type?: Node; readonly body?: Node }) | undefined
  if (written?.body === undefined || written.type !== undefined) return false
  const calls = (inner: Node): boolean => {
    if (inner.kind === SyntaxKind.CallExpression) {
      const origin = resolveOrigin(adapter, program, (inner as unknown as { readonly expression: Node }).expression)
      if (origin?.k !== "lib" || origin.name !== "es/ArrayConstructor#isArray") return true
    }
    let found = false
    inner.forEachChild((child) => {
      if (calls(child)) found = true
    })
    return found
  }
  return !calls(written.body)
}

/** Is `kept` the record `elem` with more fields? The translation holds such a value at the type it is stored with, and refuses a read
 * of a field that type does not declare (T-P6-225, TSL-E500), so no test rests on the claim. */
function addsFieldsOnly(kept: TsirType, elem: TsirType, call: ClaimedCall): boolean {
  const table = declarations(call.ctx.types)
  const [stored] = elem.k === "ref" && table.get(elem.decl)?.k === "record" ? recordsOf(elem, table) : []
  const claimed = recordsOf(call.types.resolve(kept), table)
  const same = (a: TsirField, b: TsirField | undefined): boolean => b !== undefined && a.optional === b.optional && typeKey(call.types.resolve(a.type)) === typeKey(call.types.resolve(b.type))
  return stored !== undefined && claimed.length > 0 && claimed.every((record) => { const own = allFields(record); return allFields(stored).every((field) => same(field, own.find((other) => other.name === field.name))) })
}

/** `find`, `findLast` and `filter` with a type predicate (`find<S>(p: (x: T) => x is S): S | undefined`): JavaScript gives back an
 * element for which `p` is true, whatever `p` claims of it. The form of the member checks the claim (T-P6-134, T-P6-161); an external
 * cannot, so the predicate must claim nothing the elements do not have, or be proved by the checker. */
function claimOfPredicate(call: ClaimedCall): Broken | undefined {
  const node = call.argNodes[0]
  if (node === undefined) return undefined
  const list = call.receiver === null ? undefined : call.types.resolve(call.receiver.type)
  const result = call.types.resolve(call.type)
  const kept = result.k === "array" ? result.elem : result.k === "option" ? result.some : result
  const elem = list?.k === "array" ? call.types.resolve(list.elem) : undefined
  if (elem !== undefined && typeKey(call.types.resolve(kept)) === typeKey(elem)) return undefined
  if (elem !== undefined && addsFieldsOnly(kept, elem, call)) return undefined
  if (provenPredicate(call, node)) return undefined
  return { at: node, why: "the result has the type the predicate claims of an element, and nothing checks the claim: test the element that is found, or call the member in a form that is modelled (`find(p)`, `filter(p)`)" }
}

/** `replace` and `replaceAll` with a function: after the match the library declares `any`, and a search text has no captures, so the
 * function gets the match, its position and the whole text (ECMA-262 §22.1.3.19 step 11). Of any other search only the match is
 * known, which is declared `string`: the captures of a regular expression are of no known number, and one that took no part is
 * `undefined`. */
function argumentsOfReplacer(call: ClaimedCall): Broken | undefined {
  const [search, replacer] = call.args
  const fn = functionOf(replacer, call)
  if (search === undefined || replacer === undefined || fn === undefined) return undefined
  const isText = admits(STR, search.type, call)
  const index = mistakenParameter(replacer, handedTo(call)!, call)
  if (index === undefined) return undefined
  const given = isText
    ? "the function is called with the match (a `string`), its position (a `number`) and the whole text (a `string`)"
    : "the search is not a text, so nothing says what the function is called with after the match (a capture may be `undefined`)"
  return { at: call.argNodes[1]!, why: `${given}, and its ${ordinal(index)} parameter does not take what it is given` }
}

/** `JSON.stringify(value, replacer)` (ECMA-262 §25.5.2.2 to §25.5.2.6): the replacer is called on the whole value, then on every value
 * inside what it answers, and the library declares each of them `any`. */
function valuesOfReplacer(call: ClaimedCall): Broken | undefined {
  const [value, replacer] = call.args
  const fn = functionOf(replacer, call)
  if (value === undefined || replacer === undefined || fn === undefined) return undefined
  const index = mistakenParameter(replacer, handedTo(call)!, call)
  return index === undefined ? undefined : { at: call.argNodes[1]!, why: `the replacer is called on the whole value and on every value inside what it answers, and its ${ordinal(index)} parameter does not take each of them` }
}

// ---------------------------------------------------------------------------
// The table
// ---------------------------------------------------------------------------

const rows = (answer: Answer, names: string): readonly (readonly [string, Answer])[] => names.split(" ").map((name) => [name, answer])

/** Every ES member whose signature claims a type (its own type parameter in the result, or an `any` handed to a callback), by its
 * canonical `Owner.member`, an instance member as `Owner::member`. `TypedArray` and `Iterator` stand for their families. A
 * constructor has no row: `new` makes a value only through a form (TSL-E205). */
export const CLAIMS: ReadonlyMap<string, Answer> = new Map<string, Answer>([
  ...rows(elementsOfArrayLike, "Array.from"),
  ...rows(valuesOfArrayLike, "Object.values Object.entries"),
  ...rows(mergedValues, "Object.assign"),
  ...rows(countedDepth, "Array::flat"),
  ...rows(claimOfPredicate, "Array::find Array::findLast Array::filter"),
  ...rows(argumentsOfReplacer, "String::replace String::replaceAll"),
  ...rows(valuesOfReplacer, "JSON.stringify"),
  // The callback's answer, the seed, the item or the operand is the value. `every` narrows its receiver, whose elements are checked
  // where they are read (T-P6-197).
  ...rows("carried", "Array.of Array::map Array::reduce Array::reduceRight Array::every"),
  ...rows("carried", "Object.freeze Object.seal Object.preventExtensions Object.fromEntries Object.groupBy Object.getOwnPropertyDescriptors Reflect.getOwnPropertyDescriptor Map.groupBy"),
  ...rows("carried", "Set::union Set::intersection Set::difference Set::symmetricDifference"),
  // A list answered by the callback of `flatMap` is spread even where it is the declared element (`flatMap<number[]>((x) => [x])`):
  // the translation converts the callback to one that answers a list of elements, and refuses it when it does not (TSL-E512).
  ...rows("elsewhere", "Array::flatMap"),
  // The realm rules (TSL-E310), a call of a function value (EL-COMP-013 §3) and `JSON.parse`, which has only its form.
  ...rows("elsewhere", "Object.defineProperty Object.defineProperties Proxy.revocable Function.apply Function.bind Function.call Function::apply Function::bind Function::call Reflect.apply Reflect.construct Reflect.get Reflect.set JSON.parse"),
  // A typed array and an iterator have no TSIR type (TSL-E104, TSL-E102).
  ...rows("elsewhere", "TypedArray.from TypedArray::findLast TypedArray::reduce TypedArray::reduceRight Iterator.from Iterator::find Iterator::filter Iterator::map Iterator::flatMap Iterator::reduce"),
  // The async adapter (T-P5-05): only a call of an async function of the program is awaited.
  ...rows("elsewhere", "Array.fromAsync Promise.all Promise.allSettled Promise.any Promise.race Promise.reject Promise.resolve Promise.try Promise.withResolvers Promise::then Promise::catch"),
])

/** The members whose form takes a call by its arguments alone, where the declared type of the call reads a type argument the arguments
 * do not fix: `xs.flat<number[][][], 2>()` is typed two levels down and flattens one. Their modelled calls are judged too; every other
 * form relates the declared result to its operands. */
export const JUDGED_FORMS: ReadonlySet<string> = new Set(["Array::flat"])

/** The key of a member in {@link CLAIMS}. */
export const claimKey = (ref: Pick<BuiltinRef, "owner" | "member" | "placement" | "family">): string =>
  `${/^(?:Big)?(?:Int|Uint|Float)\d+(?:Clamped)?Array$/.test(ref.owner) ? "TypedArray" : (ref.family ?? ref.owner)}${ref.placement === "instance" ? "::" : "."}${ref.member}`

/** The type parameters of the signature as it is declared (the resolved one has them replaced). */
function ownTypeParameters(ctx: LowerContext, signature: SignatureRef): readonly TypeRef[] {
  const declared = certain(() => ctx.adapter.declaredSignature(signature))
  return declared === undefined ? [] : certain(() => ctx.adapter.signatureShape(declared).typeParameters)
}

/** Refuse a call of an ES member no form models whose declared types JavaScript does not keep (TSL-E214), located at the argument
 * that decides it; `undefined` when the types are facts, so the call may be an opaque external typed by them. */
export function refuseBrokenClaim(ctx: LowerContext, ref: BuiltinRef, call: Omit<ClaimedCall, "ctx" | "ref" | "member" | "signature">): Diagnostic | undefined {
  const answer = CLAIMS.get(claimKey(ref))
  if (answer === "carried" || answer === "elsewhere") return undefined
  // A type the mapper refuses keeps its own code.
  if (findEmbeddedDiagnostic([call.type, call.receiver?.type, call.args.map((arg) => arg.type)]) !== undefined) return undefined
  const signature = certain(() => ctx.adapter.resolvedSignature(call.node))
  const name = `\`${ref.spelledOwner}${ref.placement === "instance" ? "#" : "."}${ref.member}\``
  if (answer === undefined) {
    if (signature === undefined || ownTypeParameters(ctx, signature).length === 0) return undefined
    return refuseExpr(ctx, "TSL-E214", call.node, `${name}: its declared type has a type parameter of its own, and nothing says that an argument carries a value of it`)
  }
  const broken = signature === undefined ? undefined : answer({ ...call, ctx, ref, member: ref.member, signature })
  return broken === undefined ? undefined : refuseExpr(ctx, "TSL-E214", broken.at, `${name}: ${broken.why}. The declared type is a claim, and a test of it would be a constant (T-P6-301)`)
}
