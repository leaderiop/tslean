// T-P6-846: a value that contains itself. The type of each is a finite tree in the model; `c:callers` says that no caller hands in a ring. Each way in which
// the program could make one is refused.
export interface Link { readonly v: number; next: Link | null }
export interface Tree { readonly v: number; readonly kids: Tree[] }
/** It ends for each `l` that is no ring. */
export const last = (l: Link): number => { let c = l; while (c.next !== null) c = c.next; return c.v }
/** The same value twice is no ring, and nothing asks whether it is the same. */
export interface Pair { readonly a: Link; readonly b: Link }
export const twice = (x: Link): Pair => ({ a: x, b: x })

export const fieldLater = (): Link => { const a: Link = { v: 1, next: null }; a.next = a; return a }
export const fieldOfTwo = (): Link => { const a: Link = { v: 1, next: null }; const b: Link = { v: 2, next: a }; a.next = b; return a }
export const fieldOfParameter = (a: Link): Link => { a.next = a; return a }
export const listInItself = (): Tree => { const kids: Tree[] = []; const t: Tree = { v: 1, kids }; kids.push(t); return t }
export const ownList = (): Tree => { const t: Tree = { v: 1, kids: [] }; t.kids.push(t); return t }
export const elementLater = (): Tree => { const kids: Tree[] = []; const t: Tree = { v: 1, kids }; kids[0] = t; return t }
export const getter = (): Link => { const a: Link = { v: 1, get next(): Link { return a } } as Link; return a }
export interface Lazy { readonly v: number; readonly next: () => Lazy }
export const closure = (): Lazy => { const a: Lazy = { v: 1, next: () => a }; return a }
export const assigned = (): Link => { const a: Link = { v: 1, next: null }; Object.assign(a, { next: a }); return a }
export const mapInItself = (): Map<string, unknown> => { const m = new Map<string, unknown>(); m.set("a", m); return m }
export class Held { readonly self: Held; constructor() { this.self = this } }
export const atTop: Link = { v: 1, next: null }
atTop.next = atTop
// Whether two fields are one object.
export const isSame = (p: Pair): boolean => p.a === p.b
export const isOther = (p: Pair): boolean => p.a !== p.b
export const isAmong = (xs: readonly Link[], x: Link): boolean => xs.includes(x)
