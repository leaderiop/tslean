import type { TypeTable } from "./decls.ts"
import { isDateMember, type TsirType } from "./schema.ts"

/* T-P6-678: the TSIR says `num` for `1 | 2` and `str` for a template type, since each value of them is a number or a text. That is right for a claim
 * about all values, and too wide for a value that a tool makes up: no caller can pass `NaN` for `1 | 2`. The front end keeps what the TSIR drops, by its
 * place in the program, and whoever makes a value up asks here. */

export type Hole = "string" | "number" | "bigint"

/** What a type has, where the TSIR has a wider one. */
export type DeclaredLeaf =
  /** These values and no other. */
  | { readonly k: "values"; readonly values: readonly (string | number | boolean)[] }
  /** A template type: `texts[0]`, a hole, `texts[1]`, … */
  | { readonly k: "text"; readonly texts: readonly string[]; readonly holes: readonly Hole[] }
  /** Narrower, and nobody can say here which values it has. */
  | { readonly k: "unread"; readonly why: string }
  /** The TSIR has one type for several here, and these are what some of them have: `{ n: 1 | 2 }` beside `{ n: number }`. */
  | { readonly k: "several"; readonly of: readonly DeclaredLeaf[] }

/** By {@link valuePlaceKey}. A place that is not there has every value of its TSIR type. */
export type DeclaredValues = ReadonlyMap<string, DeclaredLeaf>

/** A place: a declaration and the way to a type in it. The way of a function starts with the number of the parameter, that of a record with the name of a
 * field, that of a union by `typeof` with the number of the member. `[]` is an element, `key` and `value` are those of a map, and an option adds nothing. */
export interface ValuePlace {
  readonly owner: string
  readonly path: readonly (string | number)[]
}

export const valuePlaceKey = ({ owner, path }: ValuePlace): string => JSON.stringify([owner, ...path])

const inside = ({ owner, path }: ValuePlace, ...more: readonly (string | number)[]): ValuePlace => ({ owner, path: path.concat(more) })

/** The types directly in `type`, with their places; none for a reference, whose declaration has places of its own. */
export function typesInside(type: TsirType, place: ValuePlace): readonly (readonly [TsirType, ValuePlace])[] {
  switch (type.k) {
    case "option":
      return [[type.some, place]]
    case "array":
    case "set":
      return [[type.elem, inside(place, "[]")]]
    case "tuple":
      return type.elems.map((elem, i) => [elem, inside(place, i)] as const)
    case "map":
      return [[type.key, inside(place, "key")], [type.value, inside(place, "value")]]
    case "lib":
      return type.args.map((arg, i) => [arg, inside(place, i)] as const)
    default:
      return []
  }
}

/** Whether TypeScript takes the text for the hole of a template type (`isValidTypeForTemplateLiteralPlaceholder` of its checker). */
function fills(text: string, hole: Hole): boolean {
  if (hole === "string") return true
  return hole === "number" ? text !== "" && Number.isFinite(Number(text)) : /^-?(0|[1-9]\d*|0[xX][\dA-Fa-f]+|0[bB][01]+|0[oO][0-7]+)$/.test(text)
}

/** As the checker reads it: each text between two holes at the first place where it is, and one character for a hole that no text ends. */
function isOfTemplate(value: string, texts: readonly string[], holes: readonly Hole[]): boolean {
  const last = texts.at(-1)!
  const end = value.length - last.length
  let at = texts[0]!.length
  if (at > end || !value.startsWith(texts[0]!) || !value.endsWith(last)) return false
  for (const [i, hole] of holes.slice(0, -1).entries()) {
    const text = texts[i + 1]!
    const next = text === "" ? at + 1 : value.slice(0, end).indexOf(text, at)
    if (next < at || next > end || !fills(value.slice(at, next), hole)) return false
    at = next + text.length
  }
  return fills(value.slice(at, end), holes.at(-1)!)
}

/** Whether the type has the value; undefined where nobody can say. */
function has(leaf: DeclaredLeaf, value: unknown): boolean | undefined {
  if (leaf.k === "unread") return undefined
  if (leaf.k === "several") return leaf.of.every((one) => has(one, value) === true) ? true : undefined
  if (leaf.k === "values") return leaf.values.some((one) => one === value)
  return typeof value === "string" && isOfTemplate(value, leaf.texts, leaf.holes)
}

const numberOf = (value: unknown): number => {
  const number = typeof value === "string" ? value.length : Number(typeof value === "symbol" ? 0 : value)
  return Number.isFinite(number) ? Math.abs(Math.trunc(number)) : 0
}

/** A value of the type for one that it does not have, the same one for the same value. */
function madeOf(leaf: DeclaredLeaf, value: unknown): unknown {
  if (leaf.k === "values") return leaf.values[numberOf(value) % leaf.values.length]
  if (leaf.k === "unread") return value
  if (leaf.k === "several") return leaf.of.map((one) => madeOf(one, value)).find((made) => has(leaf, made) === true) ?? value
  const written = (text: string): string => leaf.texts.reduce((made, part, i) => `${made}${leaf.holes[i - 1] === "string" ? text : String(numberOf(value))}${part}`)
  return [String(value), "a"].map(written).find((made) => has(leaf, made) === true) ?? value
}

const kindOf = (type: TsirType, types: TypeTable): string => {
  const resolved = types.resolve(type)
  if (resolved.k === "decl") return resolved.decl.k === "enum" ? "string" : "object"
  if (resolved.k === "unresolved") return "object"
  const { ty } = resolved
  if (ty.k === "array" || ty.k === "tuple") return "list"
  if (isDateMember(ty)) return "date"
  if (ty.k === "lit") return typeof ty.value
  return ({ num: "number", str: "string", bool: "boolean", bigint: "bigint", undef: "undefined", void: "undefined" } as Readonly<Record<string, string>>)[ty.k] ?? "object"
}

