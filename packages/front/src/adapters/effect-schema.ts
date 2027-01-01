import { bindingKind, certain, SyntaxKind } from "../tsapi.ts"
import type { CheckerAdapter, Node } from "../tsapi.ts"
import { children, hasModifier, isAssignmentTarget, isFunctionLike, same as sameNode, strip } from "../lower/syntax-shape.ts"
import { memberKey, n, stringLiteral, textOf } from "./effect-syntax.ts"

/* Whether Effect makes the schema that an initializer describes, or throws while the module loads (EL-COMP-011 §6, T-P6-802).
 *
 * The rule is an allow-list: a function of Effect's `Schema` modules that stands in no table below may throw, and so may one whose condition is not seen to hold.
 * What a condition asks is read from the source: a constant of the program is followed to its initializer, and a function of the program to what it gives. The
 * tables are read from `dist/Schema.js` and `dist/SchemaAST.js` of effect 4.0.0-rc.117, and `schema-load.test.ts` runs each entry. */

interface Name {
  readonly module: string
  readonly name: string
}

/** What the recognition by origin says of a node (`effect-types.ts`). */
export interface EffectNames {
  readonly at: (adapter: CheckerAdapter, node: Node) => Name | undefined
  readonly called: (adapter: CheckerAdapter, call: Node) => Name | undefined
}

/** A schema that is made. What is not known is `undefined`, and satisfies no condition. */
interface Made {
  readonly k: "schema"
  readonly kind: "suspend" | "objects" | "arrays" | "union" | "other" | undefined
  /** `optionalKey` and `optional`: no required element follows it in a tuple. */
  readonly optional: boolean
  /** It is made by `optional`, so its type has `undefined`. */
  readonly withUndefined?: boolean
  /** It has an encoding of its own, next to those of its parts. */
  readonly encoded: boolean
  /** Is what it is encoded to optional? */
  readonly wireOptional: boolean
  /** `toEncoded` and `flip` make it anew from its parts, and that is known not to throw. */
  readonly flips: boolean
  /** It can be the key of `Schema.Record`. */
  readonly key?: boolean
  /** A record with this key has no property of a name that is known. */
  readonly pattern?: boolean
  /** Made by `Schema.Record` with such a key. */
  readonly isIndex?: boolean
  /** It can be a part of `Schema.TemplateLiteral`. */
  readonly part?: boolean
  /** It has the property `fields`, `elements` or `members` that says what it is made of: most functions give a schema without one. */
  readonly isWhole?: boolean
  readonly fields?: ReadonlyMap<string, Known | undefined> | undefined
  /** The members of a union, the elements of a tuple. */
  readonly members?: readonly (Known | undefined)[] | undefined
  readonly literal?: string | number | undefined
}

type Scope = ReadonlyMap<Node, Known | undefined>
type Arguments = readonly (Known | undefined)[]

/** What is known of a value without running the program. */
type Known =
  | Made
  | { readonly k: "literal"; readonly value: string | number | bigint | boolean | null }
  /** A value of a type that no number is in. */
  | { readonly k: "noNumber" }
  | { readonly k: "list"; readonly items: Arguments }
  | { readonly k: "object"; readonly entries: ReadonlyMap<string, Known | undefined> }
  | { readonly k: "function"; readonly node: Node; readonly scope: Scope }
  /** A function of Effect, and what it was given when it waits for one value more. */
  | { readonly k: "effect"; readonly name: Name; readonly given?: Arguments }

const THROWS = Symbol("may throw")
type Result = Known | undefined | typeof THROWS

const made = (facts: Partial<Made>): Made => ({ k: "schema", kind: "other", optional: false, encoded: false, wireOptional: false, flips: true, ...facts })
const isMade = (value: Known | undefined): value is Made => value?.k === "schema"
const literalOf = (value: Known | undefined): string | number | bigint | boolean | null | undefined => (value?.k === "literal" ? value.value : undefined)
const isFiniteNumber = (value: Known | undefined): boolean => Number.isFinite(literalOf(value))
/** A literal that `Schema.Literal` takes: any but a number that is not finite. */
const isLiteral = (value: Known | undefined): boolean => value?.k === "noNumber" || (value?.k === "literal" && (typeof value.value !== "number" || Number.isFinite(value.value)))
const itemsOf = (value: Known | undefined): Arguments | undefined => (value?.k === "list" ? value.items : undefined)
const entriesOf = (value: Known | undefined): ReadonlyMap<string, Known | undefined> | undefined => (value?.k === "object" ? value.entries : undefined)
const all = (parts: Arguments | undefined, is: (part: Made) => boolean): boolean => parts !== undefined && parts.every((part) => isMade(part) && is(part))

/** In a tuple no required element follows an optional one. */
const inOrder = (elements: readonly boolean[]): boolean => elements.every((isOptional, i) => isOptional || i === 0 || !elements[i - 1])

// --- the schemas that Effect exports as values ------------------------------

const TEXTS = ["String", "Number", "Finite", "Int", "Natural", "NonEmptyString", "Char", "Trimmed"]
const PARTS = new Set([...TEXTS, "BigInt"])
const KEYS = new Set([...TEXTS, "Symbol"])
/** Those that have an encoding of their own are not told from the others: where it matters, only the names above are known to have none. */
export const constantOf = (name: string): Made => made({ encoded: !PARTS.has(name) && !KEYS.has(name), key: KEYS.has(name), pattern: KEYS.has(name), part: PARTS.has(name) })

