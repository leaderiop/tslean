import { call, give, keep } from "tsl-shapes"

// T-P6-490: what the project does to built-ins, in each way that asks the checker. A lost read must not hide a write: the readers
// below are refused for what is changed here, and every other reader too where nobody knows what the code does.
export const patch = (): void => {
  (Number as any).isInteger = 1
  ;(Map.prototype as any).has = 1
  ;(Object as any).setPrototypeOf(Intl, null)
  call(Number)
  keep(String)
  keep(TextDecoder)
  ;(Error as any).stackTraceLimit = 10
}
export const stored = [Number]
export function onAnyType<T extends object>(o: T): void { (o as any).isInteger = 1 }
export function onAnyKey<T extends { isInteger: unknown }>(o: T, k: string): void { (o as any)[k] = 1 }
export function onNodesName(o: { readonly URL: object }): void { (o.URL as any).x = 1 }
export function onAnyNames(o: Record<string, unknown>, from: object): void { Object.assign(o, from) }
export function onBoth(o: { readonly a: number } & { readonly b: number }): void { (o as any).c = 1 }
export function onEither(k: "trim" | "at"): void { (give<{ trim: number } | { trim: string }>() as any)[k] = 1 }
export const inLists = (xs: number[], pair: readonly [number, number]): boolean => xs.includes(Math as any) || pair.includes(Math as any)
export const shorthand = (): void => { const isFinite = 1; Object.assign(Number, { isFinite }) }
// The checker cannot write the type of `1e999`, nor the union with it.
export const infinite = (n: number): string => String(n > 1 ? 1e999 : undefined) + String(1e999)
// T-P6-653: only classes of the program inherit from `Error`, and each is only thrown, so a read under a key is asked whether its object can be one.
class Fault extends Error {}
const Slip = class extends Error {}
export const fault = (): never => { throw new Fault("no") }
export const slip = (): never => { throw new Slip("no") }
export const ofRecord = (r: Readonly<Record<string, any>>, k: string): boolean => r[k] === 1
export const ofEach = <T extends Readonly<Record<string, number>>>(r: T, k: string): boolean => r[k] === 1

// Refused: what each uses is changed above.
export const whole = (n: number): boolean => Number.isInteger(n)
export const finite = (n: number): boolean => Number.isFinite(n)
export const held = (m: ReadonlyMap<string, number>): boolean => m.has("a")
// Not changed.
export const size = (n: number): number => Math.abs(n)
export const upper = (s: string): string => s.toUpperCase()
interface Point { readonly x: number; readonly y?: number }
export const x = (p: Point): number => p.x
export const y = (p: Point): number => p.y ?? 0
export const under = (r: Readonly<Record<string, number>>, k: string): number => r[k] ?? 0
export const SEVEN = Math.abs(-7)
export const seven = (): number => SEVEN
