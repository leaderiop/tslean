// `new Set(xs)` (dedup construction) spread back into an array literal —
// qadi's own `join`/`meet` idiom (SecurityLabel.ts): `[...new Set(xs)]`.
export const dedupe = (xs: ReadonlyArray<string>): ReadonlyArray<string> => [...new Set(xs)]