// --- the functions ----------------------------------------------------------

interface Rule {
  /** It takes the schema last: `Schema.brand("x")(schema)`, `schema.pipe(Schema.brand("x"))`. Of a method, the schema before the dot is that one. */
  readonly last?: true
  readonly make: (given: Arguments, rest: Arguments, making: Making) => Result
}

const quiet = (...names: readonly string[]): readonly (readonly [string, Rule])[] => names.map((name) => [name, { make: () => undefined }])
const on = (make: (self: Made | undefined, given: Arguments, making: Making) => Result): Rule => ({ last: true, make: (given, [self], making) => make(isMade(self) ? self : undefined, given, making) })
const of = (make: (self: Made | undefined, given: Arguments) => Result): Rule => ({ make: (given) => make(isMade(given[0]) ? given[0] : undefined, given) })
const when = (holds: boolean, value: Known | undefined): Result => (holds ? value : THROWS)

const struct = (fields: ReadonlyMap<string, Known | undefined> | undefined): Made => made({ kind: "objects", isWhole: true, fields, flips: fields !== undefined && all([...fields.values()], (field) => field.flips) })
const union = (members: Arguments | undefined): Made =>
  made({ kind: "union", isWhole: true, members, flips: all(members, (m) => m.flips), key: all(members, (m) => m.key === true && !m.encoded), part: all(members, (m) => m.part === true && !m.encoded) })
const literal = (value: Known | undefined): Made => {
  const text = literalOf(value)
  return made({ key: true, part: true, literal: typeof text === "string" || typeof text === "number" ? text : undefined })
}
const literals = (values: Known | undefined): Result => {
  const items = itemsOf(values)
  return when(items?.every(isLiteral) === true, union(items?.map(literal)))
}
const tuple = (elements: Arguments | undefined, rest: Arguments = []): Result => {
  if (elements === undefined || !all(elements, () => true) || !all(rest, () => true)) return THROWS
  const [schemas, rests] = [elements as readonly Made[], rest as readonly Made[]]
  const holds = (isOptional: (part: Made) => boolean): boolean => inOrder(schemas.map(isOptional)) && (rests.length < 2 || !schemas.some(isOptional)) && !rests.slice(1).some(isOptional)
  const flips = [...schemas, ...rests].every((part) => part.flips) && holds((part) => part.wireOptional)
  return when(holds((part) => part.optional), made({ kind: "arrays", isWhole: true, members: elements, flips }))
}
/** The schema `to`, encoded as `from` is. */
const decoded = (from: Made | undefined, to: Made | undefined): Result =>
  to === undefined ? undefined : { ...to, isWhole: false, encoded: true, wireOptional: from?.wireOptional === true, flips: from?.flips === true && to.flips, key: false, part: false }
const optional = (self: Made | undefined): Made => made({ ...self, isWhole: false, kind: self?.kind, optional: true, wireOptional: true, flips: self?.flips === true, key: false, part: false })
const orUndefined = (self: Made | undefined): Made => made({ kind: "union", optional: true, withUndefined: true, wireOptional: true, flips: self?.flips === true })
/** A schema of values that hold others: it makes no tuple of them before somebody decodes. */
const holding = (given: Arguments): Made => made({ encoded: true, flips: all(given, (part) => part.flips) })
const withDefault = on((self) => when(self?.flips === true, { ...self!, isWhole: false, encoded: true, wireOptional: true, key: false, part: false }))
/** What keeps everything that is known of the schema. */
const same = on((self) => self)
/** The same, without the property that says what the schema is made of. */
const bare = (self: Made | undefined): Made | undefined => (self === undefined ? undefined : { ...self, isWhole: false })
const fieldsOf = (self: Made | undefined): ReadonlyMap<string, Known | undefined> | undefined => (self?.isWhole === true ? self.fields : undefined)
const membersOf = (self: Made | undefined): Arguments | undefined => (self?.isWhole === true ? self.members : undefined)
/** A check is not put on a `suspend`. */
const mayBeChecked = (self: Made | undefined): boolean => self?.kind !== undefined && self.kind !== "suspend"
const checked = on((self) => when(mayBeChecked(self), self))
const refined = on((self) => when(mayBeChecked(self), bare(self)))
const finite: Rule = { make: ([bound]) => when(isFiniteNumber(bound), undefined) }
const nullish = of((self) => union([self, constantOf("Null")]))

const classOf = (fields: Known | undefined, tag?: Known): Result => {
  const isStruct = isMade(fields)
  const own = isStruct ? fieldsOf(fields) : entriesOf(fields)
  if (isStruct && own === undefined) return THROWS
  const withTag = own === undefined || tag === undefined ? own : new Map([["_tag", literal(tag)], ...own])
  return made({ encoded: true, isWhole: true, fields: withTag, flips: isStruct ? fields.flips : all([...(own?.values() ?? [undefined])], (field) => field.flips) })
}
const classRule: Rule = { last: true, make: (_, [fields]) => classOf(fields) }
const taggedClassRule: Rule = { last: true, make: (_, [tag, fields]) => (isLiteral(tag) ? classOf(fields, tag) : THROWS) }

