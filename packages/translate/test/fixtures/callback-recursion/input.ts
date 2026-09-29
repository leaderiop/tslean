// T-P2-22: read-only array callback methods lower to the monadic facade in
// EVERY function. The first group is mutually recursive ONLY through a
// callback: `folderSize` never names itself (it calls `entrySize` inside `map`),
// so before the recursion gate was lifted its `map` was an opaque external and
// Lean rejected the `partial_fixpoint` (no monotonicity through an opaque call).

export interface Folder {
  readonly name: string
  readonly entries: ReadonlyArray<Entry>
}
export type Entry =
  | { readonly _tag: "File"; readonly size: number }
  | { readonly _tag: "Dir"; readonly folder: Folder }

export const folderSize = (f: Folder): number => f.entries.map((e) => entrySize(e)).reduce((a, b) => a + b, 0)

export const entrySize = (e: Entry): number => {
  if (e._tag === "File") return e.size
  return folderSize(e.folder)
}

// The same shape through `filter` and `some`: a folder contains a file bigger
// than `limit` when one of its entries does (mutual, callback-only recursion).
export const folderHasBig = (f: Folder, limit: number): boolean => f.entries.some((e) => entryHasBig(e, limit))

export const entryHasBig = (e: Entry, limit: number): boolean => {
  if (e._tag === "File") return e.size > limit
  return folderHasBig(e.folder, limit)
}

// Non-recursive functions: every modelled callback method, no recursion at all.
export const doubled = (xs: ReadonlyArray<number>): ReadonlyArray<number> => xs.map((x) => x * 2)
export const positives = (xs: ReadonlyArray<number>): ReadonlyArray<number> => xs.filter((x) => x > 0)
export const firstBig = (xs: ReadonlyArray<number>): number | undefined => xs.find((x) => x > 10)
export const anyNegative = (xs: ReadonlyArray<number>): boolean => xs.some((x) => x < 0)
export const allPositive = (xs: ReadonlyArray<number>): boolean => xs.every((x) => x > 0)
export const flatten = (xss: ReadonlyArray<ReadonlyArray<number>>): ReadonlyArray<number> => xss.flat()
export const total = (xs: ReadonlyArray<number>): number => xs.reduce((a, b) => a + b, 0)
