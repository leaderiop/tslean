/** T-P6-786: an object with more keys than its type says, which becomes a `Record`: Node lists `b` too, and the type does not name it. */

type Named = { readonly a: number }
type Counts = Readonly<Record<string, number>>

const lengthOf = (counts: Counts): number => Object.keys(counts).length

export const wideKeys = (): number => { const both = { a: 1, b: 2 }; const named: Named = both; const counts: Counts = named; return Object.keys(counts).length }
export const wideValues = (): number => { const both = { a: 1, b: 2 }; const named: Named = both; const counts: Counts = named; return Object.values(counts).length }
export const wideEntries = (): number => { const both = { a: 1, b: 2 }; const named: Named = both; const counts: Counts = named; return Object.entries(counts).length }
export const wideOwn = (): boolean => { const both = { a: 1, b: 2 }; const named: Named = both; const counts: Counts = named; return Object.hasOwn(counts, "b") }
export const widePassed = (named: Named): number => lengthOf(named)
