/** T-P6-262: the parameter is a `void`, and the function reads it. Omitted it is `undefined`, and `tail(4, log(1))` gives it any value, so each
 * function that reads one is refused, and so is each caller. */
function tail(n: number, x?: void): number { return x === undefined ? n : 9 }
export function omitted(): number { return tail(4) }
export function given(): number { return tail(4, undefined) }
function maybe<T>(x?: T): number { return x === undefined ? 1 : 9 }
export function generic(): number { return maybe<void>() }
type Empty = void
function required(n: number, x: void): number { return x === undefined ? n : 9 }
export function omittedVoid(): number { return required(4) }
export function givenVoid(): number { return required(4, undefined) }
function alone(x: void): number { return x === undefined ? 1 : 9 }
export function onlyVoid(): number { return alone() }
function alias(n: number, x: Empty): number { return x === undefined ? n : 9 }
export function aliasedVoid(n: number): number { return alias(n) }
function two(n: number, x: void, y: void): number { return x === undefined && y === undefined ? n : 9 }
export function bothVoid(n: number): number { return two(n) }
export function lastVoid(n: number): number { return two(n, undefined) }
function voidFirst(n: number, x: void, a?: number, y?: undefined): number { return x === undefined && y === undefined ? (a === undefined ? n : n + a) : 9 }
export function voidThenOptional(n: number): number { return voidFirst(n) + voidFirst(n, undefined, 10) }
export function innerVoid(n: number): number {
  const f = (x: void): number => (x === undefined ? n : 9)
  return f() + f(undefined)
}
function appliedVoid(g: (n: number, x: void) => number, n: number): number { return g(n) }
export function parameterVoid(n: number): number { return appliedVoid((m, x) => (x === undefined ? m + 1 : 9), n) }
export function countdownVoid(n: number, x: void): number { return n <= 0 ? (x === undefined ? 0 : 9) : 1 + countdownVoid(n - 1) }
function checkedVoid(n: number, x: void): number {
  if (n > 5) throw n
  return x === undefined ? n : 9
}
export function throwingVoid(n: number): number { return checkedVoid(n) }

