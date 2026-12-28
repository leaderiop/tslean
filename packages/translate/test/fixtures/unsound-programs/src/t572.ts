// T-P6-572: a union taken to one with a member of the same tag and another constant; the wrong constant was read.
type Codes = { readonly kind: "2"; readonly code: "1" } | { readonly kind: "1"; readonly code: "2" } | { readonly kind: "1"; readonly code: "3" }
type TwoCodes = { readonly kind: "2"; readonly code: "1" } | { readonly kind: "1"; readonly code: "2" }
function castCode(c: Codes): string { const x = c as TwoCodes; return x.code }
export function t572cast(): string { return castCode({ kind: "1", code: "3" }) }
export function t572castTrue(): string { return castCode({ kind: "1", code: "2" }) }
type Same = { readonly kind: "2"; readonly code: "1" } | { readonly kind: "1"; readonly code: "3" }
function listCode(c: TwoCodes): string { const xs = [c] as readonly Same[]; let r = ""; for (const x of xs) r = r + x.code; return r }
export function t572list(): string { return listCode({ kind: "1", code: "2" }) }
function fieldCode(c: TwoCodes): string { const b = { u: c } as { readonly u: Same }; return b.u.code }
export function t572field(): string { return fieldCode({ kind: "1", code: "2" }) }
function functionCode(c: TwoCodes): string { const f = ((s: Same) => s.code) as (s: TwoCodes) => string; return f(c) }
export function t572function(): string { return functionCode({ kind: "1", code: "2" }) }
// A callback that takes more than it is handed: `arityMoreSort` and `arityMoreSome` of `library-callback-flows`, `ext` of `throws`.
const cmp3 = (a: number, b: number, k?: number): number => a - b
export function t572moreSort(): string { return [3, 1, 2].slice().sort(cmp3).join(",") }
export function t572moreSome(): boolean { return [0, 1].some((n: number, k?: number, extra?: readonly number[], more?: number) => n > 0) }
const ext = (n: number): boolean => n.toLocaleString("en") > "5"
export function t572ext(): boolean { return ext(7) }
