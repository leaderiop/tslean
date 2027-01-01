import { builtinRow } from "@ts-lean/tsir/builtins"
import { bindingKind, certain, SyntaxKind } from "../tsapi.ts"
import type { CheckerAdapter, Node, SymbolRef, TypeFact } from "../tsapi.ts"
import { children, hasModifier, isAssignmentTarget, isFunctionLike, same as sameNode, strip } from "../lower/syntax-shape.ts"
import { memberKey, n, stringLiteral, textOf } from "./effect-syntax.ts"

/* Whether Effect makes the schema that an initializer describes, or throws while the module loads (EL-COMP-011 §6, T-P6-802).
 *
 * The rule is an allow-list: a function of Effect's `Schema` modules that stands in no table below may throw, and so may one whose condition is not seen to hold.
 * What a condition asks is read from the source: a constant of the program is followed to its initializer, and a function of the program to what it gives. The
 * tables are read from `dist/Schema.js` and `dist/SchemaAST.js` of effect 4.0.0-rc.117, and `schema-load.test.ts` runs each entry.
 * Effect 4.1.2 was compared with it: where one of the two refuses more, its condition is the one below. */

interface Name {
  readonly module: string
  readonly name: string
}

/** What the recognition by origin says of a node (`effect-types.ts`). */
export interface EffectNames {
  readonly at: (adapter: CheckerAdapter, node: Node) => Name | undefined
  readonly called: (adapter: CheckerAdapter, call: Node) => Name | undefined
  readonly isSchema: (adapter: CheckerAdapter, node: Node) => boolean
  /** The type of this call is one that Effect declares, and no schema: an effect, an option, a brand. */
  readonly givesOther: (adapter: CheckerAdapter, call: Node) => boolean
}

