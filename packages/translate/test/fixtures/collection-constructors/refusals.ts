// T-BLT-08: every constructor argument that is not exactly a modelled form is refused TSL-E205 with the argument's kind:
// a string, an iterator, a non-array iterable, a mismatched element type. Each declaration is one refusal.

// A string is iterable: `new Set("ab")` is `{"a", "b"}` in JavaScript. Code units vs code points is EL-COMP-012.
export const setFromString = (): number => new Set<string>("ab").size
export const setFromStringParam = (s: string): number => new Set(s).size

// An iterator (`m.keys()`, `m.entries()`: a library value the model does not map) and other non-array iterables.
export const setFromMapKeys = (m: ReadonlyMap<string, number>): number => new Set<string>(m.keys()).size
export const mapFromMapEntries = (m: ReadonlyMap<string, number>): number => new Map<string, number>(m.entries()).size
export const mapFromSetOfPairs = (s: ReadonlySet<readonly [string, number]>): number => new Map<string, number>(s).size
export const setFromMap = (m: ReadonlyMap<string, number>): number => new Set<readonly [string, number]>(m).size

// `null` and `undefined` arguments (the no-argument constructor is the form for those).
export const mapFromNull = (): number => new Map<string, number>(null).size
export const setFromUndefined = (): number => new Set<string>(undefined).size
export const mapFromOptional = (m: ReadonlyMap<string, number> | undefined): number => new Map<string, number>(m).size

// The values land at the constructed map's value type, where they are converted (T-P6-396): not refused.
export const mapCopyWiderValue = (m: ReadonlyMap<string, number>): number => new Map<string, number | undefined>(m).size
export const mapEntriesWiderValue = (xs: ReadonlyArray<[string, number]>): number => new Map<string, number | undefined>(xs).size

// A mismatched element type: the argument's key/value (element) type is not the constructed collection's.
export const mapCopyWiderKey = (m: ReadonlyMap<string, number>): number => new Map<string | number, number>(m).size
export const mapEntriesWiderKey = (xs: ReadonlyArray<[string, number]>): number => new Map<string | number, number>(xs).size
export const mapEntriesNotPairs = (xs: ReadonlyArray<readonly [string, number, boolean]>): number => new Map<string, number>(xs).size
export const setCopyWider = (s: ReadonlySet<number>): number => new Set<number | string>(s).size

// A Map key kind the entries form does not build `JsKey`s for.
export const mapEntriesBigintKeys = (xs: ReadonlyArray<[bigint, number]>): number => new Map<bigint, number>(xs).size
