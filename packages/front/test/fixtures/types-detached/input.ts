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

// `expanding`: a generic recursive object type has no declaration to refer to,
// so mapping it expands in place and refuses at the first re-entry (TSL-E118).
export interface Chain<T> {
  readonly head: T
  readonly rest: Chain<T> | undefined
}
export declare const chain: Chain<number>

// `aliases` / `namedAliases`: a non-generic alias, registered at collection.
export type Pair = { readonly a: number; readonly b: string }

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
