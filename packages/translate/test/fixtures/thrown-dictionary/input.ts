// T-P6-430: a string-keyed plain object and a `Map` are one Lean value, and a value thrown under the opaque carrier has no type that
// says which it is. Each function throws for a positive argument.
type Dict = Record<string, number>
type Held = { readonly name: string; readonly held: Dict }
type Plain = { readonly name: string; readonly held: number }
type Outer = { readonly inner: Held }
type Lists = { readonly held: readonly Dict[] }
type Options = { readonly held: Dict | undefined }
type Tuples = { readonly held: readonly [number, Dict] }
type Maps = { readonly held: ReadonlyMap<string, Dict> }
type Choice = { readonly kind: "d"; readonly held: Dict } | { readonly kind: "m"; readonly held: ReadonlyMap<string, number> }

const dict = (): Dict => ({ a: 1 })
const map = (): Map<string, number> => new Map([["a", 1]])

export function throwsDict(n: number): number { if (n > 0) throw dict(); return 0 }
export function throwsMap(n: number): number { if (n > 0) throw map(); return 0 }
export function throwsReadonlyMap(n: number): number { const m: ReadonlyMap<string, number> = map(); if (n > 0) throw m; return 0 }
export function throwsEmptyDict(n: number): number { const e: Dict = {}; if (n > 0) throw e; return 0 }
export function throwsEmptyMap(n: number): number { if (n > 0) throw new Map<string, number>(); return 0 }
export function throwsIndexKeys(n: number): number { const e: Dict = { b: 1, "10": 2, "9": n }; if (n > 0) throw e; return 0 }
export function throwsOddKeys(n: number): number { const e: Dict = Object.fromEntries([["", 1], ["NaN", 2], ["\u{1f600}", 3]]); if (n > 0) throw e; return 0 }
export function throwsLoneKey(n: number): number { const e: Dict = Object.fromEntries([["a", 1], ["\ud800", 2]]); if (n > 0) throw e; return 0 }
export function throwsUndefinedEntry(n: number): number { const e: Record<string, number | undefined> = { a: undefined, b: 1 }; if (n > 0) throw e; return 0 }
export function throwsDictList(n: number): number { const e: Dict[] = [dict()]; if (n > 0) throw e; return 0 }
export function throwsRecordList(n: number): number { const e: { a: number }[] = [{ a: 1 }]; if (n > 0) throw e; return 0 }
export function throwsMapList(n: number): number { const e: Map<string, number>[] = [map()]; if (n > 0) throw e; return 0 }
export function throwsTuple(n: number): number { const e: [Dict, Map<string, number>] = [dict(), map()]; if (n > 0) throw e; return 0 }
export function throwsOption(n: number): number { const e: (Dict | undefined)[] = [dict(), undefined]; if (n > 0) throw e; return 0 }
export function throwsNested(n: number): number { const e: Record<string, Dict> = { x: dict() }; if (n > 0) throw e; return 0 }
export function throwsDictOfMaps(n: number): number { const e: Record<string, Map<string, number>> = { x: map() }; if (n > 0) throw e; return 0 }
export function throwsMapOfDicts(n: number): number { const e = new Map<string, Dict>([["x", dict()]]); if (n > 0) throw e; return 0 }
export function throwsField(n: number): number { const e: Held[] = [{ name: "h", held: dict() }]; if (n > 0) throw e; return 0 }
export function throwsPlainField(n: number): number { const e: Plain[] = [{ name: "h", held: n }]; if (n > 0) throw e; return 0 }
export function throwsDeepField(n: number): number { const e: Outer[] = [{ inner: { name: "h", held: dict() } }]; if (n > 0) throw e; return 0 }
export function throwsVariants(n: number): number { const e: Choice[] = [{ kind: "d", held: dict() }, { kind: "m", held: map() }]; if (n > 0) throw e; return 0 }
export async function rejectsDict(n: number): Promise<number> { if (n > 0) throw dict(); return 0 }
export function throwsListField(n: number): number { const e: Lists[] = [{ held: [dict()] }]; if (n > 0) throw e; return 0 }
export function throwsOptionField(n: number): number { const e: Options[] = [{ held: dict() }, { held: undefined }]; if (n > 0) throw e; return 0 }
export function throwsTupleField(n: number): number { const e: Tuples[] = [{ held: [n, dict()] }]; if (n > 0) throw e; return 0 }
export function throwsMapField(n: number): number { const e: Maps[] = [{ held: new Map<string, Dict>([["x", dict()]]) }]; if (n > 0) throw e; return 0 }
// Not thrown: a type says which one it is, and both are written as a `Map`.
export function returnsDict(n: number): Dict { return { a: n } }
export function returnsMap(n: number): Map<string, number> { return new Map([["a", n]]) }
export function takesHeld(h: Held): Held { return h }
