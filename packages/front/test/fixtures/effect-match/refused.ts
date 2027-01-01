// T-P6-825: each `r…` is a use of `Match` that is refused, with a reason of its own (effect-match.test.ts).
import { Match, pipe } from "effect"
import * as M from "effect/Match"
type T = { readonly _tag: "A"; readonly n: number } | { readonly _tag: "B"; readonly s: string }
type K = "x" | "y"
declare const names: readonly ["x", "y"]
const armA = (a: { readonly _tag: "A"; readonly n: number }): number => a.n
const table = { A: () => 1, B: () => 2 }
export const r01 = (t: T): number => Match.value(t).pipe(Match.tags({ A: () => 1 }), Match.orElse(() => 2))
export const r02 = (t: T): number => Match.value(t).pipe(Match.tag("A", () => 1), Match.orElse(() => 2))
export const r03 = (k: K): number => Match.value(k).pipe(Match.when("x", () => 1), Match.orElse(() => 2))
export const r04 = (k: string): number => Match.value(k).pipe(Match.when((s: string) => s === "x", () => 1), Match.orElse(() => 2))
export const r05 = (t: T): number => Match.value(t).pipe(Match.when({ _tag: "A" }, () => 1), Match.when({ _tag: "B" }, () => 2), Match.exhaustive)
export const r06 = (t: T): number => Match.value(t).pipe(Match.tagsExhaustive({ A: armA, B: () => 2 }))
export const r07 = (t: T): number => Match.value(t).pipe(Match.tagsExhaustive(table))
export const r08 = (t: T): number => Match.value(t).pipe(Match.tagsExhaustive({ ...table, B: () => 3 }))
export const r09 = (t: T): number => Match.value(t).pipe(Match.tagsExhaustive({ A() { return 1 }, B: () => 2 }))
export const r10 = (t: T): number => Match.value(t).pipe(Match.tagsExhaustive({ A: function () { return 1 }, B: () => 2 }))
export const r11 = (t: T): number => Match.value(t).pipe(Match.tagsExhaustive({ A: ({ n }) => n, B: () => 2 }))
export const r12 = (t: T): number => Match.value(t).pipe(Match.tagsExhaustive({ A: (a, ...rest: ReadonlyArray<number>) => a.n + rest.length, B: () => 2 }))
export const r13 = (t: T): number => Match.value(t).pipe(Match.tagsExhaustive({ A: (a: T) => a._tag.length, B: () => 2 }))
export const r14 = (k: K): number => Match.value(k).pipe(Match.whenOr(...names, () => 1), Match.exhaustive)
export const r15 = (k: K): number => 1 + Match.value(k).pipe(Match.when("x", () => 1), Match.when("y", () => 2), Match.exhaustive)
export const r16 = (k: K): number => { const f = Match.type<K>().pipe(Match.when("x", () => 1), Match.when("y", () => 2), Match.exhaustive); return f(k) }
export const r17 = (k: K): number => pipe(Match.value(k), Match.when("x", () => 1), Match.when("y", () => 2), Match.exhaustive)
export const r18 = (k: 0.5 | 1): number => Match.value(k).pipe(Match.when(0.5, () => 1), Match.when(1, () => 2), Match.exhaustive)
export const r19 = (k: K): number => Match.value(k).pipe(Match.withReturnType<number>(), Match.when("x", () => 1), Match.when("y", () => 2), Match.exhaustive)
export const r20 = (k: K) => Match.value(k).pipe(Match.when("x", () => 1), Match.option)
export const r21 = (k: K) => Match.value(k).pipe(Match.when("x", () => 1), Match.result)
export const r22 = (k: K) => Match.value(k).pipe(Match.not("x", () => 1), Match.when("x", () => 2), Match.exhaustive)
export const r23 = (k: K | undefined): number => Match.value(k).pipe(Match.when(undefined, () => 1), Match.whenOr("x", "y", () => 2), Match.exhaustive)
export const r25 = Match.type<T>()
export const r26 = Match.type<K>().pipe(Match.when("x", () => 1))
export const r27 = (k: K): number => Match.value(k).pipe(Match.when("x", () => 1), Match.orElseAbsurd)
export const r28 = (t: T): number => Match.valueTags(t, { A: () => 1, B: () => 2 })
export const r30 = (t: { readonly kind: "A" } | { readonly kind: "B" }): number => Match.value(t).pipe(Match.discriminatorsExhaustive("kind")({ A: () => 1, B: () => 2 }))
class G { get _tag(): "A" { return "A" } }
export const r32 = (g: G): number => Match.value(g).pipe(Match.tagsExhaustive({ A: () => 1 }))
let loose = ["x", "y"] as const
loose = ["x", "y"]
export const r33: (k: K) => number = Match.type<K>().pipe(Match.whenOr(...loose, () => 1), Match.exhaustive)
export const r34: (k: K) => number = Match.type<K>().pipe(Match.when("x", () => 1), Match.when("y", () => 2), Match.exhaustive, (f) => f)
export const r35 = (v: ReadonlyArray<number>): number => Match.value(v).pipe(Match.when([1], () => 1), Match.orElse(() => 2))
export const r38 = (t: T): Promise<number> => Match.value(t).pipe(Match.tagsExhaustive({ A: async () => 1, B: async () => 2 }))
const armsOf = (t: T) => Match.value(t)
export const r39 = (t: T): number => armsOf(t).pipe(Match.tagsExhaustive({ A: () => 1, B: () => 2 }))
export const r36 = (v: { readonly _tag: "__proto__" } | { readonly _tag: "B" }): number => Match.value(v).pipe(Match.tagsExhaustive({ __proto__: () => 1, B: () => 2 }))
export const r40 = (t: T): number => Match.value(t).pipe(Match.tagsExhaustive({ A: (...all) => all.length, B: () => 2 }))
export const r41: (k: "x" | "y") => number = Match.type<"x" | "y" | "z">().pipe(Match.when("x", () => 1), Match.whenOr("y", "z", () => 2), Match.exhaustive)
