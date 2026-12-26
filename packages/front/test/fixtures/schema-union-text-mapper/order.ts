import * as Schema from "effect/Schema"

// T-P6-212: a field of the shape of a variant of a union declared LATER is that variant, however the alias names the union: a
// generic instance, `Exclude`, an indexed access, a constant held by an object.
type Res<T> = { readonly _tag: "Ok"; readonly value: T } | { readonly _tag: "Err"; readonly error: string }
export type OfInstance = { readonly _tag: "W"; readonly inner: { readonly _tag: "Ok"; readonly value: number } } | { readonly _tag: "Y" }
export type NumRes = Res<number>
export type OfExclude = { readonly k: "w"; readonly inner: { readonly k: "s"; readonly s: number } } | { readonly k: "y" }
export type Sub = Exclude<{ readonly k: "s"; readonly s: number } | { readonly k: "t" } | { readonly k: "u" }, { readonly k: "u" }>
const Sc = Schema.Union([Schema.Struct({ _tag: Schema.Literal("sc"), s: Schema.Number }), Schema.TaggedStruct("sd", {})])
export type OfQuery = { readonly _tag: "Q"; readonly inner: { readonly _tag: "sc"; readonly s: number } } | { readonly _tag: "Q2" }
export type ScType = typeof Sc.Type
const Sx = Schema.Union([Schema.Struct({ _tag: Schema.Literal("sx"), s: Schema.Number }), Schema.TaggedStruct("sy", {})])
export type OfIndex = { readonly _tag: "Z"; readonly inner: { readonly _tag: "sx"; readonly s: number } } | { readonly _tag: "Z2" }
export type SxType = (typeof Sx)["Type"]
const held = { Se: Schema.Union([Schema.Struct({ _tag: Schema.Literal("se"), s: Schema.Number }), Schema.TaggedStruct("sf", {})]) }
export type OfHeld = { readonly _tag: "H"; readonly inner: { readonly _tag: "se"; readonly s: number } } | { readonly _tag: "H2" }
export type SeType = typeof held.Se.Type
export type OfNilable = { readonly _tag: "N"; readonly inner: { readonly _tag: "na"; readonly s: number } } | { readonly _tag: "N2" }
export type Nilable = { readonly _tag: "na"; readonly s: number } | { readonly _tag: "nb" } | undefined