/** The tags of the members of a union, where each is known to have one. A `suspend` among them would be run. */
function tagsOf(self: Known | undefined, key: string): readonly string[] | undefined {
  if (!isMade(self)) return undefined
  if (self.kind === "union") {
    const tags = membersOf(self)?.map((member) => tagsOf(member, key))
    return tags?.every((each) => each !== undefined) === true ? tags.flat() : undefined
  }
  const tag = self.fields?.get(key)
  return isMade(tag) && !tag.optional && tag.literal !== undefined ? [String(tag.literal)] : undefined
}

/** `Schema.encodeKeys({ a: "b" })`: it encodes each field, and no two may have one name. */
function renamed(self: Made | undefined, mapping: Known | undefined): Result {
  const [fields, names] = [fieldsOf(self), entriesOf(mapping)]
  if (fields === undefined || names === undefined || self?.flips !== true) return THROWS
  const keys = [...fields.keys()].map((key) => (names.has(key) ? literalOf(names.get(key)) : key))
  return when(keys.every((key) => typeof key === "string" || typeof key === "number") && new Set(keys.map(String)).size === keys.length, { ...self, isWhole: false, encoded: true })
}

export const SCHEMA_RULES: ReadonlyMap<string, Rule> = new Map([
  // What arranges schemas that are made.
  ["Struct", { make: ([fields]) => struct(entriesOf(fields)) }],
  ["TaggedStruct", { make: ([tag, fields]) => when(isLiteral(tag), struct(entriesOf(fields) === undefined ? undefined : new Map([["_tag", literal(tag)], ...entriesOf(fields)!]))) }],
  ["TaggedUnion", { make: () => made({ kind: "union", flips: false }) }],
  ["fieldsAssign", on((self, [fields]) => when(fieldsOf(self) !== undefined, struct(merged(fieldsOf(self), entriesOf(fields)))))],
  ["Union", { make: ([members]) => union(itemsOf(members)) }],
  ["NullOr", nullish], ["UndefinedOr", nullish], ["NullishOr", nullish],
  ["Array", of((item) => made({ kind: "arrays", flips: item?.flips === true }))],
  ["NonEmptyArray", of((item) => made({ kind: "arrays", flips: item?.flips === true }))],
  ["UniqueArray", of((item) => made({ kind: "arrays", flips: item?.flips === true }))],
  ["Tuple", { make: ([elements]) => tuple(itemsOf(elements)) }],
  ["TupleWithRest", of((self, [, rest]) => when(self?.kind === "arrays" && !self.encoded && itemsOf(rest) !== undefined, undefined) ?? tuple(self?.members, itemsOf(rest)))],
  ["Record", { make: ([key, value]) => record(key, value) }],
  ["StructWithRest", of((self, [, records]) => withRest(self, itemsOf(records)))],
  ["mutable", of((self) => when(self?.kind === "arrays" && !self.encoded, bare(self)))],
  ["suspend", { make: () => made({ kind: "suspend" }) }],
  ["optionalKey", of(optional)], ["optional", of(orUndefined)], ["mutableKey", of(bare)],
  ...quiet("requiredKey", "required", "readonlyKey"),
  ["Opaque", { last: true, make: (_, [self]) => self }],
  // Literals.
  ["Literal", { make: ([value]) => when(isLiteral(value), literal(value)) }],
  ["Literals", { make: ([values]) => literals(values) }],
  ["tag", { make: ([value]) => when(isLiteral(value), literal(value)) }],
  ["tagDefaultOmit", { make: ([value]) => when(isLiteral(value), { ...literal(value), encoded: true, wireOptional: true, key: false, part: false }) }],
  ["Enum", { make: ([values]) => when(entriesOf(values) !== undefined && [...entriesOf(values)!.values()].every(isLiteral), made({})) }],
  ["TemplateLiteral", { make: ([parts]) => when(itemsOf(parts)?.every((part) => isLiteral(part) || (isMade(part) && part.part === true && !part.encoded)) === true, made({ key: true, pattern: true, part: true })) }],
  // What a schema is given on the way.
  ["annotate", same], ["annotateKey", same], ["brand", on(bare)], ["withConstructorDefault", on(bare)],
  ["check", checked], ["refine", refined], ["fromBrand", refined],
  ["decodeTo", on((self, [to]) => decoded(self, isMade(to) ? to : undefined))],
  ["encodeTo", on((self, [to]) => decoded(isMade(to) ? to : undefined, self))],
  ["decode", on((self) => decoded(self, self))],
  ["encode", on((self) => when(self?.flips === true, decoded(self, self) as Made))],
  ["withDecodingDefaultKey", withDefault], ["withDecodingDefault", withDefault],
  ["withDecodingDefaultTypeKey", on((self) => decoded(optional(self), self))], ["withDecodingDefaultType", on((self) => decoded(optional(self), self))],
  ["encodeKeys", on((self, [mapping]) => renamed(self, mapping))],
  ["toTaggedUnion", on((self, [key]) => {
    const tags = typeof literalOf(key) === "string" && self?.kind === "union" ? tagsOf(self, literalOf(key) as string) : undefined
    return when(tags !== undefined && new Set(tags).size === tags.length, self)
  })],
  // The two sides of a schema.
  ["toType", of((self) => (self === undefined ? undefined : { ...self, isWhole: false, encoded: false, wireOptional: self.optional, flips: true, key: false, part: false }))],
  ["toEncoded", of((self) => when(self?.flips === true, made({ kind: self?.encoded === false ? self.kind : undefined, optional: self?.wireOptional === true, wireOptional: self?.wireOptional === true })))],
  ["flip", of((self) => when(self?.flips === true, made({ kind: undefined, encoded: true, optional: self?.wireOptional === true, wireOptional: self?.optional === true })))],
  ["fromJsonString", of((self) => decoded(constantOf("String"), self))],
  // Values of other kinds.
  ["declare", { make: () => constantOf("declare") }], ["instanceOf", { make: () => constantOf("instanceOf") }],
  ["declareConstructor", { last: true, make: (_, [parameters]) => holding(itemsOf(parameters) ?? [undefined]) }],
  ...["Option", "Result", "Redacted", "Chunk", "HashSet", "HashMap", "ReadonlySet", "ReadonlyMap"].map((name): readonly [string, Rule] => [name, { make: (given) => holding(given.filter((part) => part === undefined || isMade(part))) }]),
  ...["OptionFromNullOr", "OptionFromUndefinedOr", "OptionFromNullishOr"].map((name): readonly [string, Rule] => [name, of((self) => holding([self]))]),
  ...["OptionFromOptionalKey", "OptionFromOptional"].map((name): readonly [string, Rule] => [name, of((self) => ({ ...holding([self]), wireOptional: true }))]),
  ["Defect", { make: () => constantOf("Defect") }], ["ErrorInstance", { make: () => constantOf("ErrorInstance") }],
  ["Class", classRule], ["Error", classRule], ["TaggedClass", taggedClassRule], ["TaggedError", taggedClassRule],
  // The checks.
  ...quiet("makeFilter", "makeFilterGroup", "isPattern", "isTrimmed", "isStringFinite", "isStringBigInt", "isStringSymbol", "isUUID", "isGUID", "isULID", "isBase64", "isBase64Url", "isStartsWith", "isEndsWith", "isIncludes",
    "isUppercased", "isLowercased", "isCapitalized", "isUncapitalized", "isFinite", "isInt", "isInt32", "isUint32", "isMinLength", "isMaxLength", "isLengthBetween", "isNonEmpty", "isMinSize", "isMaxSize", "isSizeBetween",
    "isMinProperties", "isMaxProperties", "isPropertiesLengthBetween", "isUnique", "isUniqueKey", "isGreaterThanBigInt", "isGreaterThanOrEqualToBigInt", "isLessThanBigInt", "isLessThanOrEqualToBigInt", "isBetweenBigInt"),
  ["isGreaterThan", finite], ["isGreaterThanOrEqualTo", finite], ["isLessThan", finite], ["isLessThanOrEqualTo", finite],
  ["isBetween", { make: ([bounds]) => when(["minimum", "maximum"].every((bound) => isFiniteNumber(entriesOf(bounds)?.get(bound))), undefined) }],
  ["isMultipleOf", { make: ([divisor]) => when(isFiniteNumber(divisor) && literalOf(divisor) !== 0, undefined) }],
  // The methods.
  ["mapFields", on((self, [f], making) => struct(entriesOf(making.apply(f, [ofEntries(fieldsOf(self))]))))],
  ["mapElements", on((self, [f], making) => tuple(itemsOf(making.apply(f, [listOf(membersOf(self))]))))],
  ["mapMembers", on((self, [f], making) => union(itemsOf(making.apply(f, [listOf(membersOf(self))]))))],
  ["pick", on((_, [values]) => literals(values))],
  ["transform", on((_, [to]) => (itemsOf(to) === undefined ? when(isLiteral(to), undefined) : literals(to) === THROWS ? THROWS : undefined))],
])

