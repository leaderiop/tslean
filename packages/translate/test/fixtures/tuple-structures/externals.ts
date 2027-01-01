/* T-P6-450: external calls over pairs whose two parts have names of their own, so that the pair repeats nothing and is still a structure. */
type Pair<T> = readonly [T, T]
type Numbers = Pair<Pair<Pair<Pair<number>>>>
type Texts = Pair<Pair<Pair<Pair<string>>>>
type Both = readonly [Numbers, Texts]

export function copied(xs: readonly Both[]): readonly Both[] { return Array.from(xs) }
export function paired(ts: readonly Numbers[], us: readonly Texts[]): readonly Both[] { return ts.flatMap((t) => us.map((u): Both => [t, u])) }
export function twice(ts: readonly Numbers[]): readonly Pair<Numbers>[] { return ts.flatMap((t) => ts.map((u): Pair<Numbers> => [t, u])) }
export function entries(t: Both): readonly (readonly [string, Both])[] { return Object.entries({ a: t }) }
