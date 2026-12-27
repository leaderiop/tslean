// T-P6-165, T-P6-199: a call that omits a trailing parameter which holds only `undefined` passes `undefined` for it.

type Nothing = undefined

// `x?: undefined` and an alias of it: omitted, and given.
function tail(n: number, x?: undefined): number { return x === undefined ? n : 9 }
export function omitted(): number { return tail(4) }
export function given(): number { return tail(4, undefined) }
function only(x?: undefined): number { return x === undefined ? 1 : 9 }
export function undef(): number { return only() }
function named(n: number, x?: Nothing): number { return x === undefined ? n : 9 }
export function aliased(n: number): number { return named(n) }

// The type parameter is bound to a type that holds only `undefined`, or to one that does not.
function maybe<T>(x?: T): number { return x === undefined ? 1 : 9 }
export function genericUndef(): number { return maybe<undefined>() }
export function genericNumber(): number { return maybe<number>() + maybe<number>(3) }

// Beside another optional parameter, before and after it: each omitted parameter gets the value of its own type.
function after(n: number, a?: number, x?: undefined): number { return x === undefined ? (a === undefined ? n : n + a) : 9 }
export function afterBoth(n: number): number { return after(n) }
export function afterOne(n: number): number { return after(n, 10) }
function before(n: number, x?: undefined, a?: number): number { return x === undefined ? (a === undefined ? n : n + a) : 9 }
export function beforeBoth(n: number): number { return before(n) }
export function beforeOne(n: number): number { return before(n, undefined) }

// The callee is a local function, a function parameter, or an optional one.
export function inner(n: number): number {
  const f = (x?: undefined): number => (x === undefined ? n : 9)
  return f() + f(undefined)
}
function applied(g: (n: number, x?: undefined) => number, n: number): number { return g(n) }
export function parameter(n: number): number { return applied((m, x) => (x === undefined ? m + 1 : 9), n) }
function appliedMaybe(n: number, g?: (x?: undefined) => number): number { return g === undefined ? n : g() }
export function optional(n: number): number { return appliedMaybe(n, (x) => (x === undefined ? 5 : 9)) + appliedMaybe(n) }

// The omitted value is returned, and a call of a function by itself omits it.
function same(x?: undefined): undefined { return x }
export function returned(): boolean { return same() === undefined }
export function countdown(n: number, x?: undefined): number { return n <= 0 ? (x === undefined ? 0 : 9) : 1 + countdown(n - 1) }

// The callee throws.
function checked(n: number, x?: undefined): number {
  if (n > 5) throw n
  return x === undefined ? n : 9
}
export function throwing(n: number): number { return checked(n) }

// T-P6-199: TypeScript also lets a call omit a trailing required parameter of type `void`. The callee holds it and does not read it: a
// reader of it is refused (`void-read.ts`, T-P6-262).
type Empty = void
function required(n: number, x: void): number { return [x].length + n }
export function omittedVoid(): number { return required(4) }
export function givenVoid(): number { return required(4, undefined) }
function alone(x: void): number { return [x].length }
export function onlyVoid(): number { return alone() }
function alias(n: number, x: Empty): number { return [x].length + n }
export function aliasedVoid(n: number): number { return alias(n) }
function two(n: number, x: void, y: void): number { return [x, y].length + n }
export function bothVoid(n: number): number { return two(n) }
export function lastVoid(n: number): number { return two(n, undefined) }
function voidFirst(n: number, x: void, a?: number, y?: undefined): number { return y === undefined ? [x].length + (a === undefined ? n : n + a) : 9 }
export function voidThenOptional(n: number): number { return voidFirst(n) + voidFirst(n, undefined, 10) }
export function innerVoid(n: number): number {
  const f = (x: void): number => [x].length + n
  return f() + f(undefined)
}
function appliedVoid(g: (n: number, x: void) => number, n: number): number { return g(n) }
export function parameterVoid(n: number): number { return appliedVoid((m, x) => [x].length + m, n) }
export function countdownVoid(n: number, x: void): number { return n <= 0 ? [x].length : 1 + countdownVoid(n - 1) }
function checkedVoid(n: number, x: void): number {
  if (n > 5) throw n
  return [x].length + n
}
export function throwingVoid(n: number): number { return checkedVoid(n) }
function many<T>(x?: T): number { return [x].length }
export function genericVoid(): number { return many<void>() }

// Every argument given: the test cuts the last one from the TSIR, which no type-checked call can omit.
function nulled(n: number, x: null): number { return x === null ? n : 9 }
export function givenNull(): number { return nulled(4, null) }
function plain(n: number, x: number): number { return n + x }
export function givenNumber(): number { return plain(4, 5) }
