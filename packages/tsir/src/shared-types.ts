import { createHash } from "node:crypto"
import type { TsirModule, TsirType, TsirTypeDecl, TypeId } from "./schema.ts"

/* Types written once (T-P6-382, EL-COMP-005 §3).
 *
 * A tuple, a function type and a library type have no declaration, and a type that mentions one of them twice holds it twice: `type A0 =
 * readonly [A1, A1]`, `type A1 = readonly [A2, A2]`, … is a tree of 2^n nodes. In memory it is n objects, since the front end
 * maps a type once and each mention is the same object. So a program in memory shares its types, and a program that is WRITTEN
 * names them: `closeSharedTypes` puts an `alias` declaration in the module for each type that `writtenOf` finds large and
 * repeating, and `openSharedTypes` turns the references back into the one object. Every text of a program is made from the closed
 * form (`toCanonicalJson`), and every decoded program is open: no pass of any package meets one of these aliases.
 *
 * A walk over types in memory must therefore not visit an object once for each path that leads to it. */

/** How large the text of a type is, its named parts counted as one node, and whether it repeats a part. */
export interface Written {
  readonly nodes: number
  /** The keys of the parts that have parts of their own, itself included. */
  readonly parts: ReadonlySet<string>
  readonly repeats: boolean
}

/** From how many written nodes on a type that repeats a part has a name. A smaller one keeps its text: the largest that repeats a part
 * in the programs of the repository has 9, and what is written at one place stays below this times the number of its parts. */
export const SHARED_TYPE_MIN = 16

const NO_PARTS: ReadonlySet<string> = new Set()
/** A type without parts, and a named one: a declaration, or a type that {@link isShared}. */
export const ONE_NODE: Written = { nodes: 1, parts: NO_PARTS, repeats: false }

/** The type with this `key` (what is the same type has the same key) and these parts, which have at least one. */
export function writtenOf(key: string, inner: readonly Written[]): Written {
  const parts = new Set<string>()
  let nodes = 1
  let repeats = false
  for (const part of inner) {
    nodes += part.nodes
    repeats ||= part.repeats
    for (const own of part.parts) {
      repeats ||= parts.has(own)
      parts.add(own)
    }
  }
  parts.add(key)
  return { nodes, parts, repeats }
}

/** Is a type with a text like this written once, under a name? Decided by the type alone, never by how often a module mentions it, so
 * that the text of a declaration does not depend on another one. */
export const isShared = ({ nodes, repeats }: Written): boolean => repeats && nodes >= SHARED_TYPE_MIN

/** A named type counts as one node, and as a part that can be repeated. */
export const namedOnce = (key: string): Written => ({ ...ONE_NODE, parts: new Set([key]) })

type Shareable = Extract<TsirType, { readonly k: "tuple" | "fn" | "lib" }>

/** Is it a type that can double, a tuple, a function or a library type with several arguments (`Effect<A, E>`)? The others hold one type of any depth,
 * so they grow by one node a level: the key of a map is a string, a number or a boolean (TSL-E113). No expression,
 * statement or declaration has this form, and a type holds only types: a walk that looks for one of those, or for a span, has nothing to do below it. */
export const isShareable = (value: Readonly<Record<string, unknown>>): boolean =>
  (value["k"] === "tuple" && Array.isArray(value["elems"])) || (value["k"] === "fn" && Array.isArray(value["params"]) && "throws" in value) ||
  (value["k"] === "lib" && "model" in value && Array.isArray(value["args"]) && value["args"].length > 1)

/** {@link isShareable} of a type: a walk over types that keeps its answers keeps those of these. */
export const canDouble = (type: TsirType): type is Shareable => isShareable(type as unknown as Readonly<Record<string, unknown>>)

/** The types in `type`, one level down: none for a type without parts, and for a reference. */
export const partsOfType = (type: TsirType): readonly TsirType[] => (typeParts(type as unknown as Readonly<Record<string, unknown>>) ?? []) as readonly TsirType[]