/** What makes the two functions of a transformation, a check out of others, and the methods of these. Each keeps what it is given. */
export const KEEPING_RULES: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ["schemaast", new Set(["annotate", "abort", "and"])],
  ["schemagetter", new Set(["Boolean", "BigInt", "Date", "Number", "String", "capitalize", "camelToSnake", "checkEffect", "fail", "forbidden", "omit", "passthrough", "passthroughSubtype", "passthroughSupertype", "required", "snakeToCamel", "succeed", "toLowerCase", "toUpperCase", "transform", "transformEffect", "transformOptional", "transformOptionalEffect", "trim", "uncapitalize", "withDefault"])],
  ["schematransformation", new Set(["capitalize", "passthrough", "passthroughSubtype", "passthroughSupertype", "snakeToCamel", "toLowerCase", "toUpperCase", "transform", "transformEffect", "transformOptional", "trim", "uncapitalize"])],
])

const merged = (a: ReadonlyMap<string, Known | undefined> | undefined, b: ReadonlyMap<string, Known | undefined> | undefined): ReadonlyMap<string, Known | undefined> | undefined =>
  a === undefined || b === undefined ? undefined : new Map([...a, ...b])

function record(key: Known | undefined, value: Known | undefined): Result {
  if (!isMade(key) || !isMade(value)) return THROWS
  const takes = (isOptional: boolean): boolean => !isOptional || value.withUndefined === true
  return when(key.key === true && !key.encoded && takes(value.optional), made({ kind: "objects", flips: value.flips && takes(value.wireOptional), isIndex: key.pattern === true }))
}

