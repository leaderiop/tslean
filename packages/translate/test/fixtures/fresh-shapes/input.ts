// T-SRC-04 probes: the receivers `isFreshStorage` admits that `isFreshTemporary` refused.
// Every mutating call below is on fresh storage reached through `||`, `&&`, `?:` or `as`, so the
// in-place update is the whole effect (receiver-mutation.ts, TSL-E313). The expected values are
// computed by running this very module in Node (packages/translate/test/fresh-shapes.test.ts).
// The left operand of `||` / `&&` is a CALL result: `[...xs] || x` is TS2872 ("always truthy"), and the typecheck of
// the packages includes this fixture.
//
// A shape ending in `Array#sort` lowers to the TsLean facade, so its emitted Lean is evaluable and is guarded
// row by row. `Map#set` and `Set#add` stay opaque externals (`ext_es_Map_prototype_set_*`): the module
// elaborates, but there is no value to compare, so those rows carry no guard.

// Admitted by T-SRC-04 (was TSL-E313): a logical expression of fresh operands.
export const logicSortNums = (xs: readonly number[]): number[] => (xs.slice() || [0]).sort((a, b) => a - b)
export const logicSortStrs = (a: readonly string[], b: readonly string[]): string[] => (a.slice() || b.slice()).sort()
export const logicAndSortNums = (xs: readonly number[], ys: readonly number[]): number[] => (xs.slice() && ys.slice()).sort((a, b) => a - b)
export const logicFilterStrs = (a: readonly string[], b: readonly string[]): string[] => (a.filter((s) => s.length > 0) || b.slice()).sort()
export const logicConcatSorted = (a: readonly number[], b: readonly number[]): number[] => (a.concat(b) || [0]).sort((x, y) => x - y)
export const logicSliceSorted = (xs: readonly number[]): number[] => (xs.slice(1) || [0]).sort((x, y) => y - x)
export const logicFilterSorted = (xs: readonly number[]): number[] => (xs.filter((x) => x > 0) || [0]).sort((x, y) => x - y)
export const logicNested = (c: boolean, xs: readonly number[], ys: readonly number[]): number[] => ((c ? xs.slice() : ys.slice()) || [0]).sort((a, b) => a - b)
export const logicCastSorted = (xs: readonly number[]): number[] => ((xs.slice() as number[]) || [0]).sort((a, b) => a - b)

// Accepted before T-SRC-04 (negative controls): a conditional, a cast, a chain of mutators. A constructor under `||` /
// `&&` is not expressible (TS2872: `new Map() || x` is always truthy), so the Map / Set rows are controls.
export const condMapSize = (c: boolean, k: string, v: number): number => (c ? new Map<string, number>() : new Map<string, number>()).set(k, v).size
export const condSetSize = (c: boolean, x: number): number => (c ? new Set<number>() : new Set<number>()).add(x).size
export const condSortNums = (c: boolean, xs: readonly number[], ys: readonly number[]): number[] => (c ? [...xs] : [...ys]).sort((a, b) => a - b)
export const castSortNums = (xs: readonly number[]): number[] => ([...xs] as number[]).sort((a, b) => a - b)
export const chainMapSize = (k: string, v: number): number => new Map<string, number>().set(k, v).set(k, v + 1).size
