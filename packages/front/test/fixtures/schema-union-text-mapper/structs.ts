import * as Schema from "effect/Schema"

// T-P6-212: the type of a Schema constant, at its alias and at a value typed by an indexed access.

const Struct = Schema.Struct({ a: Schema.Number, b: Schema.String })
export type Struct = typeof Struct.Type
export const atStruct = (value: (typeof Struct)["Type"]): number => 1

const Tagged = Schema.TaggedStruct("tagged", { a: Schema.Number })
export type Tagged = typeof Tagged.Type
export const atTagged = (value: (typeof Tagged)["Type"]): number => 1

const NoFields = Schema.Struct({})
export type NoFields = typeof NoFields.Type
export const atNoFields = (value: (typeof NoFields)["Type"]): number => 1

const List = Schema.Struct({ list: Schema.Array(Schema.Number) })
export type List = typeof List.Type
export const atList = (value: (typeof List)["Type"]): number => 1

const Inner = Schema.Struct({ inner: Struct, c: Schema.Boolean })
export type Inner = typeof Inner.Type
export const atInner = (value: (typeof Inner)["Type"]): number => 1

const Optional = Schema.Struct({ o: Schema.optionalKey(Schema.Number) })
export type Optional = typeof Optional.Type
export const atOptional = (value: (typeof Optional)["Type"]): number => 1

const UnknownField = Schema.Struct({ u: Schema.Unknown })
export type UnknownField = typeof UnknownField.Type
export const atUnknownField = (value: (typeof UnknownField)["Type"]): number => 1

const Inherited = Schema.Struct({ toString: Schema.String })
export type Inherited = typeof Inherited.Type
export const atInherited = (value: (typeof Inherited)["Type"]): number => 1

const Str = Schema.String
export type Str = typeof Str.Type
export const atStr = (value: (typeof Str)["Type"]): number => 1

const Lit = Schema.Literal("alone")
export type Lit = typeof Lit.Type
export const atLit = (value: (typeof Lit)["Type"]): number => 1

const Numbers = Schema.Array(Schema.Number)
export type Numbers = typeof Numbers.Type
export const atNumbers = (value: (typeof Numbers)["Type"]): number => 1

const Structs = Schema.Array(Struct)
export type Structs = typeof Structs.Type
export const atStructs = (value: (typeof Structs)["Type"]): number => 1

const Renamed = Struct
export type Renamed = typeof Renamed.Type
export const atRenamed = (value: (typeof Renamed)["Type"]): number => 1