/** A record whose key is a literal has a property of that name, which the struct may have too. */
function withRest(self: Made | undefined, records: Arguments | undefined): Result {
  const isPlain = self?.kind === "objects" && !self.encoded && self.fields !== undefined
  return when(isPlain && all(records, (each) => each.isIndex === true && !each.encoded), { ...self!, isWhole: false, flips: self?.flips === true && all(records, (each) => each.flips) })
}

// --- the reading ------------------------------------------------------------

/** The functions of Effect that arrange values, as far as a condition needs what they give. */
const ARRANGED: ReadonlyMap<string, { readonly arity: number; readonly make: (given: Arguments, making: Making) => Known | undefined }> = new Map([
  ["function/identity", { arity: 1, make: ([value]) => value }],
  ["array/map", { arity: 2, make: ([list, f], making) => mapped(itemsOf(list), f, making) }],
  ["array/make", { arity: 0, make: (given) => ({ k: "list", items: given }) }],
  ["array/of", { arity: 1, make: ([value]) => ({ k: "list", items: [value] }) }],
  ["tuple/make", { arity: 0, make: (given) => ({ k: "list", items: given }) }],
  ["tuple/appendElement", { arity: 2, make: ([list, item]) => (itemsOf(list) === undefined ? undefined : { k: "list", items: [...itemsOf(list)!, item] }) }],
  ["tuple/evolve", { arity: 2, make: ([list, by], making) => (itemsOf(list) === undefined || itemsOf(by) === undefined ? undefined : { k: "list", items: itemsOf(list)!.map((item, i) => (i < itemsOf(by)!.length ? making.apply(itemsOf(by)![i], [item]) : item)) }) }],
  ["struct/assign", { arity: 2, make: ([a, b]) => ofEntries(merged(entriesOf(a), entriesOf(b))) }],
  ["struct/evolve", { arity: 2, make: ([a, by], making) => (entriesOf(a) === undefined || entriesOf(by) === undefined ? undefined : ofEntries(new Map([...entriesOf(a)!].map(([key, value]) => [key, entriesOf(by)!.has(key) ? making.apply(entriesOf(by)!.get(key), [value]) : value])))) }],
  ["struct/map", { arity: 2, make: ([a, f], making) => (entriesOf(a) === undefined ? undefined : ofEntries(new Map([...entriesOf(a)!].map(([key, value]) => [key, making.apply(f, [value])])))) }],
  ["struct/pick", { arity: 2, make: ([a, keys]) => chosen(a, keys, true) }],
  ["struct/omit", { arity: 2, make: ([a, keys]) => chosen(a, keys, false) }],
  ["record/keys", { arity: 1, make: ([a]) => (entriesOf(a) === undefined ? undefined : { k: "list", items: [...entriesOf(a)!.keys()].map((value) => ({ k: "literal", value })) }) }],
  ["record/values", { arity: 1, make: ([a]) => (entriesOf(a) === undefined ? undefined : { k: "list", items: [...entriesOf(a)!.values()] }) }],
])
const listOf = (items: Arguments | undefined): Known | undefined => (items === undefined ? undefined : { k: "list", items })
const ofEntries = (entries: ReadonlyMap<string, Known | undefined> | undefined): Known | undefined => (entries === undefined ? undefined : { k: "object", entries })
const mapped = (items: Arguments | undefined, f: Known | undefined, making: Making): Known | undefined => (items === undefined ? undefined : { k: "list", items: items.map((item) => making.apply(f, [item])) })
function chosen(from: Known | undefined, keys: Known | undefined, isPicked: boolean): Known | undefined {
  const names = itemsOf(keys)?.map(literalOf)
  return entriesOf(from) === undefined || names === undefined || names.includes(undefined) ? undefined : ofEntries(new Map([...entriesOf(from)!].filter(([key]) => names.includes(key) === isPicked)))
}

const NOTHING: Scope = new Map()
const held = new WeakMap<CheckerAdapter, Map<Node, { readonly value: Known | undefined; readonly mayThrow: boolean } | undefined>>()

/** Is it not known that Effect makes each schema in this initializer? */
export const mayThrowAtLoad = (adapter: CheckerAdapter, names: EffectNames, initializer: Node): boolean => readInitializer(adapter, names, initializer)?.mayThrow !== false

/** What the initializer of a constant holds, read once. `undefined`: it is being read, so it reads itself. */
function readInitializer(adapter: CheckerAdapter, names: EffectNames, initializer: Node): { readonly value: Known | undefined; readonly mayThrow: boolean } | undefined {
  const known = held.get(adapter) ?? new Map<Node, { readonly value: Known | undefined; readonly mayThrow: boolean } | undefined>()
  held.set(adapter, known)
  if (!known.has(initializer)) {
    known.set(initializer, undefined)
    const making = new Making(adapter, names)
    const value = making.value(initializer, NOTHING)
    known.set(initializer, { value, mayThrow: making.mayThrow })
  }
  return known.get(initializer)
}

/** One reading of an initializer, in the order in which Node runs it. */
class Making {
  mayThrow = false
  private readonly running: Node[] = []
  private readonly adapter: CheckerAdapter
  private readonly names: EffectNames

