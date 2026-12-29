// code: reports TSL-E260
//@ require n > 0
export function e260(n: number): number { return n }
// code: reports TSL-E261
export function e261(n: number): number {
  //@ requires n > 0
  return n
}
// code: reports TSL-E262
//@ ensures __result > "a"
export function e262(n: number): number { return n }
// code: reports TSL-E263
//@ ensures __result > 0
export function e263(__result: number): number { return __result }
