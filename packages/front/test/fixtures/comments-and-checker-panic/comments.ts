/** Comments that are no specification, beside some that are (T-P6-326). */
export function ignored(n: number): number {
  //@ts-ignore
  const text: string = n
  return n
}

//@ts-ignore
export function above(n: number): number {
  return n
}

//@ requires n > 0
//@ts-ignore
//@ ensures __result > 0
export function between(n: number): number {
  return n
}

//@Component({ name: "x" })
//@jsx h
//@todo rename
export function tagged(n: number): number {
  return n
}
//@internal
