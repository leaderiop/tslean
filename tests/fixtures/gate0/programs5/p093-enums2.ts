enum Lv { Lo = 1, Hi = 2 }
enum St { A = "a", B = "b" }
const en = { A: "a", B: "b" } as const
type En = (typeof en)[keyof typeof en]
export function toLv(n: number): Lv { return n }
export function name(l: Lv): string { switch (l) { case Lv.Lo: return "lo"; case Lv.Hi: return "hi" } }
export function runName(): string { return typeof name(toLv(7)) }
export function rev(l: Lv): string { return Lv[l] }
export function st(s: St): string { return s === St.A ? "A" : "B" }
export function cmp(a: Lv, b: Lv): boolean { return a < b }
export function isHi(l: Lv): boolean { return l === Lv.Hi }
export function notLoIsHi(n: number): string { const l = toLv(n); if (l === Lv.Lo) return "lo"; return l === Lv.Hi ? "hi" : "other" }
export function asConst(e: En): string { return e === en.A ? "x" : e }
export function txt(l: Lv): string { return `${l}` }
