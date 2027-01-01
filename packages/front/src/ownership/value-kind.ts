import { alignFunctionParams, allFields, fieldValueType, isUnknownType, pushAll, recordsOf, resolveDecl, typeKey, typeTable, unaliased, type DeclTable, type ObjectSource, type RecordDecl, type TsirExpr, type TsirField, type TsirStmt, type TsirType } from "@ts-lean/tsir"
import { builtinCallOf } from "@ts-lean/tsir/builtins"
import { partsDeclared, partsWithin } from "../unknown-holders.ts"

/* What kind of value has a type (T-P6-843, EL-COMP-007 §6).
 *
 * The model answers `typeof o`, `Array.isArray(o)`, a truth test, `xs.flat()` and `xs.concat(ys)` by the type of the value. JavaScript asks the value, and TypeScript gives a
 * type to values of every kind: `{ readonly length: number }` to a text, `{ readonly id: number }` to `Object.assign([1], { id: 1 })`. So the type is no
 * answer by itself. Where an ordinary text, number, list or function has the type as it is, the question is refused. Where one has it only after something
 * was added to it, the answer is assumed at the question. */

/** What is asked of a value. */
export type KindQuestion = "typeof" | "isArray" | "truth" | "flat" | "concat"

export interface KindAsked {
  readonly value: TsirExpr
  readonly asks: KindQuestion
  /** The text that `typeof` is compared with. Absent: every other kind has another answer. */
  readonly comparedWith?: string
}

export const ASKED_BY: Readonly<Record<KindQuestion, string>> = { typeof: "`typeof`", isArray: "`Array.isArray`", truth: "a truth test", flat: "`flat`", concat: "`concat`" }

/** One value of each kind that is no ordinary object, as the program gets it without doing anything to it. */
const PLAIN = { text: "", number: 0, boolean: false, bigint: 0n, list: [], function: () => undefined, symbol: Symbol() } as const
type PlainKind = keyof typeof PLAIN

const PRIMITIVE: Readonly<Partial<Record<TsirType["k"], PlainKind>>> = { str: "text", num: "number", bool: "boolean", bigint: "bigint" }
/** What `typeof` gives for each kind. */
const TYPEOF: Readonly<Record<PlainKind, string>> = { text: "string", number: "number", boolean: "boolean", bigint: "bigint", list: "object", function: "function", symbol: "symbol" }

/** The kinds for which the answer is another one than for an object. A text, a number, a boolean and a bigint can be false. */
const OTHER_ANSWER: Readonly<Record<KindQuestion, readonly PlainKind[]>> = {
  typeof: ["text", "number", "boolean", "bigint", "function", "symbol"],
  isArray: ["list"],
  concat: ["list"],
  truth: ["text", "number", "boolean", "bigint"],
  // It asks the elements.
  flat: [],
}

/** The value whose truth is asked where `e` is a test: of `a && b` and `a || b` that of `b`, and `a` is asked where the operator stands. */
const tested = (e: TsirExpr): KindAsked[] => (e.k === "logic" && e.op !== "nullish" ? tested(e.r) : [{ value: e, asks: "truth" }])

/** What `expr` asks of the kinds of its operands. */
export function kindsAsked(expr: TsirExpr): readonly KindAsked[] {
  switch (expr.k) {
    case "typeTest":
      return expr.op === "typeof" || expr.op === "isArray" ? [{ value: expr.arg, asks: expr.op, ...(expr.value === null ? {} : { comparedWith: expr.value }) }] : []
    case "not":
      return tested(expr.arg)
    case "logic":
      return expr.op === "nullish" ? [] : tested(expr.l)
    case "cond":
      return tested(expr.test)
    case "spreadMerge":
      return testsOf(expr.sources)
    case "libCall":
      return expr.receiver === null ? [] : asksOfMember(builtinCallOf(expr)?.ref.member, expr.receiver, expr.args)
    default:
      return []
  }
}
/** `concat` asks the list itself as well as each argument: it takes the elements of a list, and any other value as one element (IsConcatSpreadable, ECMA-262
 * §23.1.3.2.1). */
const asksOfMember = (member: string | undefined, receiver: TsirExpr, args: readonly TsirExpr[]): KindAsked[] =>
  member === "flat" ? [{ value: receiver, asks: "flat" }] : member === "concat" ? [receiver, ...args].map((value) => ({ value, asks: "concat" })) : []
const testsOf = (sources: readonly ObjectSource[]): KindAsked[] => sources.flatMap((source) => (source.k === "when" ? [...tested(source.test), ...testsOf(source.then), ...testsOf(source.else)] : []))

/** The values whose truth a statement asks. */
export const testedBy = (stmt: TsirStmt): readonly KindAsked[] => (stmt.k === "if" ? tested(stmt.cond) : stmt.k === "loop" && stmt.cond !== null ? tested(stmt.cond) : [])

