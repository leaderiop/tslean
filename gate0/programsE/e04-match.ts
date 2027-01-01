import { Match } from "effect"
type Shape = { readonly _tag: "Circle"; readonly r: number } | { readonly _tag: "Square"; readonly s: number } | { readonly _tag: "Dot" }
export const area = Match.type<Shape>().pipe(Match.tagsExhaustive({ Square: (q) => q.s * q.s, Circle: (c) => c.r * 3, Dot: () => 0 }))
export const name = (s: Shape): string => Match.value(s).pipe(Match.tagsExhaustive({ Circle: () => "c", Square: () => "s", Dot: () => "d" }))
type Lit = "a" | "b" | "c"
export const lit = (l: Lit): number => Match.value(l).pipe(Match.when("a", () => 1), Match.when("b", () => 2), Match.when("c", () => 3), Match.exhaustive)
export const litOr = (l: Lit): number => Match.value(l).pipe(Match.whenOr("a", "b", () => 1), Match.when("c", () => 3), Match.exhaustive)
export const litT = Match.type<Lit>().pipe(Match.when("b", () => "B"), Match.when("a", () => "A"), Match.when("c", () => "C"), Match.exhaustive)
export const bool = (b: boolean): string => Match.value(b).pipe(Match.when(true, () => "yes"), Match.when(false, () => "no"), Match.exhaustive)
export const num = (b: 0 | 1 | -1): string => Match.value(b).pipe(Match.when(0, () => "z"), Match.when(1, () => "p"), Match.when(-1, () => "m"), Match.exhaustive)
export const nul = (b: "x" | null): string => Match.value(b).pipe(Match.when(null, () => "null"), Match.when("x", () => "x"), Match.exhaustive)
export const els = (l: string): number => Match.value(l).pipe(Match.when("a", () => 1), Match.orElse(() => 0))
