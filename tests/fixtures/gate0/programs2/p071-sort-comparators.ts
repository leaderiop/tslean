// comparators of every sort
export function desc(xs: readonly number[]): readonly number[] { return [...xs].sort((a, b) => b - a) }
export function one(xs: readonly number[]): readonly number[] { return [...xs].sort(() => 1) }
export function minus(xs: readonly number[]): readonly number[] { return [...xs].sort(() => -1) }
export function zero(xs: readonly number[]): readonly number[] { return [...xs].sort(() => 0) }
export function bool(xs: readonly number[]): readonly number[] { return [...xs].sort((a, b) => Number(a > b)) }
export function mod(xs: readonly number[]): readonly number[] { return [...xs].sort((a, b) => (a % 3) - (b % 3)) }
export function weird(xs: readonly number[]): readonly number[] { return [...xs].sort((a, b) => (a + b) % 2 === 0 ? 1 : -1) }
export function text(xs: readonly string[]): readonly string[] { return [...xs].sort((a, b) => a.length - b.length || (a < b ? -1 : 1)) }
export function keep(xs: readonly number[]): readonly number[] { return xs.toSorted((a, b) => b - a) }
export function undef(xs: readonly (number | undefined)[]): readonly (number | undefined)[] { return [...xs].sort((a, b) => (a ?? 0) - (b ?? 0)) }
export function dfltU(xs: readonly (string | undefined)[]): readonly (string | undefined)[] { return [...xs].sort() }
export function dfltN(xs: readonly number[]): readonly number[] { return [...xs].sort() }
export function dfltB(xs: readonly boolean[]): readonly boolean[] { return [...xs].sort() }
