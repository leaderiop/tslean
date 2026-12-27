/** T-P6-413: what a value of each is, built, tested and passed back. */
import type { Role, Tree, Leaf, Fork, Alias, Uses } from "./tree.ts"
import type D from "./tree.ts"
import { names, sum, ofAliases } from "./tree.ts"
export const role = (n: number): number => { const r: Role<string> = { id: "ab", parents: [{ id: "c", parents: [] }] }; return names(r) + n }
export const uses = (n: number): number => { const r: Uses = { r: { id: "ab", parents: [] } }; return names(r.r) + n }
export const tree = (n: number): number => { const l: Leaf = { kind: "leaf", n }; const t: Fork = { kind: "node", l, r: { kind: "node", l, r: l } }; return sum(t) + sum(l) }
export const left = (t: Fork): Tree => t.l
export const useLeft = (n: number): number => sum(left({ kind: "node", l: { kind: "leaf", n }, r: { kind: "leaf", n: 0 } }))
export const dflt = (n: number): number => { const d: D = { n, next: { n: 5 } }; return d.n + (d.next?.n ?? 7) + (d.next?.next?.n ?? 7) }
export const ali = (n: number): number => { const a: Alias = { t: { kind: "leaf", n }, tags: [{ a: 2, t: { kind: "leaf", n: 3 } }] }; const xs: Alias[] = [a]; const tag = a.tags[0]; return ofAliases(xs) + ofAliases([a, { ...a, tags: [] }]) + (tag === undefined ? 0 : sum(tag.t)) + ofAliases(xs.map((x) => ({ t: x.t, tags: x.tags.map((y) => ({ a: y.a + 1, t: y.t })) }))) }
export const flip = (t: Tree): Tree => t.kind === "leaf" ? t : { kind: "node", l: flip(t.r), r: flip(t.l) }
export const useFlip = (n: number): number => { const t = flip({ kind: "node", l: { kind: "leaf", n }, r: { kind: "leaf", n: 9 } }); return t.kind === "node" ? sum(t.l) * 10 + sum(t.r) : 0 }
type MyTree = Leaf | Fork
export const mine = (n: number): number => { const t: MyTree = { kind: "leaf", n }; return sum(t) }
export const opt = (t?: Tree | null): number => t === undefined || t === null ? 1 : sum(t)
export const useOpt = (n: number): number => opt() + opt(null) + opt({ kind: "leaf", n })
