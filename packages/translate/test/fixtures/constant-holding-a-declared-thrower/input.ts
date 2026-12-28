/** T-P6-351: a constant that holds a function which throws a declared type (`Bad`) is stated at that type, and so is every use of it. */
import { heldElsewhere } from "./elsewhere.ts"

interface Bad { readonly code: number }
type Step = (n: number) => number

const strict = (n: number): number => {
  const bad: Bad = { code: n }
  if (n < 0) throw bad
  return n
}
const strictToo = (n: number): number => {
  const bad: Bad = { code: n - 10 }
  if (n < 1) throw bad
  return n * 2
}
const plain: Step = (n) => n + 4
const apply = (f: Step, n: number): number => f(n)

const held: Step = strict
const again: Step = held
const maybe: Step | undefined = strict
const orNull: Step | null = strictToo
const list: readonly Step[] = [strict, strictToo]
const withPlain: readonly Step[] = [plain, strict]
const lambdas: readonly Step[] = [(n) => strict(n) + 1, (n) => held(n) + 2]
const byName: ReadonlyMap<string, Step> = new Map([["a", strict]])
// The function is written in the constant.
const written: Step | undefined = (n) => {
  const bad: Bad = { code: n }
  if (n < 0) throw bad
  return n + 6
}
const writtenOrNull: Step | null = (n) => {
  const bad: Bad = { code: n }
  if (n < 0) throw bad
  return n + 7
}
const writtenList: readonly Step[] = [(n) => {
  const bad: Bad = { code: n - 1 }
  if (n < 0) throw bad
  return n + 8
}, strict]

export function direct(n: number): number { return held(n) + 1 }
export function alias(n: number): number { return again(n) + 1 }
export function far(n: number): number { return heldElsewhere(n) + 1 }
export function narrowed(n: number): number { return maybe === undefined ? 0 : maybe(n) }
export function optional(n: number): number { return maybe?.(n) ?? 0 }
export function nullable(n: number): number { return orNull === null ? 0 : orNull(n) }
export function second(n: number): number { const g = list[1]; return g === undefined ? 0 : g(n) }
export function mixedIn(n: number): number { const g = withPlain[n < 5 ? 1 : 0]; return g === undefined ? 0 : g(n) }
export function lambda(n: number): number { const g = lambdas[1]; return g === undefined ? 0 : g(n) }
export function looked(n: number): number { const g = byName.get("a"); return g === undefined ? 0 : g(n) }
export function passed(n: number): number { return apply(held, n) + 1 }
export function inLocal(n: number): number { const g = held; return g(n) }
export function chosen(n: number): number { const g = n < 5 ? held : plain; return g(n) }
export function mapped(n: number): number { return [n, n + 1].map((x) => held(x)).length }
export function caught(n: number): number { try { return held(n) } catch { return -7 } }
export function caughtNarrowed(n: number): number { try { return maybe === undefined ? 0 : maybe(n) } catch { return -7 } }
export function throwsToo(n: number): number { const bad: Bad = { code: 9 }; if (n > 9) throw bad; return held(n) }
export const writtenDirect = (n: number): number => written(n) * 2
export function writtenTested(n: number): number { return writtenOrNull === null ? 0 : writtenOrNull(n) }
export function writtenInList(n: number): number { const g = writtenList[0]; return g === undefined ? 0 : g(n) }
