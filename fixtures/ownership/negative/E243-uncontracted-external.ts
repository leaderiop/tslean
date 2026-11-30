/**
 * R-External (spec 007 §9): a value is handed to an external whose contract declares no
 * `modifies` clause.
 *
 * JS: the host's `sink` may write `box.v = 2`, so `handOff()` returns 2. A naive translation
 * assumes the external is pure and returns 1.
 *
 * TSL-E309 has no producer yet (T-P3-10 wires R-External). The counterexample is refused today
 * because an ambient declaration has no value in the program (TSL-E243), and the caller with
 * TSL-E217.
 */

export interface Box {
  v: number
}

declare function sink(b: Box): void

export const handOff = (): number => {
  const box: Box = { v: 1 }
  sink(box)
  return box.v
}
