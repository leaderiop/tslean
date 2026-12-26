import * as Schema from "effect/Schema"

// T-P6-212: the type of a Schema constant, at its alias and at a value typed by an indexed access.

const PA = Schema.Struct({ _tag: Schema.Literal("pa"), a: Schema.Number })
const PB = Schema.Struct({ _tag: Schema.Literal("pb"), b: Schema.String })
const PC = Schema.TaggedStruct("pc", { c: Schema.Boolean })
const PD = Schema.TaggedStruct("pd", { d: Schema.Number })
const AB = Schema.Union([PA, PB])
export type AB = typeof AB.Type
const members = [Schema.TaggedStruct("me", { e: Schema.Number }), Schema.TaggedStruct("mf", { f: Schema.Number })] as const

const One = Schema.Union([Schema.Struct({ _tag: Schema.Literal("one"), a: Schema.Number })])
export type One = typeof One.Type
export const atOne = (value: (typeof One)["Type"]): number => 1

const OneId = Schema.Union([PA])
export type OneId = typeof OneId.Type
export const atOneId = (value: (typeof OneId)["Type"]): number => 1

const OnePrim = Schema.Union([Schema.String])
export type OnePrim = typeof OnePrim.Type
export const atOnePrim = (value: (typeof OnePrim)["Type"]): number => 1

const Empty = Schema.Union([])
export type Empty = typeof Empty.Type
export const atEmpty = (value: (typeof Empty)["Type"]): number => 1

const Prim = Schema.Union([Schema.String, Schema.Number])
export type Prim = typeof Prim.Type
export const atPrim = (value: (typeof Prim)["Type"]): number => 1

const Lits = Schema.Union([Schema.Literal("x"), Schema.Literal("y")])
export type Lits = typeof Lits.Type
export const atLits = (value: (typeof Lits)["Type"]): number => 1

const LitsNum = Schema.Union([Schema.Literal(1), Schema.Literal(2)])
export type LitsNum = typeof LitsNum.Type
export const atLitsNum = (value: (typeof LitsNum)["Type"]): number => 1

const LitsOf = Schema.Union([Schema.Literals(["p", "q"]), Schema.Literal("r")])
export type LitsOf = typeof LitsOf.Type
export const atLitsOf = (value: (typeof LitsOf)["Type"]): number => 1

const Bools = Schema.Union([Schema.Literal(true), Schema.Literal(false)])
export type Bools = typeof Bools.Type
export const atBools = (value: (typeof Bools)["Type"]): number => 1

const NilPrim = Schema.Union([Schema.String, Schema.Undefined])
export type NilPrim = typeof NilPrim.Type
export const atNilPrim = (value: (typeof NilPrim)["Type"]): number => 1

const NilOne = Schema.Union([PA, Schema.Null])
export type NilOne = typeof NilOne.Type
export const atNilOne = (value: (typeof NilOne)["Type"]): number => 1

const NilUnion = Schema.Union([PA, PB, Schema.Undefined])
export type NilUnion = typeof NilUnion.Type
export const atNilUnion = (value: (typeof NilUnion)["Type"]): number => 1

const Nest = Schema.Union([AB, PC])
export type Nest = typeof Nest.Type
export const atNest = (value: (typeof Nest)["Type"]): number => 1

const NestIn = Schema.Union([Schema.Union([PA, PC]), PD])
export type NestIn = typeof NestIn.Type
export const atNestIn = (value: (typeof NestIn)["Type"]): number => 1

const NestOnly = Schema.Union([AB])
export type NestOnly = typeof NestOnly.Type
export const atNestOnly = (value: (typeof NestOnly)["Type"]): number => 1

const NestPrim = Schema.Union([Schema.Union([Schema.String, Schema.Number]), Schema.Boolean])
export type NestPrim = typeof NestPrim.Type
export const atNestPrim = (value: (typeof NestPrim)["Type"]): number => 1

const TransPrim = Schema.Union([Schema.NumberFromString, Schema.Boolean])
export type TransPrim = typeof TransPrim.Type
export const atTransPrim = (value: (typeof TransPrim)["Type"]): number => 1

const TransField = Schema.Union([Schema.Struct({ _tag: Schema.Literal("tr"), n: Schema.NumberFromString }), PB])
export type TransField = typeof TransField.Type
export const atTransField = (value: (typeof TransField)["Type"]): number => 1

const Annotated = Schema.Union([Schema.TaggedStruct("an", { n: Schema.Number }), Schema.TaggedStruct("bn", { s: Schema.String })]).annotate({ title: "t" })
export type Annotated = typeof Annotated.Type
export const atAnnotated = (value: (typeof Annotated)["Type"]): number => 1

const Branded = Schema.Union([Schema.TaggedStruct("br", { n: Schema.Number }), Schema.TaggedStruct("bs", { s: Schema.String })]).pipe(Schema.brand("B"))
export type Branded = typeof Branded.Type
export const atBranded = (value: (typeof Branded)["Type"]): number => 1

const NoTag = Schema.Union([Schema.Struct({ a: Schema.Number }), Schema.Struct({ a: Schema.String })])
export type NoTag = typeof NoTag.Type
export const atNoTag = (value: (typeof NoTag)["Type"]): number => 1

const Keys = Schema.Union([Schema.Struct({ ka: Schema.Number }), Schema.Struct({ kb: Schema.String })])
export type Keys = typeof Keys.Type
export const atKeys = (value: (typeof Keys)["Type"]): number => 1

const KindTag = Schema.Union([Schema.Struct({ kind: Schema.Literal("k1"), a: Schema.Number }), Schema.Struct({ kind: Schema.Literal("k2") })])
export type KindTag = typeof KindTag.Type
export const atKindTag = (value: (typeof KindTag)["Type"]): number => 1

const Mixed = Schema.Union([Schema.String, Schema.Struct({ m: Schema.Number })])
export type Mixed = typeof Mixed.Type
export const atMixed = (value: (typeof Mixed)["Type"]): number => 1

const Members = Schema.Union(members)
export type Members = typeof Members.Type
export const atMembers = (value: (typeof Members)["Type"]): number => 1

const Unknowns = Schema.Union([Schema.String, Schema.Unknown])
export type Unknowns = typeof Unknowns.Type
export const atUnknowns = (value: (typeof Unknowns)["Type"]): number => 1

const Dates = Schema.Union([Schema.Date, Schema.String])
export type Dates = typeof Dates.Type
export const atDates = (value: (typeof Dates)["Type"]): number => 1