  constructor(adapter: CheckerAdapter, names: EffectNames) {
    this.adapter = adapter
    this.names = names
  }

  value(node: Node, scope: Scope): Known | undefined {
    return this.read(strip(node), scope) ?? this.typed(strip(node))
  }

  private read(at: Node, scope: Scope): Known | undefined {
    if (at.kind === SyntaxKind.ArrowFunction || at.kind === SyntaxKind.FunctionExpression) return { k: "function", node: at, scope }
    if (isFunctionLike(at)) return undefined
    switch (at.kind) {
      case SyntaxKind.StringLiteral:
      case SyntaxKind.NoSubstitutionTemplateLiteral: {
        const value = stringLiteral(this.adapter, at)
        return value === undefined ? undefined : { k: "literal", value }
      }
      case SyntaxKind.NumericLiteral:
        return { k: "literal", value: Number(textOf(at)) }
      case SyntaxKind.BigIntLiteral:
      case SyntaxKind.TrueKeyword:
      case SyntaxKind.FalseKeyword:
      case SyntaxKind.NullKeyword:
        return { k: "noNumber" }
      case SyntaxKind.PrefixUnaryExpression: {
        const value = literalOf(this.value(n(at)["operand"] as Node, scope))
        return typeof value !== "number" ? undefined : n(at)["operator"] === SyntaxKind.MinusToken ? { k: "literal", value: -value } : n(at)["operator"] === SyntaxKind.PlusToken ? { k: "literal", value } : undefined
      }
      case SyntaxKind.ArrayLiteralExpression:
        return this.list(n(at)["elements"] as readonly Node[], scope)
      case SyntaxKind.ObjectLiteralExpression:
        return this.object(at, scope)
      case SyntaxKind.CallExpression:
        return this.call(at, scope)
      case SyntaxKind.Identifier:
      case SyntaxKind.PropertyAccessExpression:
      case SyntaxKind.ElementAccessExpression:
        return this.named(at, scope)
      default:
        // The parts run too: an arm of a conditional.
        for (const child of children(at)) this.value(child, scope)
        return undefined
    }
  }

  private list(elements: readonly Node[], scope: Scope): Known | undefined {
    let items: (Known | undefined)[] | undefined = []
    for (const element of elements) {
      if (element.kind !== SyntaxKind.SpreadElement) {
        const item = this.value(element, scope)
        items?.push(item)
        continue
      }
      const more = itemsOf(this.value(n(element)["expression"] as Node, scope))
      items = more === undefined ? undefined : items?.concat(more)
    }
    return items === undefined ? undefined : { k: "list", items }
  }

  private object(at: Node, scope: Scope): Known | undefined {
    let entries: Map<string, Known | undefined> | undefined = new Map()
    for (const property of n(at)["properties"] as readonly Node[]) {
      const name = n(property)["name"] as Node | undefined
      if (property.kind === SyntaxKind.SpreadAssignment) {
        const more = entriesOf(this.value(n(property)["expression"] as Node, scope))
        entries = entries === undefined || more === undefined ? undefined : new Map([...entries, ...more])
        continue
      }
      const value = property.kind === SyntaxKind.PropertyAssignment ? this.value(n(property)["initializer"] as Node, scope) : property.kind === SyntaxKind.ShorthandPropertyAssignment ? this.named(name!, scope, true) : undefined
      const key = memberKey(this.adapter, name)
      if (key === undefined) entries = undefined
      else entries?.set(key, value)
    }
    return ofEntries(entries)
  }

  /** A name, or a member of what stands before the dot. */
  private named(at: Node, scope: Scope, isShorthand = false): Known | undefined {
    const effect = isShorthand ? undefined : this.names.at(this.adapter, at)
    // A member of a value that Effect gives, as `.fields` of a schema, is declared there too: the value before the dot is made first.
    if (effect !== undefined && (at.kind === SyntaxKind.Identifier || this.isModule(n(at)["expression"] as Node, effect.module))) return this.ofEffect(at, effect)
    if (at.kind !== SyntaxKind.Identifier) return this.member(at, scope)
    const symbol = certain(() => (isShorthand ? this.adapter.shorthandValueSymbol(at.parent!) : this.adapter.symbolAt(at)))
    const declaration = symbol === undefined ? undefined : certain(() => this.adapter.primaryDeclaration(certain(() => this.adapter.canonicalSymbol(symbol))))
    if (declaration === undefined) return undefined
    if (scope.has(declaration)) return scope.get(declaration)
    if (declaration.kind === SyntaxKind.FunctionDeclaration) return { k: "function", node: declaration, scope: NOTHING }
    if (declaration.kind === SyntaxKind.EnumDeclaration) return this.enumOf(declaration)
    if (declaration.kind === SyntaxKind.ClassDeclaration) {
      const extended = classHeritage(declaration)
      return extended === undefined ? undefined : readInitializer(this.adapter, this.names, extended)?.value
    }
    const initializer = constantInitializer(declaration)
    const value = initializer === undefined ? undefined : readInitializer(this.adapter, this.names, initializer)?.value
    // What an object or a list holds when it is read is what it was made with only where nobody can have written it.
    const held = value?.k === "object" ? [...value.entries.values()] : value?.k === "list" ? value.items : undefined
    if (held === undefined) return value
    // One that holds another could be written below it.
    return held.every((each) => each?.k !== "object" && each?.k !== "list") && isLeftAlone(declaration, (call) => ONLY_READ.has(this.names.called(this.adapter, call)?.module ?? "")) ? value : undefined
  }

