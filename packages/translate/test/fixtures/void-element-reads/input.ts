// T-P6-155: an element `undefined` of an `undefined[]` and an absent one are one value, however the element is read. The same reads
// of a `void[]` are in `void.ts`: they are refused (T-P6-262).

// The functions of the finding.
export function popped(ys: undefined[]): number { const xs = [...ys]; const x = xs.pop(); return x === undefined ? xs.length : 9 }
export function indexed(ys: undefined[]): number { const x = ys[0]; return x === undefined ? 1 : 9 }
export function found(ys: undefined[]): number { const x = ys.find((y) => y === undefined); return x === undefined ? 1 : 9 }
export function foundUndef(ys: undefined[]): number { const x = ys.find((y) => y === undefined); return x === undefined ? 1 : 9 }
export function foundChained(ys: undefined[] | undefined): number { const x = ys?.find((y) => y === undefined); return x === undefined ? 1 : 9 }
export function foundChainedUndef(ys: undefined[] | undefined): number { const x = ys?.find((y) => y === undefined); return x === undefined ? 1 : 9 }
export function foundDiscarded(ys: undefined[]): number { ys.find((y) => y === undefined); return ys.length }

// The other reads of an element.
export function shifted(ys: undefined[]): number { const xs = [...ys]; const x = xs.shift(); return x === undefined ? xs.length : 9 }
export function inPlace(ys: undefined[]): number { return ys[0] === undefined ? 1 : 9 }
export function differs(ys: undefined[]): number { return ys[0] !== undefined ? 9 : 1 }
export function chained(ys: undefined[] | undefined): number { const x = ys?.[0]; return x === undefined ? 1 : 9 }
export function destructured(ys: undefined[]): number { const [x] = ys; return x === undefined ? 1 : 9 }
export function printed(ys: undefined[]): string { return `${ys[0]}` }
export function stored(ys: undefined[]): number { const zs = [ys[0], ys[1]]; return zs[0] === undefined ? zs.length : 9 }
export function reassigned(ys: undefined[]): number { let x: undefined = undefined; for (const y of ys) x = y; return x === undefined ? 1 : 9 }
export function result(ys: undefined[]): undefined { return ys[0] }
export function ofResult(ys: undefined[]): number { return result(ys) === undefined ? 1 : 9 }

// The type itself: an element, a parameter, an alias, a field.
type Nothing = undefined
interface Box { readonly f: undefined; readonly n: number }
export function elements(ys: (undefined)[]): number { return ys[0] === undefined ? ys.length : 9 }
export function aliased(ys: Nothing[]): number { return ys[0] === undefined ? ys.length : 9 }
function param(x: undefined): number { return x === undefined ? 1 : 9 }
export function passed(ys: undefined[]): number { return param(ys[0]) }
function optional(x?: undefined): number { return x === undefined ? 1 : 9 }
export function passedOptional(ys: undefined[]): number { return optional(ys[0]) }
export function field(ys: undefined[]): number { const b: Box = { f: ys[0], n: 1 }; return b.f === undefined ? b.n : 9 }

// An optional field that is a `void`, which is held, a field read through `?.`, and a generic field bound to `undefined`.
type Held = void | undefined
interface OptionalBox { readonly f?: Held; readonly n: number }
interface Holder<T> { readonly v: T | undefined; readonly n: number }
function optionalBoxed(b: OptionalBox): number { return [b.f].length + b.n }
export function optionalField(ys: undefined[]): number { return optionalBoxed({ f: ys[0], n: 1 }) + optionalBoxed({ n: 2 }) }
export function chainedField(ys: undefined[]): number { const b: Box | undefined = ys.length > 0 ? { f: ys[0], n: 1 } : undefined; const x = b?.f; return x === undefined ? 1 : 9 }
export function genericField(ys: undefined[]): number { const b: Holder<undefined> = { v: ys[0], n: 1 }; return b.v === undefined ? b.n : 9 }

// A type parameter bound to `undefined`, and to `undefined`.
function first<T>(xs: readonly T[]): T | undefined { return xs[0] }
function firstIsAbsent<T>(xs: readonly T[]): boolean { return xs[0] === undefined }
export function firstOfVoids(ys: undefined[]): number { return first<undefined>(ys) === undefined ? 1 : 9 }
export function firstOfUndefs(ys: undefined[]): number { return first<undefined>(ys) === undefined ? 1 : 9 }
export function absentOfVoids(ys: undefined[]): boolean { return firstIsAbsent<undefined>(ys) }
export function absentOfUndefs(ys: undefined[]): boolean { return firstIsAbsent<undefined>(ys) }

// The value of an optional call of a `undefined` callback; the call runs, and its throw is Node's.
const boom = (n: number): undefined => {
  if (n > 5) throw n
  return undefined
}
const after = (cb: (() => undefined) | undefined): number => { const x = cb?.(); return x === undefined ? 1 : 9 }
const afterInPlace = (cb?: () => undefined): number => (cb?.() === undefined ? 1 : 9)
export function called(n: number): number { return after(n > 0 ? () => boom(n) : undefined) }
export function calledInPlace(n: number): number { return afterInPlace(n > 0 ? () => boom(n) : undefined) }

// The index and the callback of a read whose value is known still run.
const checked = (n: number): number => {
  if (n > 5) throw n
  return n
}
export function indexRuns(ys: undefined[], n: number): number { return ys[checked(n)] === undefined ? 1 : 9 }
export function callbackRuns(ys: undefined[], n: number): number { return ys.find((y) => checked(n) > 0 && y === undefined) === undefined ? 1 : 9 }

// A `void` that is held (T-P6-262): the read gives one whatever is there, and the program goes on.
function given(x: void): number { return [x].length }
export function heldIndex(ys: void[]): number { const x = ys[0]; return [x].length }
export function heldDeclared(ys: void[]): number { const x: void = ys[0]; return [x].length }
export function heldInPlace(ys: void[]): number { return [ys[0], ys[1]].length + given(ys[2]) }
export function heldPopped(ys: void[]): number { const xs = [...ys]; const x = xs.pop(); return [x].length + xs.length }
export function heldFound(ys: void[]): number { const x = ys.find((y) => false); return [x].length }
export function heldAssigned(ys: void[]): number { let x: void = undefined; x = ys[0]; return [x].length }
export function heldUnset(ys: void[]): number { let x: void; if (ys.length > 0) x = undefined; return [ys].length }
export function heldDestructured(ys: void[]): number { const [x] = ys; return [x].length }
export function heldChained(ys: void[] | undefined): number { const x = ys?.[0]; return [x].length }
export function heldFoundChained(ys: void[] | undefined): number { const x = ys?.find((y) => false); return [x].length }
