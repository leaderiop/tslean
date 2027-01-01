import { A, B, C, CZ, T, made } from "./classes.ts"
import type { Asks, AskX, Z } from "./classes.ts"
// Each finds in Node what the record does not hold, and gives another value than 7.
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
