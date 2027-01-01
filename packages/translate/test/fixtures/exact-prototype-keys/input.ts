/* T-P6-812: the same conversions, where the class of the object has no such name on its prototype, or the value is no object of a class. */
import { Getter, Method, OnClass, Plain, askM, askZ, plainly } from "./classes.ts"
import type { M, N } from "./classes.ts"

export const plain = (_l: number): number => { const k: N = new Plain(); return askM(k) }
export const otherMethod = (_l: number): number => { const k: N = new Method(); return askZ(k) }
export const otherGetter = (_l: number): number => { const k: N = new Getter(); return askM(k) }
export const onClass = (_l: number): number => { const k: N = new OnClass(); return askM(k) }
export const literal = (l: number): number => { const k: N = { n: l }; return askM(k) }
export const copied = (_l: number): number => { const k: N = { ...new Method() }; return askM(k) }
export const copiedLocal = (_l: number): number => { const k: N = new Method(); const c: M = { ...k }; return askM(c) }
export const ofFunction = (_l: number): number => askM(plainly())
export const givenFunction = (_l: number): number => { const give: () => M = (): N => new Plain(); return askM(give()) }
type Open = { readonly n: number } | { readonly n: number; readonly m: () => number }
export const asked = (_l: number): number => { const k: Open = new Plain(); return "m" in k ? 8 : 7 }