/** Whether `type` has a place for the value `held` of the member `name`. */
function takes(type: TsirType, held: unknown, decls: DeclTable): boolean {
  const own = unaliased(type, decls)
  // The `description` of `Symbol()` is there, and it is `undefined`.
  if (own.k === "option") return held === undefined || takes(own.some, held, decls)
  const union = resolveDecl(own, decls)
  if (union?.k === "typeofUnion") return union.members.some((member) => takes(member, held, decls))
  switch (own.k) {
    case "num":
      return typeof held === "number"
    case "str":
      return typeof held === "string"
    case "fn":
      return typeof held === "function"
    case "lit":
    case "bool":
    case "bigint":
    case "undef":
    case "null":
    case "void":
    case "array":
    case "tuple":
    case "map":
    case "set":
      return false
    default:
      // An empty record (`object`, `{}`) and a type without a model take a function.
      return union?.k === "record" ? fits(union, typeof held === "function" ? PLAIN.function : held, decls) : union === undefined
  }
}

const memberOf = (value: unknown, name: string): unknown => (Object(value) as Readonly<Record<string, unknown>>)[name]
/** Whether TypeScript gives the record's type to the plain `value`: each field that has to be there is a member of it. A type with optional fields alone
 * needs one of them. A function has `arguments` and `caller` too, which cannot be read. */
function fits(record: RecordDecl, value: unknown, decls: DeclTable): boolean {
  const fields = allFields(record)
  const held = (field: TsirField): boolean => field.name in Object(value)
  // The `length` of `[1, 2]` has the type 2. That of a text or a function is no more than a number.
  const isLengthOfTuple = (type: TsirType, name: string): boolean => Array.isArray(value) && name === "length" && type.k === "lit" && typeof type.value === "number"
  return fields.every((field) => (held(field) ? isLengthOfTuple(unaliased(field.type, decls), field.name) || takes(field.admitsUndefined === true ? fieldValueType(field) : field.type, memberOf(value, field.name), decls) : field.optional)) && (fields.length === 0 || fields.some(held))
}

export type KindAnswer =
  /** A plain value of the kind `of` has the type `type`. */
  | { readonly k: "refused"; readonly of: PlainKind; readonly record: RecordDecl }
  /** What has to hold of each value of the type. */
  | { readonly k: "assumed"; readonly type: TsirType; readonly is: string }

const AS_RECORD = "an object record, never an array, a function, a `Date` or a primitive that holds its fields"
const AS_DICTIONARY = "a plain object, never an array, a function or a primitive that has its keys"
const AS_LIST = "an array, never a function or another object that has the members of one"
const AS_OF_LIBRARY = "an object, never an array or a function that was given its members"
const AS_COLLECTION = "an object, never an array or a function that has its members"

/** What the answer to the question about a value of `type` rests on. `isOfClass`: the record of a class, whose methods it leaves out. `known`: the kinds that
 * another member of the union stands for. */
export function kindAnswers(type: TsirType, question: Omit<KindAsked, "value">, decls: DeclTable, isOfClass: (record: RecordDecl) => boolean, known: readonly PlainKind[] = []): readonly KindAnswer[] {
  const { asks, comparedWith } = question
  const own = unaliased(type, decls)
  const assumed = (is: string): readonly KindAnswer[] => [{ k: "assumed", type: own, is }]
  if (own.k === "option") return kindAnswers(own.some, question, decls, isOfClass)
  // Of a list `flat` asks each element whether it is a list, which it takes apart. The translator refuses the call where a plain list has the type (T-P6-642).
  if (asks === "flat" && (own.k === "array" || own.k === "tuple")) return (own.k === "array" ? [own.elem] : own.elems).flatMap((elem) => kindAnswers(elem, { asks: "isArray" }, decls, () => true))
  const decl = resolveDecl(own, decls)
  if (decl?.k === "typeofUnion") {
    // In `string | Sized` each text is the `string`.
    const beside = decl.members.flatMap((member) => PRIMITIVE[unaliased(member, decls).k] ?? [])
    return decl.members.flatMap((member) => kindAnswers(member, question, decls, isOfClass, beside))
  }
  // `typeof o === "number"` is false for a text as it is for an object.
  const others = OTHER_ANSWER[asks].filter((kind) => !known.includes(kind)).filter((kind) => comparedWith === undefined || comparedWith === "object" || comparedWith === TYPEOF[kind])
  const ofPrimitives = !others.includes("function") && !others.includes("list")
  const records = recordsOf(own, decls)
  if (records.length > 0) {
    for (const record of records) {
      const kinds = others.filter((kind) => !isOfClass(record) && fits(record, PLAIN[kind], decls))
      // `object` and `{}` are one record here, and only the second takes a text.
      const of = allFields(record).length === 0 && kinds.includes("function") ? "function" : kinds[0]
      if (of !== undefined) return [{ k: "refused", of, record }]
    }
    // Every primitive is a `{}`, and a `{}` has any type whose fields are all optional. A type with a field that has to be there is given to no such value
    // without a cast.
    return others.length === 0 || (ofPrimitives && records.every((record) => allFields(record).some((field) => !field.optional))) ? [] : assumed(AS_RECORD)
  }
  // A `{}` has the type of every dictionary too.
  if (own.k === "map" && own.plain === true) return others.length === 0 ? [] : assumed(AS_DICTIONARY)
  if (ofPrimitives) return []
  switch (own.k) {
    case "map":
    case "set":
      return assumed(AS_COLLECTION)
    case "array":
    case "tuple":
      return assumed(AS_LIST)
    // An `Option` or an `Effect`: `Object.assign(() => 0, Option.some(1))` has the type too.
    case "lib":
      return assumed(AS_OF_LIBRARY)
    // A `Date`: `Object.assign([1], new Date(0))` is one for TypeScript. Of the others, as a `RegExp`, the translator has no model of the questions. An `unknown` holds its kind.
    case "opaque":
      return isUnknownType(own) ? [] : assumed(AS_OF_LIBRARY)
    // TypeScript gives these to no value of another kind without a cast. An `enum` holds texts or numbers, and the `ref` of a record or a union is done above.
    case "num":
    case "str":
    case "bool":
    case "bigint":
    case "lit":
    case "undef":
    case "null":
    case "ref":
    case "fn":
      return []
    // It may be any value, and the translator refuses each read of one (TSL-E500).
    case "void":
      return []
  }
}

