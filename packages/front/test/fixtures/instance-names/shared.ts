// T-P6-442 with T-P6-382: a type argument that is written once has a digest for a name. It says which of the two its parts are.
type Dict = Record<string, number>
type Two<T> = readonly [T, T]
type Deep<T> = Two<Two<Two<Two<T>>>>
interface Box<T> { readonly held: T }
const same = <T>(x: T): T => x
export const ofMaps = (d: Deep<Map<string, number>>): number => same(d)[0][0][0][0].size
export const ofDicts = (d: Deep<Dict>): number => same(d)[0][0][0][0]["a"] ?? 0
export const boxOfMaps = (d: Deep<Map<string, number>>): Box<Deep<Map<string, number>>> => ({ held: d })
export const boxOfDicts = (d: Deep<Dict>): Box<Deep<Dict>> => ({ held: d })
