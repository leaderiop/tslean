// who goes first
export function args(): string { const log: string[] = []; const t = (s: string): number => { log.push(s); return log.length }; const f = (a: number, b: number): number => a * 10 + b; const r = f(t("a"), t("b")) + t("c") * t("d"); return `${r} ${log.join("")}` }
export function short(): string { const log: string[] = []; const t = (s: string, b: boolean): boolean => { log.push(s); return b }; const r = (t("a", false) && t("b", true)) || t("c", true) || t("d", true); return `${r} ${log.join("")}` }
export function nullish(): string { const log: string[] = []; const t = (s: string, v: number | undefined): number | undefined => { log.push(s); return v }; const r = t("a", undefined) ?? t("b", 0) ?? t("c", 1); return `${r} ${log.join("")}` }
export function obj(): string { let n = 0; const next = (): number => { n += 1; return n }; const o = { b: next(), a: next(), c: [next(), next()] }; return JSON.stringify(o) }
export function readFirst(): number { let x = 1; const bump = (): number => { x = 10; return 1 }; return x + bump() }
export function readAfter(): number { let x = 1; const bump = (): number => { x = 10; return 1 }; return bump() + x }
export function plusEq(): number { let x = 1; const bump = (): number => { x = 10; return 1 }; x += bump(); return x }
export function tmpl(): string { let n = 0; const f = (): number => { n++; return n }; return `${f()}${n}${f()}` }
export function idx(): string { const a = [0, 0, 0]; let i = 0; a[i++] = i; a[i] = i++; return a.join() + i }
export function self(): number { let i = 5; i = i++ + 1; return i }
export function chain(o: { readonly f?: (n: number) => number }): string { let n = 0; const r = o.f?.(++n); return `${r} ${n}` }
export function runChain(): string { return chain({}) + chain({ f: (x) => x }) }
export function argMut(): string { const a = [1]; const f = (x: number, l: readonly number[]): string => `${x} ${l.length}`; return f(a.push(2), a) }
export function lhs(): number { const a = [1, 2]; const pop = (): number => { a.pop(); return 7 }; a[a.length - 1] = pop(); return a.length }
export function ternary(b: boolean): string { const log: string[] = []; const t = (s: string): string => { log.push(s); return s }; const r = b ? t("y") : t("n"); return r + log.length }
