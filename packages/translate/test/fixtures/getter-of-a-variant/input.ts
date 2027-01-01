import { A, B, C, CZ, Priv, Sub, T, both, field, made, ofPoint, withPoint } from "./classes.ts"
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
// One object as its class, where the getter is code that runs, and as the union.
export const twoViews = (n: number): number => { const a = new A(); const u: A | B = n > 0 ? a : new B(); return a.twice + field(u) }
export const ofThree = (n: number): number => { const r: A | T | B = n > 1 ? new A() : n > 0 ? new T() : new B(); return r.tag === "a" ? r.v : r.tag === "t" ? r.twice : r.w }
const privately = (r: Priv | B): number => (r.tag === "p" ? r.v : r.w)
export const ofPrivate = (n: number): number => privately(n > 0 ? new Priv() : new B())
// The subclass implements the abstract getter with a field, which the record holds.
export const implemented = (n: number): number => withPoint({ tag: "s", v: n, x: 3, z: 2 }) + ofPoint(new B())
