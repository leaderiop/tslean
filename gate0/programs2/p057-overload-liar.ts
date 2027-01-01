// the signatures of an overload are not checked against its body
export function size(x: string): number
export function size(x: number): number
export function size(x: string | number): string | number { return x }
export function textKind(): string { return typeof size("a") }
export function plusOne(s: string): string { return `${size(s) + 1}` }
export function isNum(s: string): boolean { const n: string | number = size(s); return typeof n === "number" }
export function pick(k: "n"): number
export function pick(k: "s"): string
export function pick(k: "n" | "s"): number | string { return k === "n" ? "one" : 2 }
export function pickKind(): string { return typeof pick("n") + typeof pick("s") }
export function opt(x: string): string
export function opt(x: string): string | undefined { return x === "" ? undefined : x }
export function optMissing(): boolean { const r: string | undefined = opt(""); return r === undefined }
export function rec(x: number): { readonly a: number }
export function rec(x: number): { readonly a: number | string } { return { a: x === 0 ? "zero" : x } }
export function recKind(): string { return typeof rec(0).a }
