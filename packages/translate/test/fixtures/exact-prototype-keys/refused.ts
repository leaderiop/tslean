/* T-P6-812: an object of a class is held at an interface that does not name the class, and then converted to a type with an optional
 * name that the class has on its prototype. Node finds it there; the model would say that it is absent. */
import { Arg, Getter, Hidden, Method, Plain, askM, askMZ, askZ, made } from "./classes.ts"
import type { M, N, Z } from "./classes.ts"

export const method = (_l: number): number => { const k: N = new Method(); return askM(k) }
export const getter = (_l: number): number => { const k: N = new Getter(); return askZ(k) }
export const hidden = (_l: number): number => { const k: N = new Hidden(); return askM(k) }
export const secondName = (_l: number): number => { const k: N = new Method(); return askMZ(k) }
export const toLocal = (_l: number): number => { const k: N = new Getter(); const z: Z = k; return z.z ?? 7 }
export const ofFunction = (_l: number): number => askM(made())
const twice = (n: number): N => (n > 0 ? twice(n - 1) : new Arg(n))
export const ofRecursion = (l: number): number => askM(twice(l))
const early = (n: number): N => { if (n > 0) return new Method(); return { n } }
export const ofEarlyReturn = (l: number): number => askM(early(l))
export const chosen = (l: number): number => { const k: N = l > 5 ? { n: 1 } : new Method(); return askM(k) }
export const chosenFirst = (l: number): number => { const k: N = l > 0 ? new Method() : { n: 1 }; return askM(k) }
export const ofTwoClasses = (l: number): number => { const k: N = l > 5 ? new Plain() : new Method(); return askM(k) }
export const ofTwoClassesFirst = (l: number): number => { const k: N = l > 0 ? new Method() : new Plain(); return askM(k) }
export const writtenLater = (_l: number): number => { let k: N = { n: 1 }; k = new Method(); return askM(k) }
export const throughNames = (_l: number): number => { const a: N = new Method(); const b: N = a; const c: N = b; return askM(c) }
export const perhaps = (l: number): number => { const k: N | undefined = l > 5 ? undefined : new Method(); return k === undefined ? 0 : askM(k) }
export const returned = (_l: number): number => { const give = (): M => { const k: N = new Method(); return k }; return askM(give()) }
export const givenFunction = (_l: number): number => { const give: () => M = (): N => new Method(); return askM(give()) }
export const givenFunctionLocal = (_l: number): number => { const give: () => M = (): N => { const k: N = new Method(); return k }; return askM(give()) }
export const givenFunctionTwo = (l: number): number => { const give: () => M = (): N => { if (l > 5) return new Plain(); return new Method() }; return askM(give()) }
export const inField = (_l: number): number => { const k: N = new Method(); const box: { readonly in: M } = { in: k }; return askM(box.in) }
/* Records with no tag. */
type Open = { readonly n: number } | { readonly n: number; readonly m: () => number }
export const asked = (_l: number): number => { const k: N = new Method(); const o: Open = k; return "m" in o ? 8 : 7 }
