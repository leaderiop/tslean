export function ymd(y: number, m: number, d: number): string { const t = new Date(Date.UTC(y, m, d)); return Number.isNaN(t.getTime()) ? "bad" : t.toISOString() }
export function parse(s: string): number { return Date.parse(s) }
export function iso(s: string): string { const d = new Date(s); return isNaN(d.getTime()) ? "invalid" : d.toISOString() }
export function addMonths(t: number, n: number): number { const d = new Date(t); d.setUTCMonth(d.getUTCMonth() + n); return d.getTime() }
export function dow(t: number): number { return new Date(t).getUTCDay() }
export function parts(t: number): string { const d = new Date(t); return [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds()].join("-") }
export function lt(a: Date, b: Date): string { return `${a < b} ${a > b} ${a <= b} ${a >= b} ${+a === +b} ${a.getTime() === b.getTime()}` }
export function diff(a: Date, b: Date): number { return a.getTime() - b.getTime() }
export function alias(t: number): boolean { const a = new Date(t); const b = a; b.setUTCDate(1); return a.getUTCDate() === 1 }
export function copied(t: number): boolean { const a = new Date(t); const b = new Date(a); b.setUTCFullYear(1999); return a.getTime() === b.getTime() }
export function json(t: number): string { return JSON.stringify({ d: new Date(t) }) }
export function local(y: number, m: number): number { return new Date(y, m, 1).getMonth() }
export function setRet(t: number): number { const d = new Date(t); return d.setUTCHours(25, 61, 61, 1001) }
export function throwIso(t: number): string { try { return new Date(t).toISOString() } catch (e) { return e instanceof RangeError ? "range" : "x" } }
export function keys(t: number): number { return Object.keys(new Date(t)).length }
export function spread(t: number): string { return JSON.stringify({ ...new Date(t) }) }
export function same(t: number): boolean { return new Date(t) === new Date(t) }
