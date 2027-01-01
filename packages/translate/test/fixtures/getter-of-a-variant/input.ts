import { A, B, C, CZ, Sub, T, both, field, made } from "./classes.ts"
import type { AskX, Plain, Z } from "./classes.ts"
// Accepted, and what Node gives.
export const ofNew = (n: number): number => field(made(n))
export const ofLocal = (n: number): number => { const r: A | B = n > 1 ? new A() : new B(); return r.tag === "a" ? r.v + n : r.w }
export const ofLiteral = (n: number): number => field({ tag: "b", w: n })
export const ofList = (n: number): number => [new A(), made(n), new B()].reduce((sum, r) => sum + field(r), 0)
export const ofSwitch = (n: number): number => { const r = made(n); switch (r.tag) { case "a": return r.v; case "b": return r.w } }
export const ofOther = (n: number): number => { const r: A | T = n > 0 ? new A() : new T(); return r.tag === "t" ? r.twice : r.v }
const plain = (p: Plain): number => (p.tag === "a" ? p.v : p.w)
export const toPlain = (n: number): number => plain(made(n))
export const toClass = (n: number): number => { const r = made(n); const a: A | undefined = r.tag === "a" ? r : undefined; return a === undefined ? 0 : a.v }
const ofSub = (r: Sub | B): number => (r.tag === "a" ? r.v + r.d : r.w)
export const inherited = (n: number): number => ofSub(new B()) + n
export const together = (n: number): number => both(new CZ()) + n
export const togetherLiteral = (n: number): number => both({ v: n, z: 2, x: 3 })
export const twoClasses = (n: number): number => { const k: C & CZ = new CZ(); return k.v + k.z + n }
// A spread copies own keys only, so `x` is the one written here.
export const spreadOver = (n: number): number => { const k: C & Z = new CZ(); const o = { x: n }; const s = { ...o, ...k }; return s.x + s.z }
const askV = (p: Pick<AskX, "v">): number => p.v
export const toLess = (n: number): number => { const k: C & Z = new CZ(); return askV(k) + n }