/** The parts of a type that are types; `undefined` for a type without parts and for what is no type. */
function typeParts(value: Readonly<Record<string, unknown>>): readonly unknown[] | undefined {
  switch (value["k"]) {
    case "tuple": return isShareable(value) ? (value["elems"] as readonly unknown[]) : undefined
    case "fn": return isShareable(value) ? [...(value["params"] as readonly unknown[]), value["result"], ...(value["throws"] === null ? [] : [value["throws"]])] : undefined
    case "array": case "set": return "elem" in value ? [value["elem"]] : undefined
    case "option": return "some" in value ? [value["some"]] : undefined
    case "map": return "key" in value && "value" in value ? [value["key"], value["value"]] : undefined
    case "lib": return "model" in value && Array.isArray(value["args"]) ? value["args"] : undefined
    default: return undefined
  }
}

interface KeyOf {
  readonly key: string
  readonly written: Written
  /** Of a type that is written once: its name, and what identifies it. */
  readonly name?: string
  readonly identity?: string
}

const digestOf = (key: string): string => createHash("sha256").update(key).digest("hex")
/** The digits of a digest that a name has. Two contents with these digits in common are found in a minute, so a name is never the proof that
 * two things are one: who takes a name that is there compares the contents. Equal whole digests are. */
const NAMED_DIGITS = 12

/** The name of what is identified by its content: `base`, `-` and a digest of `key`. No TypeScript identifier has a `-`, so no name of the
 * user is one. The digest is a function of the key alone: never a counter, never the order in which types are met. */
export const structuralName = (base: string, key: string): string =>
  `${base}-${digestOf(key).slice(0, NAMED_DIGITS)}`
const BASE_NAMES = { tuple: "Tuple", fn: "Function", lib: "Library" } as const satisfies Record<Shareable["k"], string>
const SHARED_NAME = new RegExp(`^(?:${Object.values(BASE_NAMES).join("|")})-[0-9a-f]{${NAMED_DIGITS}}$`)

/** The keys of JSON values, each type that has parts asked once. */
class Keys {
  readonly #known = new WeakMap<object, KeyOf>()
  readonly #left: string | undefined

  /** `left`: a property that is left out of the keys. */
  constructor(left?: string) {
    this.#left = left
  }

  of(value: unknown): KeyOf {
    if (typeof value !== "object" || value === null) return { key: JSON.stringify(value), written: ONE_NODE }
    return this.#known.get(value) ?? this.#read(value)
  }

  #read(value: object): KeyOf {
    if (Array.isArray(value)) return { key: `[${value.map((item) => this.of(item).key).join(",")}]`, written: ONE_NODE }
    const object = value as Readonly<Record<string, unknown>>
    const entries = Object.entries(object)
      .filter(([name, field]) => field !== undefined && name !== this.#left)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    const key = `{${entries.map(([name, field]) => `${JSON.stringify(name)}:${this.of(field).key}`).join(",")}}`
    const parts = typeParts(object)
    if (parts === undefined || parts.length === 0) return { key, written: ONE_NODE }
    const written = writtenOf(key, parts.map((part) => this.of(part).written))
    const known = isShareable(object) && isShared(written) ? sharedKey(BASE_NAMES[object["k"] as Shareable["k"]], key) : { key, written }
    this.#known.set(value, known)
    return known
  }
}

/** The key of a type that is written once holds the whole digest of its content, its name the first digits. */
function sharedKey(base: string, content: string): KeyOf {
  const identity = `${base}-${digestOf(content)}`
  const key = JSON.stringify({ shared: identity })
  return { key, written: namedOnce(key), name: identity.slice(0, base.length + 1 + NAMED_DIGITS), identity }
}

const KEYS = new Keys()
const KEYS_WITHOUT_READONLY = new Keys("readonly")

/** Canonical rendering: object keys sorted, so the text never depends on the insertion order of a property (never a plain
 * `JSON.stringify`). A type that is written once stands in it by its digest, so the text of a type is never exponential. */
export const canonicalJson = (value: unknown): string => KEYS.of(value).key

/** Equal for two types that are the same type; with `ignoreReadonly` also when only a `readonly` tells them apart. */
export const typeKey = (type: TsirType, ignoreReadonly = false): string => (ignoreReadonly ? KEYS_WITHOUT_READONLY : KEYS).of(type).key

/** The name `type` is written once under; `undefined` when it is written where it is mentioned. Two types can have one name
 * ({@link sharedTypeIdentity}). */
