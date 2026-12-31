/** T-P6-325: a `let` of a module that nothing writes. */
let limit = 10
export let shown = 5
export let list: readonly number[] = [1, 2, 3]
let wide: number | undefined = 4
let nothing: string | undefined = undefined
export let double = (n: number): number => n * 2
let first = 1, second = first + 1
let later: number
/** Another variable of the same name is written. */
function ownLimit(): number {
  let limit = 1
  limit += 1
  return limit
}
export function readLimit(): number { return limit }
export function sumLimits(): number { return limit * 100 + ownLimit() }
export function readList(): number { return list.length + (list[1] ?? 0) }
export function readWide(): number { return wide ?? 0 }
export function readNothing(): string { return nothing ?? "none" }
export function callLet(): number { return double(shown) }
export function readBoth(): number { return first * 10 + second }
let option: { readonly x: number } | undefined = { x: 5 }
let pair = [1, 2] as const
let nan = Number.NaN
let negative = -0
let either: string | number = "text"
/** It reads a `let` whose line comes later. */
export let adds = function (n: number): number { return n + base }
let base = 10
export function readOption(): number { return option === undefined ? 0 : option.x }
export function readPair(): number { return pair[0] * 10 + pair[1] }
export function readNaN(): number { return nan }
export function readNegative(): number { return negative }
export function readEither(): number { return typeof either === "string" ? either.length : either }
export function callAdds(): number { return adds(1) }
