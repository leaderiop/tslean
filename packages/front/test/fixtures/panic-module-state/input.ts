/** T-P6-321: what the analysis of module state asks the checker beside code the model does not run (`q: any`). Swept with a
 * checker panic at each of its reads: state that is refused stays refused. */
import * as own from "./input.ts"

const K = { x: 1 }
export const readK = (): number => K.x
const M = { x: 1 }
export const readM = (): number => M.x
const T = { a: 1, b: "b" }
export const readT = (): number => T.a
const UNITS: readonly (readonly [string, number])[] = [["s", 1], ["m", 60]]
export const readUnits = (): number => UNITS.length
const LIST = [1, 2]
export const readList = (): number => LIST.length
let cur = K

class Cart {
  n = 0
  add(by: number): void {
    this.n += by
  }
}
// A member of the program whose name is one of the library's.
export function named(c: Cart): number {
  const q: any = 1
  void q
  c.add(1)
  return LIST.length
}
// A pattern that gives out primitives only.
export function taken(): number {
  const q: any = 1
  void q
  let n = 0
  for (const [, size] of UNITS) n += size
  return n
}
// A copy of a constant that holds primitives only.
export function copied(): object {
  const q: any = 1
  void q
  return { ...T }
}
// A store by a shorthand of a pattern.
export function stored(): void {
  const q: any = 1
  void q
  ;({ cur } = { cur: K })
}
// A value that may be a function, beside a second name of state.
export function either(f: number | ((o: { x: number }) => void)): number {
  const q: any = 1
  void q
  const m = M
  return f === 1 ? m.x : 0
}
// What writes the state the others hand on.
export function written(o: any): void {
  o.x = 2
}
// A member of a namespace object that a client can get.
export const again = { read: own.readK }
const G = { x: 1 }
export const readG = (): number => G.x
// A function that gives an object to who calls it.
export function gives(): { x: number } {
  const q: any = 1
  void q
  return G
}
const H = { x: 1 }
export const readH = (): number => H.x
// Built-ins that give a function its `this`, by a name in brackets, and one that gives none.
export function handed(f: (this: { x: number }, n: number) => number): number {
  const q: any = 1
  void q
  Array["from"]([1], f, H)
  return Math["max"](1, 2)
}
// A built-in that gives a function its `this`, handed on as a value.
export function chooser(): unknown {
  const q: any = 1
  void q
  return Array.from
}
// A member by a key that can be any string, of a value of two types.
export function byKey(o: Record<string, number> | Record<string, string>, k: string): number | string | undefined {
  const q: any = 1
  void q
  return o[k]
}
const P = { x: 1 }
export const readP = (): number => P.x
// Values whose type shows no function (T-P6-560): a member that the library runs; a member with a name that the source does not show, beside
// a member asked for on a text; a result of the library.
export function runs(t: string): object {
  const q: any = 1
  void q
  return { toString: t as any as null, p: [1].concat(P as any) }
}
export function hides(s: string, key: string, list: readonly number[]): unknown {
  const q: any = 1
  void q
  return [{ [key]: list }, s.concat(P as any)]
}
export function results(n: number): string {
  const q: any = 1
  void q
  return Math.max(n, 1).toString(P as any)
}
// It has no constructor function, for nothing gives `open` a value: what its construction does with the instance is asked of the source.
export class Unbuilt {
  readonly open!: number
  readonly first = 1
  readonly second = this.first + 1
}
