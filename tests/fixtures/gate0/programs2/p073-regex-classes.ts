// classes, ranges, case and line ends
export function sp(s: string): boolean { return /^\s$/.test(s) }
export function nsp(s: string): boolean { return /^\S$/.test(s) }
export function ci(s: string): boolean { return /^[a-z]$/i.test(s) }
export function ciN(s: string): boolean { return /^[^a-z]$/i.test(s) }
export function ciW(s: string): boolean { return /^\w$/i.test(s) }
export function bnd(s: string): number { return s.split(/\b/).length }
export function nbnd(s: string): string { return s.replace(/\B/g, "-") }
export function ml(s: string): number { return s.match(/^/gm)?.length ?? 0 }
export function me(s: string): string { return s.replace(/$/gm, "$$") }
export function range(s: string): boolean { return /^[+--]$/.test(s) }
export function hex(s: string): boolean { return /^\x41\u0042$/.test(s) }
export function ue(s: string): boolean { return /^\u{1F600}$/u.test(s) }
export function un(s: string): string { return s.replace(/./gu, "x") }
export function nu(s: string): string { return s.replace(/./g, "x") }
export function cls(s: string): string { return s.replace(/[😀]/g, "x") }
export function clsu(s: string): string { return s.replace(/[😀]/gu, "x") }
export function oct(s: string): boolean { return /^\0$/.test(s) }
export function quant(s: string): boolean { return /^a{2}b{1,}c{0,2}$/.test(s) }
export function brace(s: string): boolean { return /^a\{2\}$/.test(s) }
export function neg(s: string): string { return /a(?!b)./.exec(s)?.[0] ?? "-" }
export function posl(s: string): string { return /(?=(a+))a*b\1/.exec(s)?.[0] ?? "-" }
export function star(s: string): string { return /(?:a|ab)(?:c|bcd)(d*)/.exec(s)?.[0] ?? "-" }
export function greedy(s: string): string { return /(a*)(a*)/.exec(s)?.[2] ?? "-" }
export function emptyG(s: string): string { return s.replace(/(?:)/gu, "|") }
export function splitE(s: string): readonly string[] { return s.split(/x*/) }
export function splitU(s: string): readonly string[] { return s.split(/(?:)/u) }
export function search(s: string): number { return s.search(/b+/) }
export function email(s: string): boolean { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) }
