// T-P6-263: an object literal that holds an empty list, where no place fixes its record, or where the record is not exact.
import type { Both, F, Rest, TagA, U, VA } from "./input.ts"

export const noPlace = (q: F): number => ({ ...q, kids: [] }).n
export const noPlacePlain = (q: F): number => ({ n: q.n, kids: [] }).n
export const inferred = (q: F): number => { const x = { ...q, kids: [] }; return x.n }

// The function, or the operator, that holds the literal is typed by the checker alone.
export const callback = (qs: readonly F[]): readonly F[] => qs.map((q) => ({ ...q, kids: [] }))
export const callbackPlain = (qs: readonly F[]): readonly F[] => qs.map((q) => ({ n: q.n, kids: [] }))
export const andThen = (q: F, o: F | undefined): F | undefined => o && { ...q, kids: [] }

// A cast to a record that does not declare a key the literal writes, or that has one the literal may not give.
export const castDrops = (r: Rest): Rest => ({ ...r, kids: [] }) as Rest
export const castDropsPlain = (r: Rest): Rest => ({ n: r.n, kids: [] }) as Rest
export const castMissing = (r: { readonly n: number; readonly t?: string }): Both => ({ ...r, kids: [] }) as Both
export const castOneSide = (r: Rest, c: boolean): Both => ({ ...r, kids: [], ...(c ? { t: "" } : {}) }) as Both

// The tag is not one the program fixes.
export const tagOfUnion = (u: U): U => ({ ...u, kids: [] })
export const tagSides = (r: Rest, c: boolean): U => ({ ...r, kids: [], ...(c ? { tag: "a" } : { tag: "b" }) })
export const tagMaybe = (r: Rest, c: boolean): U => ({ ...r, kids: [], tag: c ? "a" : "b" })
export const tagOneSide = (a: TagA, c: boolean): U => ({ ...a, kids: [], ...(c ? { tag: "b" } : {}) })
export const tagOptional = (a: VA, o: { readonly tag?: "b" }): U => ({ ...a, ...o, kids: [] })

// The keys at run time are not those of the record: a read of all of them stays refused.
interface Kids { readonly kids: readonly number[] }
export const keys = (q: Both): number => { const x: F = { ...q, kids: [] }; return Object.keys(x).length }
export const keysBuilt = (): number => { const q: Both = { kids: [3], n: 1, t: "" }; const x: F = { ...q, kids: [] }; return Object.keys(x).length }
export const keysExact = (): number => { const q: Kids = { kids: [3] }; const x: Kids = { ...q, kids: [] }; return Object.keys(x).length }
// They are, but the model has no order of two keys (T-P6-293).
export const keysOrder = (): number => { const q: F = { kids: [3], n: 1 }; const x: F = { ...q, kids: [] }; return Object.keys(x).length }
export const later = (r: Rest): F => ({ kids: [], ...r })
export const spreadOption = (q: F | undefined): Partial<F> => ({ ...q, kids: [] })