  /** The name of the module itself stands before the dot: `Schema.Struct`. */
  private isModule(receiver: Node, module: string): boolean {
    return this.names.at(this.adapter, strip(receiver))?.name.toLowerCase() === module
  }

  private ofEffect(at: Node, name: Name): Known | undefined {
    if (name.module === "schema" && !SCHEMA_RULES.has(name.name)) {
      const type = certain(() => this.adapter.typeAt(at))
      if (type !== undefined && certain(() => this.adapter.callSignatures(type)).length === 0) return constantOf(name.name)
    }
    return { k: "effect", name }
  }

  private member(at: Node, scope: Scope): Known | undefined {
    const from = this.value(n(at)["expression"] as Node, scope)
    const key = at.kind === SyntaxKind.PropertyAccessExpression ? textOf(n(at)["name"] as Node) : stringLiteral(this.adapter, n(at)["argumentExpression"] as Node)
    if (key === undefined) return undefined
    if (from?.k === "object") return from.entries.get(key)
    if (!isMade(from)) return undefined
    return key === "fields" ? ofEntries(fieldsOf(from)) : key === (from.kind === "arrays" ? "elements" : "members") ? listOf(membersOf(from)) : undefined
  }

  private enumOf(declaration: Node): Known | undefined {
    const members = n(declaration)["members"] as readonly Node[]
    return ofEntries(new Map(members.map((member, i) => {
      const initializer = n(member)["initializer"] as Node | undefined
      // A member without a value counts on from the one before it.
      return [memberKey(this.adapter, n(member)["name"] as Node) ?? `[${i}]`, initializer === undefined ? { k: "literal", value: i } : this.value(initializer, NOTHING)]
    })))
  }

  private call(at: Node, scope: Scope): Known | undefined {
    const callee = strip(n(at)["expression"] as Node)
    const name = this.names.called(this.adapter, at)
    if (name === undefined || callee.kind === SyntaxKind.CallExpression) return this.apply(this.value(callee, scope), this.given(at, scope))
    const receiver = callee.kind === SyntaxKind.Identifier ? undefined : (n(callee)["expression"] as Node)
    const isMethod = receiver !== undefined && !this.isModule(receiver, name.module)
    const self = isMethod ? this.value(receiver, scope) : undefined
    const given = this.given(at, scope)
    if (name.name === "pipe" && (name.module === "pipeable" || name.module === "function")) return (isMethod ? given : given.slice(1)).reduce<Known | undefined>((value, f) => this.apply(f, [value]), isMethod ? self : given[0])
    const result = this.run(name, given)
    return isMethod && result?.k === "effect" && result.given !== undefined ? this.apply(result, [self]) : result
  }

  private given(call: Node, scope: Scope): Arguments {
    return (n(call)["arguments"] as readonly Node[]).map((argument) => (argument.kind === SyntaxKind.SpreadElement ? this.spread(argument, scope) : this.value(argument, scope)))
  }

  private spread(argument: Node, scope: Scope): undefined {
    this.value(n(argument)["expression"] as Node, scope)
    return undefined
  }

  /** A function of Effect with what it is given. */
  private run(name: Name, given: Arguments): Known | undefined {
    if (name.module.startsWith("schema")) {
      const rule = name.module === "schema" ? SCHEMA_RULES.get(name.name) : undefined
      if (rule !== undefined) return rule.last === true ? { k: "effect", name, given } : this.judged(rule.make(given, [], this))
      if (KEEPING_RULES.get(name.module)?.has(name.name) !== true) this.mayThrow = true
      return undefined
    }
    if (name.module === "function" && (name.name === "flow" || name.name === "constant")) return { k: "effect", name, given }
    const arranged = ARRANGED.get(`${name.module}/${name.name}`)
    if (arranged !== undefined && given.length < arranged.arity) return { k: "effect", name, given }
    const result = arranged?.make(given, this)
    // What else the function does with a function it is given is not known.
    if (result === undefined) for (const value of given) this.handedOut(value)
    return result
  }

  /** What a function gives. */
  apply(f: Known | undefined, given: Arguments): Known | undefined {
    if (f?.k === "function") return this.body(f.node, f.scope, given)
    if (f?.k !== "effect") return undefined
    if (f.given === undefined) return this.run(f.name, given)
    if (f.name.module === "schema") return this.judged(SCHEMA_RULES.get(f.name.name)!.make(f.given, given, this))
    if (f.name.name === "constant") return f.given[0]
    if (f.name.name === "flow") return f.given.slice(1).reduce((value, each) => this.apply(each, [value]), this.apply(f.given[0], given))
    return this.run(f.name, [...given, ...f.given])
  }

  private judged(result: Result): Known | undefined {
    if (result !== THROWS) return result
    this.mayThrow = true
    return undefined
  }

