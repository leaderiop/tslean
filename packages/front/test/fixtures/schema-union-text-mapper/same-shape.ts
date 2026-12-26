import * as Schema from "effect/Schema"

// T-P6-212: the member of a union declared LATER is that union's variant, however the alias names the union, also where an earlier
// union has a member with the same fields.
export type HeldOne = { readonly one: One }
export type HeldTwo = { readonly two: Two }
export type HeldThree = { readonly three: Three }
type One = { readonly k: "one"; readonly n: number }
type Two = { readonly k: "two"; readonly n: number }
const Three = Schema.Struct({ k: Schema.Literal("three"), n: Schema.Number })
type Three = typeof Three.Type
export type Like =
  | { readonly k: "one"; readonly n: number }
  | { readonly k: "two"; readonly n: number }
  | { readonly k: "three"; readonly n: number }
type Or<T> = T | { readonly k: "other" }
export type ByExclude = Exclude<One | { readonly k: "x" } | { readonly k: "y" }, { readonly k: "y" }>
export type ByInstance = Or<Two>
const Both = Schema.Union([Three, Schema.Struct({ k: Schema.Literal("z") })])
export type ByQuery = typeof Both.Type
