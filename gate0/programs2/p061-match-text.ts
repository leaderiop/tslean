// groups that took no part
export function cbKind(s: string): string { return s.replace(/(b)?c/g, (_m: string, g: string) => typeof g) }
export function cbText(s: string): string { return s.replace(/(b)?c/g, (_m: string, g: string) => `[${g}]`) }
export function destr(s: string): string { const m = /^(\d+)(px)?$/.exec(s); if (m === null) return "no"; const [, n, u] = m; return `${n}|${u}` }
export function dflt(s: string): string { const m = /^(\d+)(px)?$/.exec(s); if (m === null) return "no"; const [, n = "0", u = "em"] = m; return n + u }
export function bang(s: string): string { const m = /^(a)|(b)/.exec(s); return m === null ? "no" : typeof m[2] }
export function len(s: string): number { return /(a)(b)?(c)?/.exec(s)?.length ?? -1 }
export function nog(s: string): number { return s.match(/(a)(b)?/)?.length ?? -1 }
export function g(s: string): number { return s.match(/(a)(b)?/g)?.length ?? -1 }
export function split(s: string): number { return s.split(/(,)|;/).length }
export function cbArgs(s: string): string { return s.replace(/a(b)?/g, (m: string) => m.length === 1 ? "1" : "2") }
export function offs(s: string): string { return s.replace(/a/g, (_m: string, at: number) => `${at}`) }
export function offs2(s: string): string { return s.replace(/(a)(b)?/g, (_m: string, _a: string, _b: string | undefined, at: number, all: string) => `${at}/${all.length}`) }