export const sharedTypeName = (type: TsirType): string | undefined => KEYS.of(type).name

/** A text only this type has, of a type that is written once: its name with all digits of the digest. */
export const sharedTypeIdentity = (type: TsirType): string | undefined => KEYS.of(type).identity

/** A value rebuilt from its parts, each object once; the value itself where nothing changed. */
function rebuilt(value: unknown, known: Map<object, unknown>, change: (object: Readonly<Record<string, unknown>>, again: (part: unknown) => unknown) => unknown): unknown {
  const again = (part: unknown): unknown => {
    if (typeof part !== "object" || part === null) return part
    if (known.has(part)) return known.get(part)
    const made = Array.isArray(part) ? list(part) : change(part as Readonly<Record<string, unknown>>, again)
    known.set(part, made)
    return made
  }
  const list = (items: readonly unknown[]): readonly unknown[] => {
    const made = items.map(again)
    return made.every((item, i) => item === items[i]) ? items : made
  }
  return again(value)
}

function withParts(object: Readonly<Record<string, unknown>>, again: (part: unknown) => unknown): Readonly<Record<string, unknown>> {
  const made = Object.entries(object).map(([name, part]) => [name, again(part)] as const)
  return made.every(([name, part]) => part === object[name]) ? object : Object.fromEntries(made)
}

/** `module` as it is written: each type that {@link isShared} is a reference to an `alias` declaration of the module, once for the module.
 * The declarations come last, in the order they are met, and have the span of the first declaration in the source that mentions
 * them. A module that is written so already is opened first: its declarations are of the types, not of what is written of them.
 * Throws when two types of the module have one name: they would be one type from there on. The front end refuses such a program before
 * (TSL-E108). */
export function closeSharedTypes(written: TsirModule): TsirModule {
  const module = openSharedTypes(written)
  const aliases = new Map<TypeId, Extract<TsirTypeDecl, { readonly k: "alias" }>>()
  const identities = new Map<TypeId, string | undefined>()
  const closed = rebuilt(module, new Map(), (object, again) => {
    const made = withParts(object, again)
    const name = isShareable(object) ? sharedTypeName(object as unknown as Shareable) : undefined
    if (name === undefined) return made
    const id: TypeId = `t:${module.path}#${name}`
    const identity = sharedTypeIdentity(object as unknown as Shareable)
    if (identities.has(id) && identities.get(id) !== identity) throw new Error(`ts-lean/tsir: TSL-E108: ${id}: two different types have the same identity digest`)
    identities.set(id, identity)
    aliases.set(id, { k: "alias", id, name, target: made as unknown as TsirType })
    return { k: "ref", decl: id }
  }) as TsirModule
  if (aliases.size === 0) return module
  const spans = firstMentions([...closed.types, ...closed.functions, ...closed.constants], aliases)
  return { ...closed, types: [...closed.types, ...[...aliases.values()].map((alias) => ({ ...alias, ...spans.get(alias.id) }))] }
}

/** For each of `aliases`, the span of the first of `declarations` in the source whose text leads to it. */
function firstMentions(declarations: readonly { readonly span?: TsirTypeDecl["span"] }[], aliases: ReadonlyMap<TypeId, Extract<TsirTypeDecl, { readonly k: "alias" }>>): ReadonlyMap<TypeId, Pick<TsirTypeDecl, "span">> {
  const found = new Map<TypeId, Pick<TsirTypeDecl, "span">>()
  const placed = declarations.flatMap(({ span, ...rest }) => (span === undefined ? [] : [{ span, rest }]))
  for (const { span, rest } of placed.sort((a, b) => a.span.start - b.span.start || a.span.end - b.span.end)) {
    const seen = new Set<object>()
    const visit = (value: unknown): void => {
      if (typeof value !== "object" || value === null || seen.has(value)) return
      seen.add(value)
      const { k, decl } = value as { readonly k?: unknown; readonly decl?: unknown }
      const alias = k === "ref" ? aliases.get(decl as TypeId) : undefined
      if (alias !== undefined && !found.has(alias.id)) {
        found.set(alias.id, { span })
        visit(alias.target)
      }
      for (const part of Object.values(value)) visit(part)
    }
    visit(rest)
  }
  return found
}

