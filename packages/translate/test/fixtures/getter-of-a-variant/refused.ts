import { Equal } from "effect"
import { A, B, C, CZ, T, made } from "./classes.ts"
import type { Asks, AskX, Z } from "./classes.ts"
// Each asks for what the record does not hold, or for its keys, and gives another value than 7 in Node.
const asks = (p: Asks): number => (p.tag === "a" ? (p.twice ?? 7) : 0)
const askX = (p: AskX): number => p.x ?? 7
export const read = (n: number): number => { const r = made(n); return r.tag === "a" ? r.twice : 0 }
const common = (r: A | T): number => r.twice
export const readCommon = (_: number): number => common(new A())
const commonKey = (r: A | T): number => r["twice"]
export const readCommonKey = (_: number): number => commonKey(new A())
const maybe = (r: A | T | undefined): number => r?.twice ?? 7
export const readMaybe = (_: number): number => maybe(new A())
const pattern = ({ twice }: A | T): number => twice
export const readPattern = (_: number): number => pattern(new A())
export const readLocalPattern = (n: number): number => { const r = made(n); if (r.tag === "b") return 0; const { twice } = r; return twice }
const nested = ({ r: { twice } }: { readonly r: A | T }): number => twice
export const readNested = (_: number): number => nested({ r: new A() })
export const readTogether = (_: number): number => { const k: C & Z = new CZ(); return k.x }
const togetherKey = (c: C & Z): number => c["x"]
export const readTogetherKey = (_: number): number => togetherKey(new CZ())
const togetherPattern = ({ x }: C & Z): number => x
export const readTogetherPattern = (_: number): number => togetherPattern(new CZ())
export const askUnion = (n: number): number => asks(made(n))
export const askLocal = (_: number): number => { const r: A | B = new A(); return asks(r) }
export const askOne = (n: number): number => { const r = made(n); return r.tag === "a" ? asks(r) : 0 }
export const askList = (_: number): number => [new A(), new B()].map((r) => asks(r)).reduce((a, b) => a + b, 0)
export const askTogether = (_: number): number => { const k: C & Z = new CZ(); return askX(k) }
const askGiven = (c: C & Z): number => askX(c)
export const askTogetherGiven = (_: number): number => askGiven(new CZ())
export const askLiteral = (_: number): number => { const k: C & Z = { v: 1, z: 2, x: 3 }; return askX(k) }
export const literalOfUnion = (_: number): number => { const k: A | B = { tag: "a", v: 2, twice: 3 }; return k.tag === "a" ? k.twice : 0 }
const isIn = (r: A | B): number => ("twice" in r ? 1 : 7)
export const asksIn = (_: number): number => isIn(new A())
const isInTogether = (c: C & Z): number => ("x" in c ? 1 : 7)
export const asksInTogether = (_: number): number => isInTogether(new CZ())
const hasOwnX = (c: C & { readonly x: number }): number => c.x
export const alsoField = (_: number): number => hasOwnX(new C())
export const twoViewsRead = (n: number): number => { const a = new A(); const u: A | B = n > 0 ? a : new B(); return a.v + (u.tag === "a" ? u.twice : 0) }
export const backToClass = (n: number): number => { const u = made(n); if (u.tag === "b") return 0; const a: A = u; return a.twice }
const keysOf = (r: A | B): number => Object.keys(r).length
export const keys = (_: number): number => keysOf(new A())
const textOf = (r: A | B): string => JSON.stringify(r)
export const text = (_: number): number => textOf(new A()).length
const ownOf = (r: A | B): number => (Object.hasOwn(r, "twice") ? 7 : 1)
export const own = (_: number): number => ownOf(new A())
const spreadOf = (r: A | B): number => { const o = { twice: 5 }; const s = { ...o, ...r }; return s.twice }
export const spread = (_: number): number => spreadOf(new A())
const askWithin = (r: { readonly h: A | B }): number => { const k: { readonly h: Asks } = r; return asks(k.h) }
export const askBelow = (_: number): number => askWithin({ h: new A() })
// Equality by the whole value: it reads the prototype, or the keys.
const sameValue = (r: A | B, s: A | B): number => (Equal.equals(r, s) ? 1 : 2)
export const equal = (_: number): number => sameValue(new A(), new A())
const sameTogether = (c: C & Z, d: C & Z): number => (Equal.equals(c, d) ? 1 : 2)
export const equalTogether = (_: number): number => sameTogether(new CZ(), new CZ())
const sameText = (r: A | B, s: A | B): number => (JSON.stringify(r) === JSON.stringify(s) ? 1 : 2)
export const equalText = (_: number): number => sameText(new A(), new A())
// A generic function reads the member of its constraint. The front end extracts it, and the translator finds no field in the record.
const optional = <K extends { readonly x?: number | undefined }>(k: K): number => k.x ?? 7
export const byOptional = (_: number): number => { const k: C & Z = new CZ(); return optional(k) }
const required = <K extends { readonly x: number }>(k: K): number => k.x
export const byRequired = (_: number): number => { const k: C & Z = new CZ(); return required(k) }
const tagged = <K extends { readonly tag: string; readonly twice: number }>(k: K): number => k.twice
export const byUnion = (n: number): number => { const r: A | T = n > 0 ? new A() : new T(); return tagged(r) }
const needsX = (p: { readonly x: number }): number => p.x
export const toRequired = (_: number): number => { const k: C & Z = new CZ(); return needsX(k) }