/** The lists and the plain objects that a value of `from` holds, itself among them, which are an `unknown` at `to`. The model makes an `unknown` of each by
 * its type, and every question about that value gets the same answer. A record, a tuple, a `Map`, a `Set` and a `Date` have no such conversion (TSL-E512). */
export function kindsGivenUp(from: TsirType, to: TsirType, decls: DeclTable): readonly { readonly type: TsirType; readonly is: string }[] {
  const found = new Map<string, { readonly type: TsirType; readonly is: string }>()
  const met = new Set<string>()
  const open: (readonly [TsirType, TsirType])[] = [[from, to]]
  for (let next = open.pop(); next !== undefined; next = open.pop()) {
    const [src, dst] = [unaliased(next[0], decls), unaliased(next[1], decls)]
    const key = `${typeKey(src, true)}\n${typeKey(dst, true)}`
    if (met.has(key) || typeKey(src, true) === typeKey(dst, true)) continue
    met.add(key)
    const all = (sources: readonly TsirType[], targets: readonly TsirType[]): void => pushAll(open, sources.flatMap((source) => targets.map((target) => [source, target] as const)))
    const given = resolveDecl(src, decls)
    const taken = resolveDecl(dst, decls)
    if (isUnknownType(dst)) {
      if (src.k === "array" || (src.k === "map" && src.plain === true)) found.set(typeKey(src), { type: src, is: src.k === "array" ? AS_LIST : AS_DICTIONARY })
      pushAll(open, (src.k === "ref" ? partsDeclared(typeTable(decls).decl(src.decl)) : src.k === "fn" ? [] : partsWithin(src)).map((part) => [part, dst] as const))
    } else if (src.k === "option") open.push([src.some, dst])
    else if (dst.k === "option") open.push([src, dst.some])
    else if (given?.k === "typeofUnion") all(given.members, [dst])
    else if (taken?.k === "typeofUnion") all([src], taken.members)
    else if (src.k === "fn" && dst.k === "fn") {
      // The caller hands its own values to the function.
      pushAll(open, alignFunctionParams(src, dst).map((pair) => [pair.dst, pair.src] as const))
      open.push([src.result, dst.result])
    } else if (src.k === "map" && dst.k === "map") open.push([src.key, dst.key], [src.value, dst.value])
    else if (src.k === "lib" && dst.k === "lib") pushAll(open, src.args.flatMap((arg, i) => (dst.args[i] === undefined ? [] : [[arg, dst.args[i]] as const])))
    else if ((src.k === "array" || src.k === "tuple" || src.k === "set") && (dst.k === "array" || dst.k === "tuple" || dst.k === "set")) {
      if (src.k === "tuple" && dst.k === "tuple") pushAll(open, src.elems.flatMap((elem, i) => (dst.elems[i] === undefined ? [] : [[elem, dst.elems[i]] as const])))
      else all(partsWithin(src), partsWithin(dst))
    } else for (const source of recordsOf(src, decls)) for (const target of recordsOf(dst, decls)) {
      for (const field of allFields(source)) for (const slot of allFields(target)) if (field.name === slot.name) open.push([fieldValueType(field), fieldValueType(slot)])
    }
  }
  return [...found.values()]
}

/** Whether `type` says of no value, or part of one, that it is a list, an object or a function: an `unknown` holds which one it is. */
export function holdsNothing(type: TsirType, decls: DeclTable): boolean {
  const own = unaliased(type, decls)
  return isUnknownType(own) || ["num", "str", "bool", "bigint", "lit", "undef", "null"].includes(own.k) || (own.k === "option" && holdsNothing(own.some, decls))
}

export const PLAIN_NAMES: Readonly<Record<PlainKind, string>> = { text: "a text", number: "a number", boolean: "a boolean", bigint: "a bigint", list: "a list", function: "a function", symbol: "a symbol" }
