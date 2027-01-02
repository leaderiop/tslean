import { pushAll } from "@ts-lean/tsir"
import type { TsirType, TypeTable } from "@ts-lean/tsir"

/* T-P6-843: a value of another kind than the model takes it for. TypeScript gives a record type to a function, a list or a text that has the fields, and
 * the model answers `typeof`, `Array.isArray` and a truth test by the type. A request has a record, and a case may hand in one of the others for it. */

export type OtherKind = "function" | "list" | "text"

/** An object of a call that the worker hands in as another kind of value with the same fields, since no copy keeps a function. */
export interface DisguisedAs {
  readonly of: object
  readonly as: OtherKind
}

/** A member that a function or a list has of its own accord: an object with such a field is no function with the field added to it. */
const isBuiltInMember = (name: string): boolean => name in Function.prototype || name in Array.prototype

/** The longest text that stands for its `length`. */
const LONGEST = 1000

/** Whether nothing of an argument can be in a value of `type`: no answer has to be read back. */
const isPlain = (type: TsirType): boolean => type.k === "num" || type.k === "str" || type.k === "bool" || type.k === "bigint" || type.k === "void" || (type.k === "option" && isPlain(type.some))

/** How each of `records` and `dictionaries` is handed in where TypeScript lets a caller do so; one with a field that is a member of every function and list
 * stays as it is. `turn` chooses between the kinds. */
export function disguises(records: Iterable<object>, dictionaries: Iterable<object>, result: TsirType, turn: number): readonly DisguisedAs[] {
  const isFirst = turn % 2 === 0
  const asHolder = (of: object): readonly DisguisedAs[] => {
    const names = Object.keys(of)
    // A type with optional fields alone takes a value that has one of them, and no other one.
    return names.length === 0 || Object.getPrototypeOf(of) !== Object.prototype || names.some(isBuiltInMember) ? [] : [{ of, as: isFirst ? "function" : "list" }]
  }
  const ofRecords = [...records].flatMap((of): readonly DisguisedAs[] => {
    const entries = Object.entries(of)
    const [only] = entries
    if (only === undefined || entries.length !== 1 || only[0] !== "length") return asHolder(of)
    // `{ readonly length: number }` is the type of a text and of a list as they are.
    const fits = typeof only[1] === "number" && Number.isInteger(only[1]) && only[1] >= 0 && only[1] <= LONGEST && !Object.is(only[1], -0)
    return fits ? [{ of, as: isFirst && isPlain(result) ? "text" : "list" }] : []
  })
  // A `{}` has the type of a dictionary, and the empty text, which has no key either, is a `{}`.
  const ofDictionaries = [...dictionaries].flatMap((of): readonly DisguisedAs[] => (Object.keys(of).length > 0 ? asHolder(of) : isPlain(result) ? [{ of, as: "text" }] : []))
  return [...ofRecords, ...ofDictionaries]
}

/** The objects that stand under a key `then` in `args`. Node would call one that is a function when an async function gives back what holds it, and the entry
 * `a:then.<name>.<n>` excludes that (EL-COMP-007 §10, T-P6-844). */
export function underThen(args: readonly unknown[]): ReadonlySet<unknown> {
  const found = new Set<unknown>()
  const met = new Set<unknown>()
  const open = [...args]
  while (open.length > 0) {
    const value = open.pop()
    if (value === null || typeof value !== "object" || met.has(value)) continue
    met.add(value)
    if (Object.hasOwn(value, "then")) found.add((value as { readonly then: unknown }).then)
    pushAll(open, value instanceof Map || value instanceof Set ? [...value.values()] : Object.values(value))
  }
  return found
}

/** The dictionaries in `args`, each once: a function and a list with the keys have that type as well. Only the parameter itself is looked at, or what a list holds. */
export function dictionariesIn(args: readonly unknown[], params: readonly TsirType[], types: TypeTable): readonly object[] {
  const found = new Set<object>()
  const open = args.map((arg, i) => [arg, params[i]!] as const)
  for (let next = open.pop(); next !== undefined; next = open.pop()) {
    const [value, type] = next
    if (value === null || typeof value !== "object" || found.has(value)) continue
    const decl = type.k === "ref" ? types.decl(type.decl) : undefined
    if (type.k === "option") open.push([value, type.some])
    else if (decl?.k === "alias") open.push([value, decl.target])
    else if (type.k === "array" && Array.isArray(value)) for (const part of value) open.push([part, type.elem])
    else if (type.k === "map" && type.plain === true) found.add(value)
  }
  return [...found]
}
