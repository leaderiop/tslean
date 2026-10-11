// Loads in Node: a lambda that is only stored (alone, in a record, behind an alias) is not run, so reading `LATER` in it is no
// dead-zone read at load. The shapes are translated; no Lean value is claimed (a function-valued constant has none).
export const F = (x: number): number => x + LATER
export const G = F
export const REC = { g: (x: number): number => x + LATER, n: 1 }
export function addLater(x: number): number {
  return x + LATER
}
export const H = addLater
export const LATER: number = 5
// A function declaration is hoisted: reading it above its declaration is no dead zone (the arrow-const case is T-OUT-16's: it stays refused).
export const HOISTED_VALUE = hoisted
export function hoisted(x: number): number {
  return x + 1
}
