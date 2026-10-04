// T-CHK-04: library calls whose arguments flow into a declared record type, one
// declaration per case (T-P3-15 and its two reviews). `libraryCallFlowRefusal`
// relates each argument to the parameter type of the checker's resolved
// signature; the first call or `new` of a declaration is the one asked about.
export interface Len { readonly length: number }

// Refused: a non-record value reaches a record-typed parameter.
export const fromCallback = (xss: ReadonlyArray<ReadonlyArray<number>>): number => Array.from(xss, (l: Len) => ({ ...l })).length
export const arrayOf = (xs: ReadonlyArray<number>): ReadonlyArray<Len> => Array.of<Len>(xs)
export const fill = (xs: ReadonlyArray<number>): ReadonlyArray<Len> => [{ length: 1 }].fill(xs)
export const mapSet = (xs: ReadonlyArray<number>): ReadonlyMap<string, Len> => new Map<string, Len>().set("a", xs)
export const fromString = (s: string): ReadonlyArray<Len> => Array.from<Len>(s)
export const fromMapCallback = (m: ReadonlyMap<string, number>): ReadonlyArray<Len> => Array.from(m, (l: Len) => l)
export const mapFromMap = (m: ReadonlyMap<string, ReadonlyArray<number>>): ReadonlyMap<string, Len> => new Map<string, Len>(m)
export const values = (xs: ReadonlyArray<number>): ReadonlyArray<Len> => Object.values<Len>({ field: xs })
export const replaceCallback = (s: string): string => s.replace("a", (m: Len) => `${({ ...m }).length}`)

// Negative controls: the same callees with record-typed arguments.
export const okFromCallback = (ls: ReadonlyArray<Len>): number => Array.from(ls, (l: Len) => ({ ...l })).length
export const okArrayOf = (l: Len): ReadonlyArray<Len> => Array.of<Len>(l)
export const okFill = (l: Len): ReadonlyArray<Len> => [{ length: 1 }].fill(l)
export const okMapSet = (l: Len): ReadonlyMap<string, Len> => new Map<string, Len>().set("a", l)
export const okFromString = (s: string): ReadonlyArray<string> => Array.from<string>(s)
export const okFromMapCallback = (m: ReadonlyMap<string, Len>): ReadonlyArray<Len> => Array.from(m.values(), (l: Len) => l)
export const okMapFromMap = (m: ReadonlyMap<string, Len>): ReadonlyMap<string, Len> => new Map<string, Len>(m)
export const okValues = (l: Len): ReadonlyArray<Len> => Object.values<Len>({ field: l })
export const okReplaceCallback = (s: string): string => s.replace("a", (m: string) => `${m}!`)

// No arguments: nothing to relate.
export const noArguments = (): ReadonlyMap<string, Len> => new Map<string, Len>()
export const noArgumentCall = (): number => Math.random()

// Panic containment: a user type that shadows a library element container's
// name but is no type reference (an interface keyed by `symbol`, which the
// mapper cannot take). The walk reaches `typeArguments` with a handle the
// native checker panics on; the adapter contains it.
interface Iterator { readonly [k: symbol]: number }
declare function takesIterator(it: Iterator): void
// @ts-expect-error the argument is deliberately not an Iterator: the walk must still end in a result
export const nonReferenceContainer = (xs: ReadonlyArray<number>): void => takesIterator(xs)

// A union parameter type the mapper cannot take whole: the walk keeps the
// constituents the argument is assignable to.
export const unionParam = (xs: ReadonlyArray<number>): ReadonlyArray<Len | string> => Array.of<Len | string>(xs)