type Visit = (leaf: DeclaredLeaf, value: unknown, at: string) => unknown

/** `value` with each part at a place of `declared` as `visit` gives it. What has no such part stays the same object. */
function mapped(declared: DeclaredValues, types: TypeTable, visit: Visit): (value: unknown, type: TsirType, place: ValuePlace, at: string) => unknown {
  const walk = (value: unknown, type: TsirType, place: ValuePlace, at: string): unknown => {
    if (type.k === "option") return value === undefined || value === null ? value : walk(value, type.some, place, at)
    const leaf = declared.get(valuePlaceKey(place))
    if (leaf !== undefined) return visit(leaf, value, at)
    const each = (items: readonly unknown[], one: (item: unknown, i: number) => unknown): readonly unknown[] | undefined => {
      const made = items.map(one)
      return made.some((item, i) => !Object.is(item, items[i])) ? made : undefined
    }
    const fields = (id: string): unknown => {
      const record = types.decl(id)
      if (record?.k !== "record" || value === null || typeof value !== "object") return value
      const held = value as Readonly<Record<string, unknown>>
      const own = record.fields.filter((field) => Object.hasOwn(held, field.name))
      const made = each(own.map((field) => held[field.name]), (item, i) => (item === undefined && own[i]!.optional ? item : walk(item, own[i]!.type, { owner: id, path: [own[i]!.name] }, `${at}.${own[i]!.name}`)))
      return made === undefined ? value : { ...held, ...Object.fromEntries(own.map((field, i) => [field.name, made[i]])) }
    }
    switch (type.k) {
      case "array":
      case "tuple":
        if (!Array.isArray(value)) return value
        return each(value, (item, i) => {
          const elem = type.k === "array" ? type.elem : type.elems[i]
          return elem === undefined ? item : walk(item, elem, inside(place, type.k === "array" ? "[]" : i), `${at}[${i}]`)
        }) ?? value
      case "set": {
        const made = value instanceof Set ? each([...value], (item) => walk(item, type.elem, inside(place, "[]"), `an element of ${at}`)) : undefined
        return made === undefined ? value : new Set(made)
      }
      case "map": {
        const entry = ([key, item]: readonly [unknown, unknown]): readonly [unknown, unknown] => [walk(key, type.key, inside(place, "key"), `a key of ${at}`), walk(item, type.value, inside(place, "value"), `${at}[${JSON.stringify(key) ?? String(key)}]`)]
        const entries = value instanceof Map ? [...value] : value !== null && typeof value === "object" ? Object.entries(value) : []
        const made = entries.map(entry)
        if (made.every(([key, item], i) => Object.is(key, entries[i]![0]) && Object.is(item, entries[i]![1]))) return value
        return value instanceof Map ? new Map(made) : Object.fromEntries(made as readonly (readonly [string, unknown])[])
      }
      case "ref": {
        const decl = types.decl(type.decl)
        if (decl?.k === "alias") return walk(value, decl.target, { owner: decl.id, path: [] }, at)
        if (decl?.k === "record") return fields(decl.id)
        if (decl?.k === "union") {
          const variant = decl.variants.find(({ tag }) => tag === (value as Readonly<Record<string, unknown>> | null)?.[decl.tagField])
          return variant === undefined ? value : fields(variant.record)
        }
        if (decl?.k === "typeofUnion") {
          const kind = Array.isArray(value) ? "list" : typeof value
          const members = decl.members.map((member, i) => [member, i] as const).filter(([member]) => kindOf(member, types) === kind)
          return members.length === 1 ? walk(value, members[0]![0], { owner: decl.id, path: [members[0]![1]] }, at) : value
        }
        return value
      }
      default:
        return value
    }
  }
  return walk
}

const unreadOf = (leaf: DeclaredLeaf): string =>
  leaf.k === "unread" ? leaf.why : leaf.k === "several" ? (leaf.of.flatMap((one) => (one.k === "unread" ? [one.why] : []))[0] ?? "the TSIR has one type for several here, and not all of them have the value") : ""

export interface Misfit {
  /** Where, as `n`, `r.n`, `xs[0]`. */
  readonly at: string
  readonly value: unknown
  /** Nobody can say whether the type has the value, and why. */
  readonly unread?: string
}

/** The first part of `value` that its declared type does not have, or of which nobody can say it. `name`: what the value is called. */
export function misfitOf(value: unknown, type: TsirType, place: ValuePlace, name: string, declared: DeclaredValues, types: TypeTable): Misfit | undefined {
  if (declared.size === 0) return undefined
  let found: Misfit | undefined
  mapped(declared, types, (leaf, part, at) => {
    const answer = has(leaf, part)
    // A value that is certainly wrong says more than one of which nothing is known.
    if (answer !== true && (found === undefined || (found.unread !== undefined && answer === false))) found = { at, value: part, ...(answer === false ? {} : { unread: unreadOf(leaf) }) }
    return part
  })(value, type, place, name)
  return found
}

/** `value` with a value of the declared type for each part that is none. A part for which nobody can say one stays. */
export function fitted(value: unknown, type: TsirType, place: ValuePlace, declared: DeclaredValues, types: TypeTable): unknown {
  if (declared.size === 0) return value
  return mapped(declared, types, (leaf, part) => (has(leaf, part) === true ? part : madeOf(leaf, part)))(value, type, place, "")
}