/** `module` as it is in memory: {@link closeSharedTypes} undone. Each reference to a type written once is the type, one object for all of
 * them. The module itself when it has none. Throws for a document in which such a type holds itself, which is no type, or is declared
 * twice, which leaves open which one is meant. */
export function openSharedTypes(module: TsirModule): TsirModule {
  const aliases = new Map(module.types.flatMap((decl) => (decl.k === "alias" && SHARED_NAME.test(decl.name) ? [[decl.id as string, decl] as const] : [])))
  if (aliases.size === 0) return module
  const twice = [...aliases.keys()].find((id) => module.types.filter((decl) => decl.id === id).length > 1)
  if (twice !== undefined) throw new Error(`ts-lean/tsir: type ${twice} in ${module.path} is declared twice`)
  const targets = new Map<string, unknown>()
  return rebuilt({ ...module, types: module.types.filter((decl) => !aliases.has(decl.id)) }, new Map(), (object, again) => {
    const alias = object["k"] === "ref" ? aliases.get(object["decl"] as string) : undefined
    if (alias === undefined) return withParts(object, again)
    if (!targets.has(alias.id)) {
      targets.set(alias.id, undefined)
      targets.set(alias.id, again(alias.target))
    }
    const target = targets.get(alias.id)
    if (target === undefined) throw new Error(`ts-lean/tsir: type ${alias.id} in ${module.path} holds itself`)
    return target
  }) as TsirModule
}

/** What a walk has met: a `Set` that takes objects. */
export interface Met {
  has(value: object): boolean
  add(value: object): unknown
}

/** Was `value` met before by the walk that keeps `met`? Only a type that can double is remembered: every other object is on few paths. */
export function metAgain(value: object, met: Met): boolean {
  if (!isShareable(value as Readonly<Record<string, unknown>>)) return false
  if (met.has(value)) return true
  met.add(value)
  return false
}

/** The first object below `value`, itself included, that `test` accepts, parents before their parts and those in key order. A type that
 * several paths lead to is asked about once: the first answer stands for all. Arrays are looked through. */
export function findNode(value: unknown, test: (node: Readonly<Record<string, unknown>>) => boolean, met: Met = new Set()): Readonly<Record<string, unknown>> | undefined {
  if (typeof value !== "object" || value === null) return undefined
  if (!Array.isArray(value)) {
    if (metAgain(value, met)) return undefined
    const node = value as Readonly<Record<string, unknown>>
    if (test(node)) return node
  }
  for (const part of Array.isArray(value) ? value : Object.values(value)) {
    if (typeof part !== "object" || part === null) continue
    const found = findNode(part, test, met)
    if (found !== undefined) return found
  }
  return undefined
}

/** Calls `visit` for each object {@link findNode} goes through. */
export function forEachNode(value: unknown, visit: (node: Readonly<Record<string, unknown>>) => void): void {
  findNode(value, (node) => {
    visit(node)
    return false
  })
}

/** Calls `visit` for each object in `value` once, in no order that a caller may count on: what waits stands in a list and not on the stack,
 * so a body of any depth ends. Spans are left out. */
export function eachNodeOnce(value: unknown, visit: (node: Readonly<Record<string, unknown>>) => void): void {
  const met = new Set<unknown>([value])
  // A set is walked with what is added to it on the way.
  for (const held of met) {
    if (typeof held !== "object" || held === null) continue
    if (!Array.isArray(held)) visit(held as Readonly<Record<string, unknown>>)
    for (const [key, part] of Object.entries(held)) if (key !== "span" && typeof part === "object") met.add(part)
  }
}

/** Does a string in `value`, or in a list of strings in it, hold `text`? In {@link canonicalJson} the parts of a type that is written once
 * cannot be read. */
export const mentionsText = (value: unknown, text: string): boolean =>
  findNode(value, (object) => Object.values(object).flat().some((field) => typeof field === "string" && field.includes(text))) !== undefined

/** Does `test` hold for `type` or for a type in it (an element, a component, a key or a value, a parameter, a result or a thrown type, a
 * library type argument)? References are not followed. */
export const someType = (type: TsirType, test: (type: TsirType) => boolean, met: Met = new Set()): boolean =>
  !metAgain(type, met) && (test(type) || partsOfType(type).some((part) => someType(part, test, met)))
