// JSON.parse gives any: it flows into every type without a cast
export function kind(s: string): string { const v: number = JSON.parse(s); return typeof v }
export function field(s: string): string { const v: { readonly a: number } = JSON.parse(s); return typeof v.a }
export function list(s: string): number { const v: readonly number[] = JSON.parse(s); return v.length }
export function tag(s: string): string { const v: { readonly t: "x"; readonly n: number } | { readonly t: "y" } = JSON.parse(s); return v.t }
export function text(s: string): string { const v: string = JSON.parse(s); return `${v}!` }
export function un(s: string): string { const v: unknown = JSON.parse(s); return typeof v }
const parseList = (s: string): readonly string[] => JSON.parse(s)
export function firstKind(s: string): string { return typeof parseList(s)[0] }
