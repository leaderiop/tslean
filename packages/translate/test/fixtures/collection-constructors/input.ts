// T-BLT-08 (fulfils T-P2-59): the constructor argument forms `new Map(m)`, `new Map(entries)` and `new Set(s)` are
// catalogue forms (`Map.new:copy`, `Map.new:entries`, `Set.new:copy`); every other argument is refused TSL-E205.
export interface Rule {
  readonly name: string
  readonly level: number
}

// T-P2-59's probe, and the same copy asked for its size.
export const copySize = (m: ReadonlyMap<string, Rule>): number => new Map<string, Rule>(m).size

// `new Map(m)` over a Map built (on a fresh temporary) with a duplicate key: the last write wins and the key keeps its
// first position, so the copy has two entries and "a" holds `r2`.
const twice = (r1: Rule, r2: Rule): ReadonlyMap<string, Rule> => new Map<string, Rule>().set("a", r1).set("b", r1).set("a", r2)
export const copyDuplicateSize = (r1: Rule, r2: Rule): number => new Map<string, Rule>(twice(r1, r2)).size
export const copyDuplicateLevel = (r1: Rule, r2: Rule): number | undefined => new Map<string, Rule>(twice(r1, r2)).get("a")?.level

export const copyNumbers = (m: Map<string, number>): number => new Map(m).size
export const entriesSize = (xs: ReadonlyArray<[string, number]>): number => new Map<string, number>(xs).size
export const entriesNumberKeys = (xs: [number, string][]): number => new Map(xs).size
export const entriesLiteral = (): number => new Map<string, number>([["a", 1], ["b", 2], ["a", 3]]).size
export const setCopySize = (s: ReadonlySet<number>): number => new Set<number>(s).size
export const setCopyStrings = (s: Set<string>): number => new Set(s).size

// What the copy holds is read through the library's own (opaque) members: the externals receive the constructed
// map, whose type is the copy's, so the recorded signature is `JsMap V` for the receiver.
export const copyGet = (m: ReadonlyMap<string, number>, k: string): number | undefined => new Map<string, number>(m).get(k)
export const entriesGet = (xs: ReadonlyArray<[string, number]>, k: string): number | undefined => new Map<string, number>(xs).get(k)
export const setCopyHas = (s: ReadonlySet<string>, k: string): boolean => new Set<string>(s).has(k)
