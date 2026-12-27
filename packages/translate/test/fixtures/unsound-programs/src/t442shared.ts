// T-P6-442 with T-P6-382: the type argument is large and repeats its parts, so an instance is named by its digest. A dictionary and
// a `Map` deep in it are two instances still, in one order of the calls and in the other.
type Dict = Record<string, number>
type Two<T> = readonly [T, T]
type Deep<T> = Two<Two<Two<Two<T>>>>
const dicts = (): Deep<Dict> => { const d: Dict = { a: 1 }; const a: Two<Dict> = [d, d]; const b: Two<Two<Dict>> = [a, a]; const c: Two<Two<Two<Dict>>> = [b, b]; return [c, c] }
const maps = (): Deep<Map<string, number>> => { const m = new Map([["a", 1]]); const a: Two<Map<string, number>> = [m, m]; const b: Two<Two<Map<string, number>>> = [a, a]; const c: Two<Two<Two<Map<string, number>>>> = [b, b]; return [c, c] }
const first = (u: unknown): unknown => (Array.isArray(u) ? u[0] : u)
const has = (u: unknown): boolean => typeof u === "object" && u !== null && "a" in u
const deepHas = (u: unknown): boolean => has(first(first(first(first(u)))))
const mapsFirst = <T>(x: T): unknown => x
export function t442sharedMapsFirstMap(): boolean { return deepHas(mapsFirst(maps())) }
export function t442sharedMapsFirstDict(): boolean { return deepHas(mapsFirst(dicts())) }
const dictsFirst = <T>(x: T): unknown => x
export function t442sharedDictsFirstDict(): boolean { return deepHas(dictsFirst(dicts())) }
export function t442sharedDictsFirstMap(): boolean { return deepHas(dictsFirst(maps())) }