  private body(declared: Node, scope: Scope, given: Arguments): Known | undefined {
    if (this.running.includes(declared)) {
      this.mayThrow = true
      return undefined
    }
    const { parameters, body } = n(declared) as unknown as { readonly parameters: readonly Node[]; readonly body?: Node }
    const gives = body?.kind === SyntaxKind.Block ? returned(body) : body
    if (gives === undefined) return undefined
    this.running.push(declared)
    const value = this.value(gives, new Map([...scope, ...parameters.map((parameter, i) => [parameter, given[i]] as const)]))
    this.running.pop()
    return value
  }

  /** A function that may be called with anything. */
  private handedOut(value: Known | undefined): void {
    if (value?.k === "function" || value?.k === "effect") this.apply(value, [])
    else for (const part of itemsOf(value) ?? entriesOf(value)?.values() ?? []) this.handedOut(part)
  }

  /** What the type alone says of a value that the source does not show: the parameter of a function that somebody else calls. */
  private typed(node: Node): Known | undefined {
    const type = certain(() => this.adapter.typeAt(node))
    if (type === undefined) return undefined
    const hasNoNumber = certain(() => this.adapter.unionParts(type)).every((part) => (["stringLike", "booleanLike", "bigintLike", "null"] as const).some((fact) => this.adapter.typeFacts(part).has(fact)))
    return hasNoNumber ? { k: "noNumber" } : undefined
  }
}

/** The modules of Effect whose functions write no object or list that they are given. `pipe` may hand it to a function of the program. */
const ONLY_READ: ReadonlySet<string> = new Set(["schema", "struct", "tuple", "record", "array"])

/** Can nobody write the object or the list that the constant holds? Each use of its name in the file only reads a member of it, or hands it to Effect; a method of it
 * counts as a write. Other files are not looked at: what is exported has to be written `as const`, so that a write there needs a cast. */
function isLeftAlone(declaration: Node, isOfEffect: (call: Node) => boolean): boolean {
  const name = n(declaration)["name"] as Node
  const given = n(declaration)["initializer"] as Node
  const isConstant = given.kind === SyntaxKind.AsExpression && textOf(n(n(given)["type"] as Node)["typeName"] as Node | undefined) === "const"
  if (hasModifier(declaration.parent!.parent!, SyntaxKind.ExportKeyword) && !isConstant) return false
  const onlyReads = (use: Node): boolean => {
    let at = use
    let parent = at.parent!
    while (parent.kind === SyntaxKind.ParenthesizedExpression || parent.kind === SyntaxKind.AsExpression || parent.kind === SyntaxKind.SatisfiesExpression || parent.kind === SyntaxKind.NonNullExpression) [at, parent] = [parent, parent.parent!]
    switch (parent.kind) {
      case SyntaxKind.SpreadElement:
      case SyntaxKind.SpreadAssignment:
      case SyntaxKind.TypeQuery:
        return true
      case SyntaxKind.PropertyAccessExpression:
      case SyntaxKind.ElementAccessExpression: {
        if (isAssignmentTarget(parent)) return false
        const isCallee = parent.parent?.kind === SyntaxKind.CallExpression && sameNode(n(parent.parent)["expression"] as Node, parent)
        return parent.parent?.kind !== SyntaxKind.DeleteExpression && !isCallee
      }
      case SyntaxKind.CallExpression:
        return isOfEffect(parent) || /^Object\.(?:keys|values|entries|freeze)$/.test(calleeText(parent))
      default:
        return false
    }
  }
  const text = textOf(name)
  const isFine = (at: Node): boolean => (at.kind === SyntaxKind.Identifier && textOf(at) === text && !sameNode(at, name) && !isMemberName(at) ? onlyReads(at) : children(at).every(isFine))
  return isFine(declaration.getSourceFile() as Node)
}

/** The name of a member, `x.fields` or `{ fields: 1 }`, is no use of a constant. */
function isMemberName(at: Node): boolean {
  const parent = at.parent
  return parent !== undefined && parent.kind !== SyntaxKind.ShorthandPropertyAssignment && parent.kind !== SyntaxKind.ExportSpecifier && sameNode(n(parent)["name"] as Node | undefined, at)
}

const calleeText = (call: Node): string => {
  const callee = strip(n(call)["expression"] as Node)
  return callee.kind === SyntaxKind.PropertyAccessExpression ? `${textOf(n(callee)["expression"] as Node)}.${textOf(n(callee)["name"] as Node)}` : ""
}

/** The one value that a block gives: its first statement is the `return`. */
function returned(block: Node): Node | undefined {
  const [first] = n(block)["statements"] as readonly Node[]
  return first?.kind === SyntaxKind.ReturnStatement ? (n(first)["expression"] as Node | undefined) : undefined
}

/** What `class A extends …` is made from. */
export function classHeritage(declaration: Node): Node | undefined {
  const clause = (n(declaration)["heritageClauses"] as readonly Node[] | undefined)?.find((each) => n(each)["token"] === SyntaxKind.ExtendsKeyword)
  const [first] = (clause === undefined ? [] : n(clause)["types"]) as readonly Node[]
  return first === undefined ? undefined : (n(first)["expression"] as Node)
}

/** The initializer of `const name = …`. */
export const constantInitializer = (declaration: Node): Node | undefined =>
  declaration.kind === SyntaxKind.VariableDeclaration && (n(declaration)["name"] as Node).kind === SyntaxKind.Identifier && bindingKind(declaration.parent) === "const" ? (n(declaration)["initializer"] as Node | undefined) : undefined
