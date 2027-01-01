/** An anonymous object type with the fields of an interface, beside it: the two are one record, which has the interface's name. Where a panic
 * refuses the interface, the other one is a record of its own, with the same fields. */

interface Named {
  readonly v: string | undefined
  readonly w: number
}
type Around = { readonly ok: true; readonly held: { readonly v: string | undefined; readonly w: number } } | { readonly ok: false; readonly held: { readonly v: string | undefined; readonly w: number }; readonly n?: number }

export const named = (b: Named): number => b.w
export const around = (a: Around): string => a.held.v ?? "none"
