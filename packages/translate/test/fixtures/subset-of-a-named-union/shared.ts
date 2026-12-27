// T-P6-349: unions with some of the variants of `Shape`, which this module has and `user.ts` has not.
export function some(n: number): { readonly k: "leaf"; readonly n: number } | { readonly k: "none" } { return n > 1 ? { k: "leaf", n } : { k: "none" } }
export type Shape = { readonly k: "leaf"; readonly n: number } | { readonly k: "none" } | { readonly k: "more"; readonly s: string }
export type Holder = { readonly one: { readonly k: "leaf"; readonly n: number } | { readonly k: "none" } }
export const none: { readonly k: "leaf"; readonly n: number } | { readonly k: "none" } = { k: "none" }
export function shape(n: number): Shape { return n > 2 ? { k: "more", s: "text" } : some(n) }
export function area(s: Shape): number { return s.k === "leaf" ? s.n : s.k === "none" ? 3 : s.s.length }
export function ofSome(s: { readonly k: "leaf"; readonly n: number } | { readonly k: "none" }): number { return s.k === "leaf" ? s.n * 2 : 5 }
export function holder(n: number): Holder { return { one: some(n) } }
export function somes(n: number): readonly ({ readonly k: "leaf"; readonly n: number } | { readonly k: "none" })[] { return [some(n), none] }
export function atHome(n: number): number { return area(some(n)) + area(none) + area(holder(n).one) + ofSome(some(n)) + somes(n).map(area).length }
// A test leaves some of the variants: the value is still a `Shape`.
export function tested(n: number): number { const s = shape(n); if (s.k === "more") return 9; const t = s; return area(t) + ofSome(t) }
export function kept(n: number): number { const s = shape(n); if (s.k === "more") return 9; const f = (): number => area(s); const r = { s }; return f() + area(r.s) + [s, some(1)].map(area).length }
export function filtered(n: number): number { return [shape(n), shape(1)].filter((s) => s.k !== "more").map(area).reduce((a, b) => a + b, 0) }
