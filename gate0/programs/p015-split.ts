// split, join and limits
export function sp(s: string, sep: string): readonly string[] { return s.split(sep) }
export function spl(s: string, sep: string, n: number): readonly string[] { return s.split(sep, n) }
export function ws(s: string): readonly string[] { return s.split(/\s+/) }
export function csv(s: string): readonly string[] { return s.split(/\s*,\s*/) }
export function keep(s: string): readonly (string | undefined)[] { return s.split(/(,)|(;)/) }
export function chars(s: string): readonly string[] { return s.split(/(?:)/) }
export function words(s: string): number { return s.trim().split(" ").length }
export function there(s: string, sep: string): string { return s.split(sep).join(sep) }
export function kv(s: string): string { const [k, v] = s.split("="); return `${k}:${v}` }
