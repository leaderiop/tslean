/** T-P6-462: the argument of `concat` may be a member of the union or a list of them. Lean knows `concat` with a value only as an external, so nothing here is run. */
export interface Kid { readonly a: number }
export type W = { readonly k: "w"; readonly x: number; readonly kids: readonly Kid[] } | { readonly k: "v"; readonly x: number; readonly y: number; readonly kids: readonly Kid[] }

export const besideLists = (all: readonly W[], u: { readonly k: "w"; readonly x: number }, c: boolean): readonly W[] =>
  all.concat({ ...u, kids: [], ...(c ? { k: "w" as const } : { k: "v" as const, y: 4 }) })
