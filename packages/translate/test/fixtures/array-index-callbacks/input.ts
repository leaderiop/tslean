// T-P2-30 probes: array callbacks that read the INDEX (JavaScript passes
// `(element, index, array)`) and the read-only `slice`/`concat`/`includes`/
// `indexOf` lower to the TsLean facade (EL-COMP-014 §6), not to opaque
// externals. The expected values are computed by running this very module in
// Node (packages/translate/test/array-index-callbacks.test.ts).

// FieldPathShape's `samePath`/`isStrictPrefix` (fixtures/apps/field-path-shape.ts).
export const samePath = (a: ReadonlyArray<string>, b: ReadonlyArray<string>): boolean =>
  a.length === b.length && a.every((segment, i) => segment === b[i])
export const isStrictPrefix = (shorter: ReadonlyArray<string>, longer: ReadonlyArray<string>): boolean =>
  shorter.length < longer.length && shorter.every((segment, i) => segment === longer[i])

// Every callback method with an index parameter, read-only and mutable receivers.
export const everyAtIndex = (xs: readonly number[]): boolean => xs.every((x, i) => x === i)
export const someBelowIndex = (xs: readonly number[]): boolean => xs.some((x, i) => x < i)
export const findAfterFirst = (xs: readonly number[]): number | undefined => xs.find((x, i) => i >= 1 && x > 0)
export const evenPositions = (xs: number[]): number[] => xs.filter((_x, i) => i % 2 === 0)
export const plusIndex = (xs: readonly number[]): number[] => xs.map((x, i) => x + i)
export const weighted = (xs: readonly number[]): number => xs.reduce((acc, x, i) => acc + x * i, 0)
export const indices = (xs: readonly string[]): number[] => xs.map((_s, i) => i)

// A named callback (the index is read from the checker's signature, not the syntax).
const positiveAtEven = (x: number, i: number): boolean => i % 2 === 0 && x > 0
export const someEven = (xs: readonly number[]): boolean => xs.some(positiveAtEven)
export const everyEven = (xs: number[]): boolean => xs.every(positiveAtEven)

// A callback that throws at a position: JavaScript throws iff `every` reaches it
// (short-circuit order and call count are observable through the throw).
export const everyThrowAt = (xs: readonly number[], j: number): boolean =>
  xs.every((x, i) => {
    if (i === j) throw "stop"
    return x >= 0
  })
export const someThrowAt = (xs: readonly number[], j: number): boolean =>
  xs.some((x, i) => {
    if (i === j) throw "stop"
    return x < 0
  })

// Recursion through an index callback stays a `partial_fixpoint`.
export const deep = (n: number, xs: readonly number[]): boolean =>
  n <= 0 ? true : xs.some((x, i) => x === i && deep(n - 1, xs))

// Read-only `slice` (every argument form), `concat`, `includes`, `indexOf`.
export const dropLast = (xs: ReadonlyArray<string>): readonly string[] => xs.slice(0, -1)
export const sliceFrom = (xs: readonly number[], b: number): number[] => xs.slice(b)
export const sliceAll = (xs: readonly number[]): number[] => xs.slice()
export const sliceRange = (xs: readonly number[], b: number, e: number): number[] => xs.slice(b, e)
export const concatRo = (xs: readonly number[], ys: readonly number[]): number[] => xs.concat(ys)
export const includesRo = (xs: readonly number[], x: number): boolean => xs.includes(x)
export const indexOfRo = (xs: readonly number[], x: number): number => xs.indexOf(x)
