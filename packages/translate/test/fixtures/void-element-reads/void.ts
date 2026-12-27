/** T-P6-262: the reads of `input.ts` where the element is `void`. A `void[]` may hold any value (`[1].map(log)` of a `log` that gives a number,
 * at `(n: number) => void`), so each function that reads one is refused, and `kept...` holds, counts or drops it. */
export function keptCount(ys: void[]): number { return ys.length }
export function keptCopy(ys: void[]): number { const zs = [...ys, ys[0]]; return zs.length }
export function keptDropped(ys: void[]): number { ys.find((y) => true); ys[0]; return ys.length }
export function keptResult(ys: void[]): void | undefined { return ys[0] }
export function keptPassed(ys: void[]): number { return held2(ys[0]) }
function held2(x: void): number { return [x].length }

export function popped(ys: void[]): number { const xs = [...ys]; const x = xs.pop(); return x === undefined ? xs.length : 9 }
export function indexed(ys: void[]): number { const x = ys[0]; return x === undefined ? 1 : 9 }
export function found(ys: void[]): number { const x = ys.find((y) => y === undefined); return x === undefined ? 1 : 9 }
export function foundChained(ys: void[] | undefined): number { const x = ys?.find((y) => y === undefined); return x === undefined ? 1 : 9 }

// The other reads of an element.
export function shifted(ys: void[]): number { const xs = [...ys]; const x = xs.shift(); return x === undefined ? xs.length : 9 }
export function inPlace(ys: void[]): number { return ys[0] === undefined ? 1 : 9 }
export function differs(ys: void[]): number { return ys[0] !== undefined ? 9 : 1 }
export function chained(ys: void[] | undefined): number { const x = ys?.[0]; return x === undefined ? 1 : 9 }
export function destructured(ys: void[]): number { const [x] = ys; return x === undefined ? 1 : 9 }
export function printed(ys: void[]): string { return `${ys[0]}` }
export function stored(ys: void[]): number { const zs = [ys[0], ys[1]]; return zs[0] === undefined ? zs.length : 9 }
export function reassigned(ys: void[]): number { let x: void | undefined = undefined; for (const y of ys) x = y; return x === undefined ? 1 : 9 }
export function result(ys: void[]): void | undefined { return ys[0] }
export function ofResult(ys: void[]): number { return result(ys) === undefined ? 1 : 9 }

// The type itself: an element, a parameter, an alias, a field.
type Nothing = void | undefined
interface Box { readonly f: void | undefined; readonly n: number }
export function elements(ys: (void | undefined)[]): number { return ys[0] === undefined ? ys.length : 9 }
export function aliased(ys: Nothing[]): number { return ys[0] === undefined ? ys.length : 9 }
function param(x: void | undefined): number { return x === undefined ? 1 : 9 }
export function passed(ys: void[]): number { return param(ys[0]) }
function optional(x?: void): number { return x === undefined ? 1 : 9 }
export function passedOptional(ys: void[]): number { return optional(ys[0]) }
export function field(ys: void[]): number { const b: Box = { f: ys[0], n: 1 }; return b.f === undefined ? b.n : 9 }

// An optional field whose alias admits `undefined`, a field read through `?.`, and a generic field bound to `void`.
interface OptionalBox { readonly f?: Nothing; readonly n: number }
interface Holder<T> { readonly v: T | undefined; readonly n: number }
function optionalBoxed(b: OptionalBox): number { return b.f === undefined ? b.n : 9 }
export function optionalField(ys: void[]): number { return optionalBoxed({ f: ys[0], n: 1 }) + optionalBoxed({ n: 2 }) }
export function chainedField(ys: void[]): number { const b: Box | undefined = ys.length > 0 ? { f: ys[0], n: 1 } : undefined; const x = b?.f; return x === undefined ? 1 : 9 }
export function genericField(ys: void[]): number { const b: Holder<void> = { v: ys[0], n: 1 }; return b.v === undefined ? b.n : 9 }

// A type parameter bound to `void`, and to `undefined`.
function first<T>(xs: readonly T[]): T | undefined { return xs[0] }
function firstIsAbsent<T>(xs: readonly T[]): boolean { return xs[0] === undefined }
export function firstOfVoids(ys: void[]): number { return first<void>(ys) === undefined ? 1 : 9 }
export function absentOfVoids(ys: void[]): boolean { return firstIsAbsent<void>(ys) }

// The value of an optional call of a `void` callback; the call runs, and its throw is Node's.
const boom = (n: number): void => {
  if (n > 5) throw n
}
const after = (cb: (() => void) | undefined): number => { const x = cb?.(); return x === undefined ? 1 : 9 }
const afterInPlace = (cb?: () => void): number => (cb?.() === undefined ? 1 : 9)
export function called(n: number): number { return after(n > 0 ? () => boom(n) : undefined) }
export function calledInPlace(n: number): number { return afterInPlace(n > 0 ? () => boom(n) : undefined) }

// The index and the callback of a read whose value is known still run.
const checked = (n: number): number => {
  if (n > 5) throw n
  return n
}
export function indexRuns(ys: void[], n: number): number { return ys[checked(n)] === undefined ? 1 : 9 }
export function callbackRuns(ys: void[], n: number): number { return ys.find((y) => checked(n) > 0 && y === undefined) === undefined ? 1 : 9 }
export function last(ys: void[]): number { const x = ys.at(-1); return x === undefined ? 1 : 9 }
export function heldValue(m: ReadonlyMap<string, void>): number { const x = m.get("a"); return x === undefined ? 1 : 9 }
