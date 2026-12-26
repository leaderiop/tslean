// T-P6-295: records with a field of a union no type names, and two unions a type names. The functions on them are in
// `shared.ts`, their callers in `user.ts` and `twins.ts`: a union has one Lean type in the program.

/** A list of an unnamed union of primitives, optional: the field `node-semver` has (`prerelease`). */
export interface Version { readonly major: number; readonly pre?: readonly (string | number)[] }
export interface Field { readonly f: string | number }
export interface Nullable { readonly f: string | boolean | null }
/** The record member of an unnamed union. */
export interface Options { readonly depth: number; readonly label?: string }
export interface WithRecord { readonly f: string | Options }
/** An unnamed union discriminated by a tag. */
export interface Tagged { readonly t: { readonly k: "a"; readonly n: number } | { readonly k: "b" } }
/** The tags of `Tagged`, in another field: another type. */
export interface TaggedByKind { readonly t: { readonly kind: "a"; readonly m: number } | { readonly kind: "b"; readonly m: number } }
/** A union of a union: the inner one is a field of a variant. */
export interface Nested { readonly t: { readonly k: "leaf"; readonly v: string | number } | { readonly k: "list"; readonly vs: readonly (string | number)[] } }
export interface Table { readonly m: Record<string, string | number> }
export interface Pair { readonly p: readonly [string | number, number] }
export type Named = { readonly k: "c"; readonly n: number } | { readonly k: "d" }
export interface HoldsNamed { readonly h: Named }
export type Prim = string | boolean
export interface HoldsPrim { readonly p: Prim }
