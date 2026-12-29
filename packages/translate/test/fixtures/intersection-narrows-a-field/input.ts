/** T-P6-438: the field of an intersection has the narrower of the two types, and the value is one of each member. */
import { type AllowingTrace, type DenyingTrace, type Trace, isAllowing } from "./trace.ts"

const leaf = (cost: number, allowed: boolean): Trace => ({ allowed, cost, children: [] })
const total = (t: Trace): number => t.children.reduce((sum, child) => sum + total(child), t.cost)

// A literal, and a value of the intersection at each of its members.
export function literal(n: number): number {
  const t: AllowingTrace = { allowed: true, cost: n, children: [leaf(2, false)] }
  return total(t) + (t.allowed ? 10 : 20)
}
export function atMember(n: number): number {
  const t: DenyingTrace = { allowed: false, cost: n, children: [] }
  const flag: { readonly allowed: boolean } = t
  return flag.allowed ? 1 : 2
}

// A predicate; the children stay `Trace`.
export function narrowed(n: number): number {
  const t: Trace = { allowed: n > 1, cost: n, children: [leaf(1, false), leaf(5, true)] }
  return isAllowing(t) ? 100 + t.children.filter((c) => !c.allowed).length : total(t)
}

// A variant of a union holds each.
export type Decision = { readonly _tag: "Allow"; readonly trace: AllowingTrace } | { readonly _tag: "Deny"; readonly trace: DenyingTrace; readonly why: string }
export const decide = (t: Trace): Decision => (isAllowing(t) ? { _tag: "Allow", trace: t } : { _tag: "Deny", trace: { ...t, allowed: false }, why: "no" })
export function decided(n: number): number {
  const d = decide(leaf(n, n > 1))
  return d._tag === "Allow" ? total(d.trace) : d.why.length * 100 + total(d.trace)
}

// The other order of the members, three members, and a field in all of them.
type Shape = { readonly kind: "a" | "b" | "c"; readonly size: number }
type Few = { readonly kind: "a" | "b" }
export function three(n: number): number {
  const s: { readonly kind: "a" } & Few & Shape = { kind: "a", size: n }
  const few: Few = s
  return few.kind === "a" ? s.size + 1 : 0
}

// A nullable field, a longer record and a list of a narrower type.
type Loose = { readonly at: number | null; readonly in: { readonly n: number }; readonly tags: readonly string[] }
export function present(n: number): number {
  const v: Loose & { readonly at: number; readonly in: { readonly n: number; readonly m: number }; readonly tags: readonly ("x" | "y")[] } = { at: n, in: { n, m: 2 }, tags: ["x", "y"] }
  const loose: Loose = v
  return v.at + v.in.m + (loose.at === null ? 0 : loose.at) + loose.tags.length
}

// An optional field made required, with a narrower type.
export function required(n: number): number {
  const v: { readonly s?: string } & { readonly s: "ab" } = { s: "ab" }
  const o: { readonly s?: string } = v
  return v.s.length * n + (o.s === undefined ? 0 : 1)
}

// A function whose result is narrower.
export function called(n: number): number {
  const v: { readonly f: (x: number) => number | null } & { readonly f: (x: number) => number } = { f: (x) => x + 1 }
  const narrow: { readonly f: (x: number) => number } = v
  const f = narrow.f
  return f(n)
}

// An optional field of a narrower type that is never a present `undefined`.
export function optional(n: number): number {
  const v: { readonly q?: 1 } & { readonly q?: number | undefined } = n > 1 ? { q: 1 } : {}
  const wide: { readonly q?: number | undefined } = v
  return (v.q ?? 5) * 10 + (wide.q ?? 7)
}

// The narrower type is that of an optional field, and another member says that the field is there (T-P6-492).
export function freer(n: number): number {
  const v: { readonly o?: 1 } & { readonly o: number } = { o: 1 }
  const w: { readonly o: number } & { readonly o?: 1 } = v
  return v.o * n + w.o
}
// Of the optional field the checker takes `undefined` with that of the other member, though a value of the first type never holds one.
export function held(n: number): number {
  const v: { readonly o?: 1 } & { readonly o: number | undefined } = { o: 1 }
  return n + (v.o ?? 5)
}
