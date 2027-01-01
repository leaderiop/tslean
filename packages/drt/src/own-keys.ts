import { isUnknownType, pushAll } from "@ts-lean/tsir"
import type { TsirType, TypeTable } from "@ts-lean/tsir"

/* T-P6-839: own keys that a caller's value can have and a request cannot say. A list of Node may have more keys than its elements (`"a".match(/a/)`
 * has `index`, `input` and `groups`), and an object a key that `Object.keys` does not give. The model holds neither. */

/** Keys that one object of a call gets in the worker, since no copy keeps a hidden key. The copy of a message keeps which object it is. */
export interface HiddenKeys {
  readonly of: object
  readonly names: readonly string[]
  readonly value: unknown
}

/** A value of `type` for a hidden key; `undefined`: none is known without an encoding of the type. */
function valueOf(type: TsirType): unknown {
  if (isUnknownType(type)) return 2
  switch (type.k) {
    case "num": return 2
    case "str": return "hidden"
    case "bool": return true
    case "lit": return typeof type.value === "object" ? undefined : type.value
    case "option": return valueOf(type.some)
    default: return undefined
  }
}

/** Can a value of one of `params` hold a plain object with any string as a key, where {@link holders} looks for one? */
export function holdsOpenObject(params: readonly TsirType[], types: TypeTable): boolean {
  const open = [...params]
  const met = new Set<string>()
  for (let type = open.pop(); type !== undefined; type = open.pop()) {
    if (isUnknownType(type) || (type.k === "map" && type.plain === true)) return true
    if (type.k === "option") open.push(type.some)
    else if (type.k === "array" || type.k === "set") open.push(type.elem)
    else if (type.k === "tuple") pushAll(open, type.elems)
    else if (type.k === "map") open.push(type.value)
    else if (type.k === "ref" && !met.has(type.decl)) {
      met.add(type.decl)
      const decl = types.decl(type.decl)
      if (decl?.k === "alias") open.push(decl.target)
      else if (decl?.k === "record") pushAll(open, decl.fields.map((field) => field.type))
    }
  }
  return false
}

/** The lists in `args`, and the plain objects with any string as a key, each once. A record is none: its type says which keys it has (a:realm.6). What
 * an untagged or a tagged union holds is not looked at. */
function holders(args: readonly unknown[], params: readonly TsirType[], types: TypeTable): { readonly lists: ReadonlySet<unknown[]>; readonly objects: ReadonlyMap<object, unknown> } {
  const lists = new Set<unknown[]>()
  const objects = new Map<object, unknown>()
  const open: (readonly [unknown, TsirType])[] = args.map((arg, i) => [arg, params[i]!])
  const met = new Set<unknown>()
  for (let next = open.pop(); next !== undefined; next = open.pop()) {
    const [value, type] = next
    if (value === null || typeof value !== "object" || met.has(value)) continue
    if (type.k === "option") {
      open.push([value, type.some])
      continue
    }
    const decl = type.k === "ref" ? types.decl(type.decl) : undefined
    if (decl?.k === "alias") {
      open.push([value, decl.target])
      continue
    }
    met.add(value)
    if (Array.isArray(value)) {
      if (type.k !== "array" && type.k !== "tuple" && !isUnknownType(type)) continue
      lists.add(value)
      value.forEach((part, i) => open.push([part, type.k === "array" ? type.elem : type.k === "tuple" ? type.elems[i]! : type]))
    } else if (isUnknownType(type) || (type.k === "map" && type.plain === true)) {
      const inner = type.k === "map" ? type.value : type
      objects.set(value, valueOf(inner))
      for (const part of Object.values(value)) open.push([part, inner])
    } else if (type.k === "map" && value instanceof Map) for (const part of value.values()) open.push([part, type.value])
    else if (type.k === "set" && value instanceof Set) for (const part of value) open.push([part, type.elem])
    else if (decl?.k === "record") for (const field of decl.fields) open.push([(value as Record<string, unknown>)[field.name], field.type])
  }
  return { lists, objects }
}

/** Gives every list in `args` the further own keys of a match, and says whether there is one. */
export function giveListKeys(args: readonly unknown[], params: readonly TsirType[], types: TypeTable): boolean {
  const { lists } = holders(args, params, types)
  for (const list of lists) Object.assign(list, { index: 0, input: "", groups: undefined })
  return lists.size > 0
}

/** The hidden keys that the objects in `args` get: every text that the module writes or the call is given, where the object has no such key. */
export function hiddenKeys(args: readonly unknown[], params: readonly TsirType[], types: TypeTable, names: readonly string[]): readonly HiddenKeys[] {
  const all = new Set([...names, ...args.filter((arg) => typeof arg === "string")])
  // It names the prototype, which is another question.
  all.delete("__proto__")
  return [...holders(args, params, types).objects].flatMap(([of, value]) => {
    const free = [...all].filter((name) => !Object.hasOwn(of, name))
    return value === undefined || free.length === 0 ? [] : [{ of, names: free, value }]
  })
}
