// T-P6-165: a call that omits a trailing optional parameter which holds only `undefined` passes `undefined` for it.

type Nothing = undefined

// `x?: void`, `x?: undefined` and an alias of it: omitted, and given.
function tail(n: number, x?: void): number { return x === undefined ? n : 9 }
export function omitted(): number { return tail(4) }
export function given(): number { return tail(4, undefined) }
function only(x?: undefined): number { return x === undefined ? 1 : 9 }
export function undef(): number { return only() }
function named(n: number, x?: Nothing): number { return x === undefined ? n : 9 }
export function aliased(n: number): number { return named(n) }

// The type parameter is bound to a type that holds only `undefined`, or to one that does not.
function maybe<T>(x?: T): number { return x === undefined ? 1 : 9 }
export function generic(): number { return maybe<void>() }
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
