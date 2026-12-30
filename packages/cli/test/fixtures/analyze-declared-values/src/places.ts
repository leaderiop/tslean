// A contract that nothing reads, between a function and what it is written at. The function that holds it, or the one below, gets no counterexample.
export const inner =
  //@ requires n >= 1
  /* why */
  (n: number): number => { return n }
export function constBelow(n: number): number {
  //@ requires n >= 1
  const m = n
  return m
}
export const constInArrow = (n: number): number => {
  //@ requires n >= 1
  const m = n
  return m
}
export function free(n: number): number { return n }
