/** T-P6-325: a `let` of a module that something writes stays refused, wherever the write stands. Each has its own way to be written. */
let assigned = 1
let added = 1
let counted = 1
let minus = 1
let listed = 1
let keyed = 1
let shorthand = 1
let looped = 1
let named = ""
let nullish: number | undefined = 1
let cast = 1
let deadCode = 1
let refusedCode = 1
let atLoad = 1
let inClass = 1
export let fromOutside = 1
let empty: number | undefined
var old = 1
let kept = 1

export function set(n: number): void {
  assigned = n
  added += n
  counted++
  --minus
  ;[listed] = [n]
  ;({ k: keyed } = { k: n })
  ;({ shorthand } = { shorthand: n })
  for (looped of [n]) void looped
  for (named in { n }) void named
  nullish ??= n
  ;(cast as number) = n
}
function neverCalled(): void {
  deadCode = 2
}
/** Refused itself. */
export function* gen(): Generator<number> {
  refusedCode = 2
  yield 1
}
atLoad = 2
export class Writer {
  static set(): void {
    inClass = 2
  }
}
export function own(kept: number): number {
  kept = kept + 1
  return kept
}
export const readAssigned = (): number => assigned
export const readDeadCode = (): number => deadCode
export const readFromOutside = (): number => fromOutside
export const readOld = (): number => old
export const readKept = (): number => kept
