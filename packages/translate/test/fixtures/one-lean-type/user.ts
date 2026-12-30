import { bush, even, hold, holds, leaf, lit, marked, neg, numbers, pick, picks, termOf, tree, valueOf } from "./store.ts"
import type { Tree } from "./store.ts"

// Declared again, under other names and in another order.
interface Plant { readonly kids: readonly Plant[]; readonly v: number }
interface Held { readonly at: number; readonly tree: Tree }
interface Chain { readonly next: Chain | null; readonly value: number }
interface Pair { readonly n: number; readonly odd: Pairs | null }
interface Pairs { readonly n: number; readonly even: Pair | null }
type Form = { readonly k: "neg"; readonly e: Form } | { readonly k: "lit"; readonly n: number }
interface Marked { readonly mark: "yes"; readonly n: number }

const plantSum = (p: Plant): number => p.kids.reduce((sum, kid) => sum + kid.v, p.v)
const heldAt = (h: Held): number => h.at + plantSum(h.tree)
const formOf = (n: number): Form => neg(lit(n))
const total = (all: readonly Held[]): number => all.reduce((sum, one) => sum + heldAt(one), 0)
const applied = (make: (n: number) => Plant, n: number): number => plantSum(make(n))
const length = (c: Chain): number => (c.next === null ? c.value : c.value + length(c.next))
const deep = (p: Pair): number => (p.odd === null ? p.n : p.odd.even === null ? 0 : p.n + deep(p.odd.even))
const markOf = (m: Marked): number => (m.mark === "yes" ? m.n : 0)

export function named(n: number): number { return plantSum(tree(n)) }
export function unnamed(n: number): number { return heldAt(hold(n)) }
export function inList(n: number): number { return total(holds(n)) }
export function asFunction(n: number): number { return applied(tree, n) + applied(leaf, n) }
export function inUnion(n: number): number { const p = pick(n); return typeof p === "string" ? 0 : plantSum(p) }
export function inUnionList(n: number): number { return picks(n).filter((p) => typeof p === "string").length }
export function variants(n: number): number { return valueOf(formOf(n)) + valueOf(termOf(lit(n))) }
export function generic(n: number): number { return length(numbers(n)) }
export function mutual(n: number): number { return deep(even(n)) }
export function other(n: number): boolean { return bush(n).v === "many" }
export function constant(n: number): number { return markOf(marked(n)) }
