// Fixture of types-detached.test.ts (T-CHK-02). Each declaration exercises one
// cache of the type mapper's private state.

// `decls` / `ids`: a named record the program declares.
export interface Plain {
  readonly n: number
}

// `refusedEnums`: a numeric enum is refused at collection (TSL-E114), and a
// field of its type re-refuses at the field site.
export enum Mode {
  On = 1,
}
export interface UsesMode {
  readonly mode: Mode
}

// `expanding`: a generic recursive object type whose instantiations never close
// (polymorphic recursion: `Chain<number>` needs `Chain<number[]>`, and so on)
// expands in place and refuses at the first re-entry (TSL-E118). A recursion at
// the same arguments would close instead: a generic interface (T-P0-31) or type
// alias (T-P6-13) maps by named instantiation.
export type Chain<T> = {
  readonly head: T
  readonly rest: Chain<T[]> | undefined
}
export declare const chain: Chain<number>

// `expanding`, observed mid-flight: a generic function whose parameter is the
// recursive type with an uninstantiated type parameter, so mapping it asks the
// context's type bindings (a seam a test can hook) while the expansion is open.
export declare function walk<T>(c: Chain<T>): void
// ... and the same without a recursion: a generic function over a nested object type.
export declare function holder<T>(h: { readonly inner: { readonly value: T } }): void

// `aliases` / `namedAliases`: a non-generic alias, registered at collection.
export type Pair = { readonly a: number; readonly b: string }

// `namedAliases` / `ids`: a non-generic tagged-union alias. Collected, the union
// is registered under its alias name; in a context that never collected, a type
// named through the alias maps as an unnamed union under a synthesized name.
export type Shape = { readonly kind: "circle"; readonly r: number } | { readonly kind: "square"; readonly w: number }
export interface UsesShape {
  readonly shape: Shape
}

// `Array.from`'s callback parameter is an inline object type the program never
// declares: mapping it synthesizes a record that must not reach the module.
export declare const rows: readonly (readonly number[])[]
export const lengths = Array.from(rows, (row: { readonly length: number }) => row.length)

// `ids` / `decls` in flight: an unnamed discriminated union whose first member
// registers a nested inline record and whose second member is unmappable (`any`),
// so the union's pre-registration is undone (the `namedUnionOf` transaction).
export declare const broken:
  | { readonly _tag: "a"; readonly inner: { readonly v: number } }
  | { readonly _tag: "b"; readonly bad: any }
