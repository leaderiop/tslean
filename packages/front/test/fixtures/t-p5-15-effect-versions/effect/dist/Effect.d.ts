// T-P5-15 fixture: the declaration surface of an `effect` package at a version the test writes into its package.json.
// The module and export names are the pinned major-4 rows' (`dist/Effect.d.ts`: `Effect`, `succeed`, `map`, `gen`), so
// only the package version tells a governed declaration from an un-governed one.
export interface Effect<out A, out E = never, out R = never> {
  readonly "~effect/Effect": { readonly _A: A; readonly _E: E; readonly _R: R }
  [Symbol.iterator](): Iterator<Effect<A, E, R>, A>
}
export declare const succeed: <A>(value: A) => Effect<A>
export declare const map: <A, E, R, B>(self: Effect<A, E, R>, f: (a: A) => B) => Effect<B, E, R>
export declare const gen: <A>(f: () => Generator<Effect<unknown, never, never>, A, never>) => Effect<A>
