// what a pattern means
export function groups(s: string): readonly (string | undefined)[] { const m = /(z)((a+)?(b+)?(c))*/.exec(s); return m === null ? [] : [...m] }
export function back(s: string): boolean { return /^(a)?\1b$/.test(s) }
export function look(s: string): readonly string[] { return s.match(/(?<=\$)\d+(?!\d*%)/g) ?? [] }
export function lazy(s: string): string { return /<(.+?)>/.exec(s)?.[1] ?? "none" }
export function dot(s: string): boolean { return /^.$/.test(s) }
export function dotu(s: string): boolean { return /^.$/u.test(s) }
export function dots(s: string): boolean { return /^.$/s.test(s) }
export function multi(s: string): readonly string[] { return s.match(/^\w*$/gm) ?? [] }
export function word(s: string): boolean { return /^\w+$/.test(s) }
export function wordi(s: string): boolean { return /^\w+$/iu.test(s) }
export function digit(s: string): boolean { return /^\d$/.test(s) }
export function bound(s: string): string { return s.replace(/\b/g, "|") }
export function ci(s: string): boolean { return /^k$/i.test(s) }
export function ciu(s: string): boolean { return /^k$/iu.test(s) }
export function end(s: string): boolean { return /a$/.test(s) }
export function cls(s: string): boolean { return /^[^a-c\]-]$/.test(s) }
export function none(s: string): boolean { return /[]/.test(s) }
export function any(s: string): boolean { return /^[^]$/.test(s) }
export function rep(s: string): string { return /a{2,3}?/.exec(s)?.[0] ?? "-" }
export function alt(s: string): string { return /a|ab|abc/.exec(s)?.[0] ?? "-" }
export function emptyLoop(s: string): string { return /(a*)*b?/.exec(s)?.[1] ?? "-" }
