// T-P6-846: each way in which the program could make such an object itself is refused.
class Counts extends Map<string, number> { override get(k: string): number { return super.get(k) ?? 0 } }
export const ofSubclass = (): number | undefined => new Counts().get("a")
const Expressed = class extends Map<string, number> {}
export const ofClassExpression = (): number => new Expressed().size
export const ofPrototype = (): number => { const m = new Map<string, number>(); Object.setPrototypeOf(m, Counts.prototype); return m.size }
export const ofConstruct = (): number => (Reflect.construct(Map, [], Counts) as Map<string, number>).size
export const ofAssign = (): number | undefined => Object.assign(new Map<string, number>(), { get: () => 7 }).get("a")
export const ofWrite = (): number => { const d = new Date(1); d.getTime = () => 7; return d.getTime() }
export const ofDefine = (): number => { const s = new Set([1]); Object.defineProperty(s, "size", { value: 9 }); return s.size }
export const ofLiteral = (): number => dateOf({ ...new Date(1) } as Date)
const dateOf = (d: Date): number => d.getTime()
// A function that is accepted gets such an object from one that is refused: no caller outside the program is needed.
export const neverThere = (m: ReadonlyMap<string, number>): boolean => m.has("a") || m.get("a") === undefined
export const ofRefusedCode = (): boolean => neverThere(new Counts())
// What a class of the program could do with a method or a getter of a subclass.
export class A { readonly n: number; constructor(n: number) { this.n = n } f(): number { return 1 } get g(): number { return this.n } }
export const method = (a: A): number => a.f()
export const getter = (a: A): number => a.g
// The types of a library that have no model.
export const weakMap = (m: WeakMap<object, number>, k: object): boolean => m.has(k)
export const errorText = (e: Error): string => e.message
export const regExp = (r: RegExp): boolean => r.test("a")
export const promise = async (p: Promise<number>): Promise<number> => await p
export const promiseLike = async (p: PromiseLike<number>): Promise<number> => await p
export const iterable = (xs: Iterable<number>): number => [...xs].length
export const iterator = (xs: Iterator<number>): boolean => xs.next().done === true
export const arrayLike = (xs: ArrayLike<number>): number => xs.length
export const typedArray = (xs: Uint8Array): number => xs.length
export const buffer = (b: ArrayBuffer): number => b.byteLength
export const url = (u: URL): string => u.href