/** A schema that is made, and what is known of it. */
interface Made {
  readonly k: "schema"
  readonly shape: "suspend" | "objects" | "arrays" | "union" | "other" | undefined
  /** `optionalKey` and `optional`: no required element follows it in a tuple. */
  readonly optional: boolean
  /** It has an encoding of its own, next to those of its parts. */
  readonly encoded: boolean
  /** Is what it is encoded to optional, or not known? */
  readonly wireOptional: boolean
  /** `toEncoded` and `flip` make it anew from its parts, and that is known not to throw. */
  readonly flips: boolean
  /** It can be the key of `Schema.Record`. */
  readonly key?: boolean
  /** All its values are literals: a record with this key has a property for each. */
  readonly isLiterals?: boolean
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

/** What is known of a value without running the program. Of a value that is not known, `undefined`, and of one that is known to be something else, no part is asked:
 * where a rule needs a schema, a list or an object and is not given one, Effect may throw (T-P6-810). */
type Known =
  | Made
  /** What Effect gave: a schema of which nothing else is known, or a check, an effect, a transformation. */
  | { readonly k: "given"; readonly isSchema: boolean }
  | { readonly k: "literal"; readonly value: string | number | bigint | boolean | null }
  /** A value of a type that no number is in. */
  | { readonly k: "noNumber" }
  /** A number that is not known, a value of a type that is no object, or none: a member or an argument that is not there. */
  | { readonly k: "primitive" }
  | { readonly k: "list"; readonly items: Arguments }
  | { readonly k: "object"; readonly entries: ReadonlyMap<string, Known | undefined> }
  | { readonly k: "function"; readonly node: Node; readonly scope: Scope }
  /** A function of Effect, and what it was given when it waits for one value more. */
  | { readonly k: "effect"; readonly name: Name; readonly given?: Arguments }

const NO_NUMBER: Known = { k: "noNumber" }
const NOTHING: Known = { k: "primitive" }
/** A schema of which nothing else is known. */
const SOME_SCHEMA: Known = { k: "given", isSchema: true }
/** A check, an effect, or another value of Effect that is no schema. */
const SOME_VALUE: Known = { k: "given", isSchema: false }
const THROWS = Symbol("may throw")
type Result = Known | undefined | typeof THROWS

const made = (facts: Partial<Made>): Made => ({ k: "schema", shape: "other", optional: false, encoded: false, wireOptional: false, flips: true, ...facts })
const isMade = (value: Known | undefined): value is Made => value?.k === "schema"
const isSchema = (value: Known | undefined): boolean => isMade(value) || (value?.k === "given" && value.isSchema)
const isOther = (value: Known | undefined): boolean => value?.k === "given" && !value.isSchema
const literalOf = (value: Known | undefined): string | number | bigint | boolean | null | undefined => (value?.k === "literal" ? value.value : undefined)
const isFiniteNumber = (value: Known | undefined): boolean => Number.isFinite(literalOf(value))
/** A literal that `Schema.Literal` takes: any but a number that is not finite. */
const isLiteral = (value: Known | undefined): boolean => value?.k === "noNumber" || (value?.k === "literal" && (typeof value.value !== "number" || Number.isFinite(value.value)))
const itemsOf = (value: Known | undefined): Arguments | undefined => (value?.k === "list" ? value.items : undefined)
const isHolder = (value: Known | undefined): boolean => value?.k === "object" || value?.k === "list"
const entriesOf = (value: Known | undefined): ReadonlyMap<string, Known | undefined> | undefined => (value?.k === "object" ? value.entries : undefined)
const all = (parts: Arguments | undefined, is: (part: Made) => boolean): boolean => parts !== undefined && parts.every((part) => isMade(part) && is(part))

/** What an operator makes of two numbers or two texts. */
function computed(a: ReturnType<typeof literalOf>, operator: SyntaxKind, b: ReturnType<typeof literalOf>): Known | undefined {
  if (typeof a === "string" && typeof b === "string") return operator === SyntaxKind.PlusToken ? { k: "literal", value: a + b } : undefined
  if (typeof a !== "number" || typeof b !== "number") return undefined
  switch (operator) {
    case SyntaxKind.PlusToken:
      return { k: "literal", value: a + b }
    case SyntaxKind.MinusToken:
      return { k: "literal", value: a - b }
    case SyntaxKind.AsteriskToken:
      return { k: "literal", value: a * b }
    case SyntaxKind.SlashToken:
      return { k: "literal", value: a / b }
    case SyntaxKind.AsteriskAsteriskToken:
      return { k: "literal", value: a ** b }
    default:
      return undefined
  }
}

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

/** The checks: what each gives is none of a schema. */
const quiet = (...names: readonly string[]): readonly (readonly [string, Rule])[] => names.map((name) => [name, { make: () => SOME_VALUE }])
/** The schema that is asked for has to be one. `self` is `undefined` where nothing else is known of it, and so is then what the rule gives. */
const from = (self: Known | undefined, make: (self: Made | undefined) => Result): Result => (isSchema(self) ? (make(isMade(self) ? self : undefined) ?? SOME_SCHEMA) : THROWS)
const on = (make: (self: Made | undefined, given: Arguments, making: Making) => Result): Rule => ({ last: true, make: (given, [self], making) => from(self, (known) => make(known, given, making)) })
const of = (make: (self: Made | undefined, given: Arguments) => Result): Rule => ({ make: (given) => from(given[0], (known) => make(known, given)) })
/** The fields of a struct, each a schema. */
const fieldsIn = (fields: Known | undefined, then: (fields: ReadonlyMap<string, Known | undefined>) => Result): Result => {
  const entries = entriesOf(fields)
  return entries !== undefined && [...entries.values()].every(isSchema) ? then(entries) : THROWS
}
const schemasIn = (list: Known | undefined, then: (schemas: Arguments) => Result): Result => {
  const items = itemsOf(list)
  return items?.every(isSchema) === true ? then(items) : THROWS
}
const when = (holds: boolean, value: Known | undefined): Result => (holds ? value : THROWS)

const struct = (fields: ReadonlyMap<string, Known | undefined> | undefined): Made => made({ shape: "objects", isWhole: true, fields, flips: fields !== undefined && all([...fields.values()], (field) => field.flips) })
const union = (members: Arguments | undefined): Made =>
  made({ shape: "union", isWhole: true, members, flips: all(members, (m) => m.flips), key: all(members, (m) => m.key === true), part: all(members, (m) => m.part === true), isLiterals: all(members, (m) => m.isLiterals === true) })
const literal = (value: Known | undefined): Made => {
  const text = literalOf(value)
  return made({ key: true, part: true, isLiterals: true, literal: typeof text === "string" || typeof text === "number" ? text : undefined })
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
  return when(holds((part) => part.optional), made({ shape: "arrays", isWhole: true, members: elements, flips }))
}
/** The schema `to`, encoded as `from` is. */
const decoded = (from: Made | undefined, to: Made | undefined): Result =>
  to === undefined ? undefined : { ...to, isWhole: false, encoded: true, wireOptional: from?.wireOptional !== false, flips: from?.flips === true && to.flips, key: false, part: false }
const optional = (self: Made | undefined): Made => made({ ...self, isWhole: false, shape: self?.shape, optional: true, wireOptional: true, flips: self?.flips === true, key: false, part: false })
const orUndefined = (self: Made | undefined): Made => made({ shape: "union", optional: true, wireOptional: true, flips: self?.flips === true })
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
const mayBeChecked = (self: Made | undefined): boolean => self?.shape !== undefined && self.shape !== "suspend"
const checked = on((self, checks) => when(mayBeChecked(self) && checks.every(isOther), self))
const refined = on((self) => when(mayBeChecked(self), bare(self)))
const finite: Rule = { make: ([bound]) => when(isFiniteNumber(bound), SOME_VALUE) }
const bothFinite: Rule = { make: ([minimum, maximum]) => when(isFiniteNumber(minimum) && isFiniteNumber(maximum), SOME_VALUE) }
const nullish = of((self) => union([self, constantOf("Null")]))

const classOf = (fields: Known | undefined, tag?: Known): Result => {
  const isStruct = isMade(fields)
  const own = isStruct ? fieldsOf(fields) : entriesOf(fields)
  if (own === undefined || ![...own.values()].every(isSchema)) return THROWS
  const withTag = own === undefined || tag === undefined ? own : new Map([["_tag", literal(tag)], ...own])
  return made({ encoded: true, isWhole: true, fields: withTag, flips: isStruct ? fields.flips : all([...(own?.values() ?? [undefined])], (field) => field.flips) })
}
const classRule: Rule = { last: true, make: (_, [fields]) => classOf(fields) }
const taggedClassRule: Rule = { last: true, make: (_, [tag, fields]) => (isLiteral(tag) ? classOf(fields, tag) : THROWS) }

/** The tags of the members of a union, where each is known to have one. A `suspend` among them would be run. */
function tagsOf(self: Known | undefined, key: string): readonly string[] | undefined {
  if (!isMade(self)) return undefined
  if (self.shape === "union") {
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
  ["Struct", { make: ([fields]) => fieldsIn(fields, struct) }],
  ["TaggedStruct", { make: ([tag, fields]) => fieldsIn(fields, (own) => when(isLiteral(tag), struct(new Map([["_tag", literal(tag)], ...own])))) }],
  ["TaggedUnion", { make: ([cases]) => when([...(entriesOf(cases)?.values() ?? [undefined])].every((each) => fieldsIn(each, () => SOME_VALUE) !== THROWS), made({ shape: "union", flips: false })) }],
  ["fieldsAssign", on((self, [fields]) => fieldsIn(fields, (own) => when(fieldsOf(self) !== undefined, struct(merged(fieldsOf(self), own)))))],
  ["Union", { make: ([members]) => schemasIn(members, union) }],
  ["NullOr", nullish], ["UndefinedOr", nullish], ["NullishOr", nullish],
  ["Array", of((item) => made({ shape: "arrays", flips: item?.flips === true }))],
  ["NonEmptyArray", of((item) => made({ shape: "arrays", flips: item?.flips === true }))],
  ["UniqueArray", of((item) => made({ shape: "arrays", flips: item?.flips === true }))],
  ["Tuple", { make: ([elements]) => tuple(itemsOf(elements)) }],
  ["TupleWithRest", of((self, [, rest]) => when(self?.shape === "arrays" && !self.encoded && itemsOf(rest) !== undefined, undefined) ?? tuple(self?.members, itemsOf(rest)))],
  ["Record", { make: ([key, value]) => record(key, value) }],
  ["StructWithRest", of((self, [, records]) => withRest(self, itemsOf(records)))],
  ["mutable", of((self) => when(self?.shape === "arrays" && !self.encoded, bare(self)))],
  ["suspend", { make: () => made({ shape: "suspend" }) }],
  ["optionalKey", of(optional)], ["optional", of(orUndefined)], ["mutableKey", of(bare)],
  ...["requiredKey", "required", "readonlyKey"].map((name): readonly [string, Rule] => [name, of(() => undefined)]),
  ["Opaque", on((self) => self)],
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
  ["decodeTo", on((self, [to]) => from(to, (known) => decoded(self, known)))],
  ["encodeTo", on((self, [to]) => from(to, (known) => decoded(known, self)))],
  ["decode", on((self) => decoded(self, self))],
  ["encode", on((self) => when(self?.flips === true, decoded(self, self) as Made))],
  ["withDecodingDefaultKey", withDefault], ["withDecodingDefault", withDefault],
  ["withDecodingDefaultTypeKey", on((self) => decoded(optional(self), self))], ["withDecodingDefaultType", on((self) => decoded(optional(self), self))],
  ["encodeKeys", on((self, [mapping]) => renamed(self, mapping))],
  ["toTaggedUnion", on((self, [key]) => {
    const tags = typeof literalOf(key) === "string" && self?.shape === "union" ? tagsOf(self, literalOf(key) as string) : undefined
    return when(tags !== undefined && new Set(tags).size === tags.length, self)
  })],
  // The two sides of a schema.
  ["toType", of((self) => (self === undefined ? undefined : { ...self, isWhole: false, encoded: false, wireOptional: self.optional, flips: true, key: false, part: false }))],
  ["toEncoded", of((self) => when(self?.flips === true, made({ shape: self?.encoded === false ? self.shape : undefined, optional: self?.wireOptional === true, wireOptional: self?.wireOptional === true })))],
  ["flip", of((self) => when(self?.flips === true, made({ shape: undefined, encoded: true, optional: self?.wireOptional === true, wireOptional: self?.optional === true })))],
  ["fromJsonString", of((self) => decoded(constantOf("String"), self))],
  // Values of other kinds.
  ["declare", { make: () => constantOf("declare") }], ["instanceOf", { make: () => constantOf("instanceOf") }],
  ["declareConstructor", { last: true, make: (_, [parameters]) => schemasIn(parameters, holding) }],
  ...["Option", "Result", "Redacted", "Chunk", "HashSet", "HashMap", "ReadonlySet", "ReadonlyMap"].map((name): readonly [string, Rule] => [name, of((_, given) => {
    // Options may follow.
    const parts = given.filter((part, i) => i === 0 || !isHolder(part))
    return when(parts.every(isSchema), holding(parts))
  })]),
  ...["OptionFromNullOr", "OptionFromUndefinedOr", "OptionFromNullishOr"].map((name): readonly [string, Rule] => [name, of((self) => holding([self]))]),
  ...["OptionFromOptionalKey", "OptionFromOptional"].map((name): readonly [string, Rule] => [name, of((self) => ({ ...holding([self]), wireOptional: true }))]),
  ["Defect", { make: () => constantOf("Defect") }], ["ErrorInstance", { make: () => constantOf("ErrorInstance") }],
  ["Class", classRule], ["Error", classRule], ["TaggedClass", taggedClassRule], ["TaggedError", taggedClassRule],
  // The checks.
  ...quiet("makeFilter", "makeFilterGroup", "isPattern", "isTrimmed", "isStringFinite", "isStringBigInt", "isStringSymbol", "isUUID", "isGUID", "isULID", "isBase64", "isBase64Url", "isStartsWith", "isEndsWith", "isIncludes",
    "isUppercased", "isLowercased", "isCapitalized", "isUncapitalized", "isFinite", "isInt", "isInt32", "isUint32", "isNonEmpty", "isUnique", "isUniqueKey", "isGreaterThanBigInt", "isGreaterThanOrEqualToBigInt", "isLessThanBigInt", "isLessThanOrEqualToBigInt", "isBetweenBigInt"),
  // rc.117 takes any number as a length and 4.1.2 only a finite one (T-P6-806).
  ...["isMinLength", "isMaxLength", "isMinSize", "isMaxSize", "isMinProperties", "isMaxProperties"].map((name): readonly [string, Rule] => [name, finite]),
  ...["isLengthBetween", "isSizeBetween", "isPropertiesLengthBetween"].map((name): readonly [string, Rule] => [name, bothFinite]),
  ["isGreaterThan", finite], ["isGreaterThanOrEqualTo", finite], ["isLessThan", finite], ["isLessThanOrEqualTo", finite],
  ["isBetween", { make: ([bounds]) => when(["minimum", "maximum"].every((bound) => isFiniteNumber(entriesOf(bounds)?.get(bound))), SOME_VALUE) }],
  ["isMultipleOf", { make: ([divisor]) => when(isFiniteNumber(divisor) && literalOf(divisor) !== 0, SOME_VALUE) }],
  // The methods.
  ["mapFields", on((self, [f], making) => fieldsIn(making.apply(f, [ofEntries(fieldsOf(self))]), struct))],
  ["mapElements", on((self, [f], making) => tuple(itemsOf(making.apply(f, [listOf(membersOf(self))]))))],
  ["mapMembers", on((self, [f], making) => schemasIn(making.apply(f, [listOf(membersOf(self))]), union))],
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

/** The literals of a key are known, and none stands there twice. */
function areDistinct(key: Made): boolean {
  const literalsOf = (from: Made): readonly Made["literal"][] => (from.shape === "union" ? (from.members ?? [undefined]).flatMap((each) => (isMade(each) ? literalsOf(each) : [undefined])) : [from.literal])
  const given = literalsOf(key)
  return given.length < 2 || (!given.includes(undefined) && new Set(given).size === given.length)
}

/** A record with a property for each literal takes any value. Any other key takes nothing that is optional, or is encoded to what is. */
function record(key: Known | undefined, value: Known | undefined): Result {
  if (!isMade(key) || !isMade(value)) return THROWS
  const isTaken = key.isLiterals === true ? areDistinct(key) : !value.optional && !value.wireOptional
  return when(key.key === true && !key.encoded && isTaken, made({ shape: "objects", flips: value.flips, isIndex: key.pattern === true }))
}

/** A record whose key is a literal has a property of that name, which the struct may have too. */
function withRest(self: Made | undefined, records: Arguments | undefined): Result {
  const isPlain = self?.shape === "objects" && !self.encoded && self.fields !== undefined
  return when(isPlain && all(records, (each) => each.isIndex === true && !each.encoded), { ...self!, isWhole: false, flips: self?.flips === true && all(records, (each) => each.flips) })
}

// --- the reading ------------------------------------------------------------

interface Arranging {
  readonly arity: number
  readonly make: (given: Arguments, making: Making) => Result
}

/** A function of a text whose type is the text that it gives, or that throws for some texts: `gives` says what it gives for one that is known, where the type is right
 * and both releases agree (T-P6-806). */
const ofText = (gives: (text: string) => string | undefined): Arranging => ({
  arity: 1,
  make: ([given]) => {
    const text = literalOf(given)
    const value = typeof text === "string" ? gives(text) : undefined
    return value === undefined ? THROWS : { k: "literal", value }
  },
})
/** TypeScript and Node each have a table of the letters. They differ for letters that are new in Unicode, and the releases for a first letter of two code units. */
const inLatin = (change: (text: string) => string) => (text: string): string | undefined => (/^[\0-\u017f]*$/.test(text) ? change(text) : undefined)
/** Only the first letter is changed: all of them copy the rest. */
const firstInLatin = (change: (letter: string) => string) => (text: string): string | undefined => (/^[^\0-\u017f]/.test(text) ? undefined : change(text.slice(0, 1)) + text.slice(1))
/** The type of `trim` takes these four away, and the function every white space. */
const trimmed = (text: string): string | undefined => {
  const typed = text.replace(/^[ \n\t\r]+|[ \n\t\r]+$/g, "")
  return typed === text.trim() ? typed : undefined
}
/** rc.117 reads the letter after each underscore, and throws where there is none. */
const camel = (text: string): string | undefined => {
  let out = text.slice(0, 1)
  for (let i = 1; i < text.length; i++) {
    const isAfter = text[i] === "_"
    if (isAfter && ++i === text.length) return undefined
    out += isAfter ? text[i]!.toUpperCase() : text[i]!
  }
  return out
}

/** These throw for no text, but their type may be wrong. */
const TYPED_TEXTS: ReadonlySet<string> = new Set(["capitalize", "uncapitalize", "toUpperCase", "toLowerCase", "trim"].map((name) => `string/${name}`))

/** The longest list that `Array.range` is taken to make. */
const LONGEST = 1_000_000

/** The functions of Effect that arrange values, as far as a condition needs what they give. */
const ARRANGED: ReadonlyMap<string, Arranging> = new Map([
  ["string/capitalize", ofText(firstInLatin((letter) => letter.toUpperCase()))],
  ["string/uncapitalize", ofText(firstInLatin((letter) => letter.toLowerCase()))],
  ["string/toUpperCase", ofText(inLatin((text) => text.toUpperCase()))],
  ["string/toLowerCase", ofText(inLatin((text) => text.toLowerCase()))],
  ["string/trim", ofText(trimmed)],
  ["string/snakeToCamel", ofText(camel)],
  ["array/range", {
    arity: 2,
    make: ([start, end]) => {
      const [from, to] = [literalOf(start), literalOf(end)]
      return when(typeof from === "number" && typeof to === "number" && to - from < LONGEST, SOME_VALUE)
    },
  }],
  ["function/identity", { arity: 1, make: ([value]) => value }],
  ["array/map", { arity: 2, make: ([list, f], making) => ofList(list, (items) => mapped(items, f, making)) }],
  ["array/make", { arity: 0, make: (given) => ({ k: "list", items: given }) }],
  ["array/of", { arity: 1, make: ([value]) => ({ k: "list", items: [value] }) }],
  ["array/append", { arity: 2, make: ([list, item]) => ofList(list, (items) => [...items, item]) }],
  ["array/prepend", { arity: 2, make: ([list, item]) => ofList(list, (items) => [item, ...items]) }],
  ["array/appendAll", { arity: 2, make: ([list, more]) => ofList(list, (items) => ofList(more, (others) => [...items, ...others])) }],
  ["array/prependAll", { arity: 2, make: ([list, more]) => ofList(list, (items) => ofList(more, (others) => [...others, ...items])) }],
  ["array/reverse", { arity: 1, make: ([list]) => ofList(list, (items) => [...items].reverse()) }],
  ["tuple/make", { arity: 0, make: (given) => ({ k: "list", items: given }) }],
  ["tuple/appendElement", { arity: 2, make: ([list, item]) => ofList(list, (items) => [...items, item]) }],
  ["tuple/appendElements", { arity: 2, make: ([list, more]) => ofList(list, (items) => ofList(more, (others) => [...items, ...others])) }],
  ["tuple/evolve", { arity: 2, make: ([list, by], making) => ofList(list, (items) => ofList(by, (changes) => items.map((item, i) => (i < changes.length ? making.apply(changes[i], [item]) : item)))) }],
  ["struct/assign", { arity: 2, make: ([a, b]) => ofObject(a, (own) => ofObject(b, (more) => new Map([...own, ...more]))) }],
  ["struct/evolve", { arity: 2, make: ([a, by], making) => ofObject(a, (own) => ofObject(by, (changes) => new Map([...own].map(([key, value]) => [key, changes.has(key) ? making.apply(changes.get(key), [value]) : value])))) }],
  ["struct/map", { arity: 2, make: ([a, f], making) => ofObject(a, (own) => new Map([...own].map(([key, value]) => [key, making.apply(f, [value])]))) }],
  ["struct/pick", { arity: 2, make: ([a, keys]) => chosen(a, keys, true) }],
  ["struct/omit", { arity: 2, make: ([a, keys]) => chosen(a, keys, false) }],
  ["struct/keys", { arity: 1, make: ([a]) => keysOf(a) }],
  ["record/keys", { arity: 1, make: ([a]) => keysOf(a) }],
  ["record/values", { arity: 1, make: ([a]) => (entriesOf(a) === undefined ? THROWS : { k: "list", items: [...entriesOf(a)!.values()] }) }],
  ["record/map", { arity: 2, make: ([a, f], making) => ofObject(a, (own) => new Map([...own].map(([key, value]) => [key, making.apply(f, [value, { k: "literal", value: key }])]))) }],
])
const isResult = (value: Arguments | ReadonlyMap<string, Known | undefined> | Result): value is Result => value === THROWS || value === undefined || "k" in value
/** What a function makes of a list, or of an object, that it has to be given. */
const ofList = (list: Known | undefined, make: (items: Arguments) => Arguments | Result): Result => {
  const items = itemsOf(list)
  const result = items === undefined ? THROWS : make(items)
  return isResult(result) ? result : { k: "list", items: result }
}
const ofObject = (from: Known | undefined, make: (entries: ReadonlyMap<string, Known | undefined>) => ReadonlyMap<string, Known | undefined> | Result): Result => {
  const entries = entriesOf(from)
  const result = entries === undefined ? THROWS : make(entries)
  return isResult(result) ? result : { k: "object", entries: result }
}
const keysOf = (a: Known | undefined): Result => (entriesOf(a) === undefined ? THROWS : { k: "list", items: [...entriesOf(a)!.keys()].map((value) => ({ k: "literal", value })) })
const listOf = (items: Arguments | undefined): Known | undefined => (items === undefined ? undefined : { k: "list", items })
const ofEntries = (entries: ReadonlyMap<string, Known | undefined> | undefined): Known | undefined => (entries === undefined ? undefined : { k: "object", entries })
const mapped = (items: Arguments, f: Known | undefined, making: Making): Arguments => items.map((item, value) => making.apply(f, [item, { k: "literal", value }]))
function chosen(from: Known | undefined, keys: Known | undefined, isPicked: boolean): Result {
  const names = itemsOf(keys)?.map(literalOf)
  return names === undefined || names.includes(undefined) ? THROWS : ofObject(from, (entries) => new Map([...entries].filter(([key]) => names.includes(key) === isPicked)))
}

/** What the initializer of a constant holds. */
interface Read {
  readonly value: Known | undefined
  /** Why it is not known that each schema is made. */
  readonly doubt?: string | undefined
}
const held = new WeakMap<CheckerAdapter, Map<Node, Read | undefined>>()

const READS_ITSELF = "its initializer reads itself"

/** Why it is not known that Effect makes each schema in this initializer. A doubt about a constant that it reads is that constant's own: its row says so. */
export const doubtAtLoad = (adapter: CheckerAdapter, names: EffectNames, initializer: Node): string | undefined => (readInitializer(adapter, names, initializer) ?? { doubt: READS_ITSELF }).doubt

/** What the initializer of a constant holds, read once. `undefined`: it is being read, so it reads itself. */
function readInitializer(adapter: CheckerAdapter, names: EffectNames, initializer: Node): Read | undefined {
  const known = held.get(adapter) ?? new Map<Node, Read | undefined>()
  held.set(adapter, known)
  if (!known.has(initializer)) {
    known.set(initializer, undefined)
    const making = new Making(adapter, names)
    const value = making.value(initializer, new Map())
    known.set(initializer, { value, doubt: making.doubt })
  }
  return known.get(initializer)
}

/** The arguments of a function that somebody else calls: only their types are known. */
const ANYTHING: Arguments = [undefined]

/** `async` and `function*` give no value of their body at once. */
export const isLater = (declared: Node): boolean => hasModifier(declared, SyntaxKind.AsyncKeyword) || n(declared)["asteriskToken"] !== undefined

/** What an object holds that another file may write: where that file leaves it alone, the same parts are schemas. Which ones is not said. */
function schemasOnly(value: Known | undefined): Known | undefined {
  if (value?.k === "list") return { k: "list", items: value.items.map(schemasOnly) }
  if (value?.k === "object") return { k: "object", entries: new Map([...value.entries].map(([key, part]) => [key, schemasOnly(part)])) }
  return isSchema(value) ? SOME_SCHEMA : isOther(value) ? SOME_VALUE : undefined
}

/** What both values have in common. */
function either(a: Known | undefined, b: Known | undefined): Known | undefined {
  if (isSchema(a) && isSchema(b)) return SOME_SCHEMA
  if (isOther(a) && isOther(b)) return SOME_VALUE
  const isSimple = (value: Known | undefined): boolean => value?.k === "literal" || value?.k === "noNumber" || value?.k === "primitive"
  if (!isSimple(a) || !isSimple(b)) return undefined
  return [a, b].every((value) => value?.k !== "primitive" && typeof literalOf(value) !== "number" && literalOf(value) !== null) ? NO_NUMBER : NOTHING
}

const written = ({ module, name }: Name): string => `\`${name}\` of effect/${module}`

/** One reading of an initializer, in the order in which Node runs it. */
class Making {
  /** The first reason not to know that each schema is made. */
  doubt: string | undefined
  private readonly running: Node[] = []
  private readonly adapter: CheckerAdapter
  private readonly names: EffectNames

  constructor(adapter: CheckerAdapter, names: EffectNames) {
    this.adapter = adapter
    this.names = names
  }

  value(node: Node, scope: Scope): Known | undefined {
    const at = strip(node)
    const value = this.read(at, scope)
    // What a function was given was read where it was given: the type of its parameter says no more, and may be asserted.
    return value ?? (at.kind === SyntaxKind.Identifier && this.isBound(at, scope) ? undefined : this.typed(at))
  }

  private isBound(at: Node, scope: Scope): boolean {
    const symbol = certain(() => this.adapter.symbolAt(at))
    const declaration = symbol === undefined ? undefined : certain(() => this.adapter.primaryDeclaration(symbol))
    return declaration !== undefined && scope.has(declaration)
  }

  /** It reads a part of a value that is not known, or that has none. */
  private unknown(what: string, at: Node): undefined {
    this.doubt ??= `${what} \`${textOf(at)}\`, of which it is not known what it holds`
    return undefined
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
        return NO_NUMBER
      case SyntaxKind.NullKeyword:
        return { k: "literal", value: null }
      case SyntaxKind.ConditionalExpression: {
        const { condition, whenTrue, whenFalse } = n(at) as unknown as Record<"condition" | "whenTrue" | "whenFalse", Node>
        this.value(condition, scope)
        return either(this.value(whenTrue, scope), this.value(whenFalse, scope))
      }
      case SyntaxKind.PrefixUnaryExpression: {
        const value = literalOf(this.value(n(at)["operand"] as Node, scope))
        return typeof value !== "number" ? undefined : n(at)["operator"] === SyntaxKind.MinusToken ? { k: "literal", value: -value } : n(at)["operator"] === SyntaxKind.PlusToken ? { k: "literal", value } : undefined
      }
      case SyntaxKind.BinaryExpression: {
        const [left, right] = [this.value(n(at)["left"] as Node, scope), this.value(n(at)["right"] as Node, scope)]
        return computed(literalOf(left), (n(at)["operatorToken"] as Node).kind, literalOf(right))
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
        // The parts run too.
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
      const computedKey = name?.kind === SyntaxKind.ComputedPropertyName ? literalOf(this.value(n(name)["expression"] as Node, scope)) : undefined
      if (property.kind === SyntaxKind.SpreadAssignment) {
        const more = entriesOf(this.value(n(property)["expression"] as Node, scope))
        entries = entries === undefined || more === undefined ? undefined : new Map([...entries, ...more])
        continue
      }
      const value = property.kind === SyntaxKind.PropertyAssignment ? this.value(n(property)["initializer"] as Node, scope) : property.kind === SyntaxKind.ShorthandPropertyAssignment ? this.named(name!, scope, true) : undefined
      const key = memberKey(this.adapter, name) ?? (typeof computedKey === "string" || typeof computedKey === "number" ? String(computedKey) : undefined)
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
    if (at.kind !== SyntaxKind.Identifier && !this.isOfNamespace(at)) return this.member(at, scope)
    const symbol = certain(() => (isShorthand ? this.adapter.shorthandValueSymbol(at.parent!) : this.adapter.symbolAt(at.kind === SyntaxKind.Identifier ? at : (n(at)["name"] as Node))))
    const declaration = symbol === undefined ? undefined : certain(() => this.adapter.primaryDeclaration(certain(() => this.adapter.canonicalSymbol(symbol))))
    // `undefined` is declared nowhere.
    if (declaration === undefined) return symbol !== undefined && this.adapter.symbolName(symbol) === "undefined" ? NOTHING : undefined
    if (scope.has(declaration)) return scope.get(declaration)
    if (declaration.kind === SyntaxKind.FunctionDeclaration) return { k: "function", node: declaration, scope: new Map() }
    // The members of an enum with two declarations stand in both.
    if (declaration.kind === SyntaxKind.EnumDeclaration) return certain(() => this.adapter.declarationsOf(certain(() => this.adapter.canonicalSymbol(symbol!)))).length === 1 ? this.enumOf(declaration) : undefined
    if (declaration.kind === SyntaxKind.ClassDeclaration) {
      const extended = classHeritage(declaration)
      return extended === undefined ? undefined : readInitializer(this.adapter, this.names, extended)?.value
    }
    const initializer = constantInitializer(declaration)
    const read = initializer === undefined ? undefined : readInitializer(this.adapter, this.names, initializer)
    const value = read?.value
    if (initializer === undefined || !(isHolder(value) || (value === undefined && this.givesHolder(initializer) && !this.names.isSchema(this.adapter, initializer)))) return value
    // Nobody may have written an object or a list before it is read. An import is another name of it, in another file.
    const isLeft = [n(declaration)["name"] as Node, at].every((name, i) => (i > 0 && sameNode(at.getSourceFile() as Node, declaration.getSourceFile() as Node)) || this.isLeftAlone(name, value))
    if (read === undefined) this.doubt ??= READS_ITSELF
    else if (!isLeft) this.doubt ??= `it reads \`${textOf(at)}\`, an object or a list that other code of the file may write`
    return !isLeft ? undefined : isOpen(declaration) ? schemasOnly(value) : value
  }

  /** `Parts.name` of `import * as Parts`: the name stands for a declaration of that file. */
  private isOfNamespace(at: Node): boolean {
    const receiver = at.kind === SyntaxKind.PropertyAccessExpression ? strip(n(at)["expression"] as Node) : undefined
    const symbol = receiver?.kind === SyntaxKind.Identifier ? certain(() => this.adapter.symbolAt(receiver)) : undefined
    return symbol !== undefined && certain(() => this.adapter.primaryDeclaration(certain(() => this.adapter.canonicalSymbol(symbol))))?.kind === SyntaxKind.SourceFile
  }

  /** An initializer whose value is not known, and can be an object or a list that somebody writes. */
  private givesHolder(initializer: Node): boolean {
    const at = strip(initializer)
    if (at.kind === SyntaxKind.CallExpression) return ONLY_READ.has(this.names.called(this.adapter, at)?.module ?? "schema") && this.names.called(this.adapter, at)?.module !== "schema"
    return at.kind === SyntaxKind.ObjectLiteralExpression || at.kind === SyntaxKind.ArrayLiteralExpression || at.kind === SyntaxKind.ConditionalExpression || at.kind === SyntaxKind.PropertyAccessExpression || at.kind === SyntaxKind.ElementAccessExpression
  }

  /** Does no code of the file write what the constant holds? Each use of its name there only reads it, or hands it to a function that writes nothing. Another file that
   * writes it is not looked at, nor a write through another name, `Object.assign(schema.fields, …)`: that place has a code of its own. */
  private isLeftAlone(name: Node, holds: Known | undefined): boolean {
    const text = textOf(name)
    const symbolOf = (at: Node): SymbolRef | undefined => certain(() => (at.parent?.kind === SyntaxKind.ShorthandPropertyAssignment ? this.adapter.shorthandValueSymbol(at.parent) : this.adapter.symbolAt(at)))
    // A local of the same name is another constant.
    const isUse = (at: Node): boolean => at.kind === SyntaxKind.Identifier && textOf(at) === text && !sameNode(at, name) && !isMemberName(at)
    const isFine = (at: Node): boolean => (isUse(at) ? this.onlyReads(at, holds) || symbolOf(at) !== symbolOf(name) : children(at).every(isFine))
    return isFine(name.getSourceFile() as Node)
  }

  private onlyReads(use: Node, holds: Known | undefined): boolean {
    let at = use
    let parent = at.parent!
    while (parent.kind === SyntaxKind.ParenthesizedExpression || parent.kind === SyntaxKind.AsExpression || parent.kind === SyntaxKind.SatisfiesExpression || parent.kind === SyntaxKind.NonNullExpression) [at, parent] = [parent, parent.parent!]
    const isFlat = ![...(itemsOf(holds) ?? entriesOf(holds)?.values() ?? [undefined])].some((each) => each === undefined || isHolder(each))
    switch (parent.kind) {
      case SyntaxKind.ImportSpecifier:
      case SyntaxKind.ImportClause:
      case SyntaxKind.ExportSpecifier:
      case SyntaxKind.ExportAssignment:
      case SyntaxKind.TypeQuery:
        return true
      // A copy holds the same objects.
      case SyntaxKind.SpreadElement:
      case SyntaxKind.SpreadAssignment:
        return isFlat
      case SyntaxKind.PropertyAccessExpression:
      case SyntaxKind.ElementAccessExpression: {
        const { parent: outer } = parent
        if (isAssignmentTarget(parent) || outer?.kind === SyntaxKind.DeleteExpression) return false
        const key = parent.kind === SyntaxKind.PropertyAccessExpression ? textOf(n(parent)["name"] as Node) : stringLiteral(this.adapter, n(parent)["argumentExpression"] as Node)
        const held = itemsOf(holds) ?? [...(entriesOf(holds)?.values() ?? [undefined])]
        const inner = key === undefined ? held : [entriesOf(holds)?.get(key)]
        if (outer?.kind === SyntaxKind.CallExpression && sameNode(n(outer)["expression"] as Node, parent)) {
          return (isFlat && itemsOf(holds) !== undefined && onlyReadsList(key)) || inner.every((each) => each?.k === "function" && !readsThis(each.node))
        }
        return isFlat || inner.every((each) => (each !== undefined && !isHolder(each)) || this.names.isSchema(this.adapter, parent) || this.typed(parent) !== undefined || this.onlyReads(parent, each))
      }
      // Another name of the same object, as with another type.
      case SyntaxKind.VariableDeclaration:
        return constantInitializer(parent) !== undefined && this.isLeftAlone(n(parent)["name"] as Node, holds)
      case SyntaxKind.CallExpression:
        return ONLY_READ.has(this.names.called(this.adapter, parent)?.module ?? "") || /^Object\.(?:keys|values|entries|freeze)$/.test(calleeText(parent))
      default:
        return false
    }
  }

  /** The name of the module itself stands before the dot: `Schema.Struct`. */
  private isModule(receiver: Node, module: string): boolean {
    return this.names.at(this.adapter, strip(receiver))?.name.toLowerCase() === module
  }

  private ofEffect(at: Node, name: Name): Known | undefined {
    const type = name.module === "schema" && SCHEMA_RULES.has(name.name) ? undefined : certain(() => this.adapter.typeAt(at))
    if (type !== undefined && certain(() => this.adapter.callSignatures(type)).length === 0) return name.module === "schema" && this.names.isSchema(this.adapter, at) ? constantOf(name.name) : SOME_VALUE
    return { k: "effect", name }
  }

  private member(at: Node, scope: Scope): Known | undefined {
    const from = this.value(n(at)["expression"] as Node, scope)
    const key = at.kind === SyntaxKind.PropertyAccessExpression ? textOf(n(at)["name"] as Node) : this.keyAt(n(at)["argumentExpression"] as Node)
    if (key === undefined) return undefined
    // What every object has, as `constructor`, is not among its entries.
    if (from?.k === "object") return from.entries.has(key) ? from.entries.get(key) : key in Object.prototype ? undefined : NOTHING
    if (from?.k === "list" && /^\d+$/.test(key)) return Number(key) < from.items.length ? from.items[Number(key)] : NOTHING
    if (from === undefined || from.k === "primitive" || from.k === "noNumber" || literalOf(from) === null) return this.unknown("it reads a member of", n(at)["expression"] as Node)
    if (!isMade(from)) return undefined
    return key === "fields" ? ofEntries(fieldsOf(from)) : key === (from.shape === "arrays" ? "elements" : "members") ? listOf(membersOf(from)) : undefined
  }

  private keyAt(key: Node): string | undefined {
    return strip(key).kind === SyntaxKind.NumericLiteral ? String(Number(textOf(strip(key)))) : stringLiteral(this.adapter, key)
  }

  private enumOf(declaration: Node): Known | undefined {
    const members = n(declaration)["members"] as readonly Node[]
    return ofEntries(new Map(members.map((member, i) => {
      const initializer = n(member)["initializer"] as Node | undefined
      // A member without a value counts on from the one before it.
      return [memberKey(this.adapter, n(member)["name"] as Node) ?? `[${i}]`, initializer === undefined ? { k: "literal", value: i } : this.value(initializer, new Map())]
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
    // A schema is asked by the rule of the method.
    if (isMethod && name.module !== "schema" && !isSchema(self) && !isOther(self)) this.unknown(`it calls \`${name.name}\` of`, receiver)
    if (name.name === "pipe" && (name.module === "pipeable" || name.module === "function")) return (isMethod ? given : given.slice(1)).reduce<Known | undefined>((value, f) => this.apply(f, [value]), isMethod ? self : given[0])
    const result = this.run(name, given) ?? (this.names.givesOther(this.adapter, at) ? SOME_VALUE : undefined)
    return isMethod && result?.k === "effect" && result.given !== undefined ? this.apply(result, [self]) : result
  }

  private given(call: Node, scope: Scope): Arguments {
    return (n(call)["arguments"] as readonly Node[]).flatMap((argument) => (argument.kind === SyntaxKind.SpreadElement ? (itemsOf(this.value(n(argument)["expression"] as Node, scope)) ?? [this.unknown("it hands out the list", n(argument)["expression"] as Node)]) : [this.value(argument, scope)]))
  }

  /** A function of Effect with what it is given. */
  private run(name: Name, given: Arguments): Known | undefined {
    if (name.module.startsWith("schema")) {
      const rule = name.module === "schema" ? SCHEMA_RULES.get(name.name) : undefined
      if (rule !== undefined) return rule.last === true ? { k: "effect", name, given } : this.judged(name, rule.make(given, [], this))
      if (KEEPING_RULES.get(name.module)?.has(name.name) === true) return SOME_VALUE
      this.doubt ??= `${written(name)} is not in the list of functions that are known to throw nothing`
      return undefined
    }
    if (name.module === "function" && (name.name === "flow" || name.name === "constant")) return { k: "effect", name, given }
    const arranged = ARRANGED.get(`${name.module}/${name.name}`)
    if (arranged !== undefined && given.length < arranged.arity) return { k: "effect", name, given }
    const result = arranged === undefined ? undefined : this.judged(name, arranged.make(given, this))
    // What else the function does with a function it is given is not known.
    if (result === undefined) for (const value of given) this.handedOut(value)
    return result
  }

  /** What a function gives. */
  apply(f: Known | undefined, given: Arguments): Known | undefined {
    if (f?.k === "function") return this.body(f.node, f.scope, given)
    if (f?.k !== "effect") {
      this.doubt ??= "it calls a function that is not known"
      return undefined
    }
    if (f.given === undefined) return this.run(f.name, given)
    if (f.name.module === "schema") return this.judged(f.name, SCHEMA_RULES.get(f.name.name)!.make(f.given, given, this))
    if (f.name.name === "constant") return f.given[0]
    if (f.name.name === "flow") return f.given.slice(1).reduce((value, each) => this.apply(each, [value]), this.apply(f.given[0], given))
    return this.run(f.name, [...given, ...f.given])
  }

  private judged(name: Name, result: Result): Known | undefined {
    if (result !== THROWS) return result
    this.doubt ??= `${written(name)} ${TYPED_TEXTS.has(`${name.module}/${name.name}`) ? "gives another text than its type says for some texts" : "throws for some arguments"}, and that it takes these is not known`
    return undefined
  }

  private body(declared: Node, scope: Scope, given: Arguments): Known | undefined {
    if (this.running.includes(declared)) {
      this.doubt ??= "a function that it calls calls itself"
      return undefined
    }
    if (isLater(declared)) this.doubt ??= "a function that it calls gives its value later"
    const { parameters, body } = n(declared) as unknown as { readonly parameters: readonly Node[]; readonly body?: Node }
    const gives = body?.kind === SyntaxKind.Block ? returned(body) : body
    if (gives === undefined) return undefined
    this.running.push(declared)
    const value = this.value(gives, new Map([...scope, ...parameters.flatMap((parameter, i) => (given === ANYTHING ? [] : [[parameter, n(parameter)["dotDotDotToken"] !== undefined ? ({ k: "list", items: given.slice(i) } as const) : i < given.length ? given[i] : NOTHING] as const]))]))
    this.running.pop()
    return value
  }

  /** A function that may be called with anything. */
  private handedOut(value: Known | undefined): void {
    if (value?.k === "function" || value?.k === "effect") this.apply(value, ANYTHING)
    else for (const part of itemsOf(value) ?? entriesOf(value)?.values() ?? []) this.handedOut(part)
  }

  /** What the type alone says of a value that the source does not show: the parameter of a function that somebody else calls. */
  private typed(node: Node): Known | undefined {
    const type = certain(() => this.adapter.typeAt(node))
    if (type === undefined) return undefined
    const parts = certain(() => this.adapter.unionParts(type)).map((part) => this.adapter.typeFacts(part))
    const isOneOf = (...facts: readonly TypeFact[]): boolean => parts.every((part) => facts.some((fact) => part.has(fact)))
    if (isOneOf("stringLike", "booleanLike", "bigintLike", "null")) return NO_NUMBER
    return isOneOf("stringLike", "booleanLike", "bigintLike", "null", "numberLike", "undefined") ? { k: "primitive" } : undefined
  }
}

/** The modules of Effect whose functions write no object or list that they are given. `pipe` may hand it to a function of the program. */
const ONLY_READ: ReadonlySet<string> = new Set(["schema", "struct", "tuple", "record", "array"])

/** A method of a list that writes nothing, and hands the list to nobody: to no function that it is given, and not as its result. */
function onlyReadsList(member: string | undefined): boolean {
  if (member === undefined) return false
  const { writes, callbacks, result } = builtinRow({ owner: "Array", member, placement: "instance", spelledOwner: "Array", readonlyView: false }).facts
  return writes === null && callbacks.length === 0 && (result.k === "fresh" || result.k === "part" || result.k === "value")
}

const readsThis = (at: Node): boolean => at.kind === SyntaxKind.ThisKeyword || children(at).some(readsThis)

/** A file that imports the constant can write it: what is exported has to be written `as const`, so that a write there needs a cast. */
function isOpen(declaration: Node): boolean {
  const given = n(declaration)["initializer"] as Node
  const isConstant = given.kind === SyntaxKind.AsExpression && textOf(n(n(given)["type"] as Node)["typeName"] as Node | undefined) === "const"
  return hasModifier(declaration.parent!.parent!, SyntaxKind.ExportKeyword) && !isConstant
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

/** It stands in no function and no block. */
export const isOfModule = (declaration: Node): boolean => declaration.parent?.parent?.parent?.kind === SyntaxKind.SourceFile

/** The initializer of `const name = …`. */
export const constantInitializer = (declaration: Node): Node | undefined =>
  declaration.kind === SyntaxKind.VariableDeclaration && (n(declaration)["name"] as Node).kind === SyntaxKind.Identifier && bindingKind(declaration.parent) === "const" ? (n(declaration)["initializer"] as Node | undefined) : undefined
