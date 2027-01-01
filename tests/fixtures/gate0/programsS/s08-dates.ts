/** ECMA-262 21.4: a date is one object, its setters give numbers, years below 100, and what an invalid one does. */
export function sharedDate(t: number): string { const d = new Date(t); const e = d; e.setUTCDate(1); return `${d.getTime() === e.getTime()} ${d.getUTCDate()}` }
export function copiedDate(t: number): string { const d = new Date(t); const e = new Date(d); e.setUTCFullYear(2000); return `${d.getTime()} ${e.getTime()}` }
export function setterGives(t: number, n: number): string { const d = new Date(t); const r = d.setUTCMonth(n); return `${r} ${d.getTime() === r}` }
export function monthEnd(y: number, m: number): string { const d = new Date(Date.UTC(y, m, 31)); return `${d.getUTCMonth()} ${d.getUTCDate()} ${d.getUTCFullYear()}` }
export function smallYear(y: number): string { return `${Date.UTC(y)} ${Date.UTC(y, 0)} ${new Date(y, 0).getFullYear()}` }
export function invalidDate(t: number): string { const d = new Date(t); let iso = "-"; try { iso = d.toISOString() } catch (e) { iso = e instanceof RangeError ? "range" : "?" } return `${iso} ${JSON.stringify(d)} ${JSON.stringify({ d })} ${d.getTime()} ${d.getUTCDay()}` }
export function dateMath(a: number, b: number): string { const x = new Date(a), y = new Date(b); return `${x.getTime() - y.getTime()} ${x < y} ${x >= y} ${+x}` }
export function parsed(s: string): string { return `${Date.parse(s)} ${new Date(s).getTime()}` }
export function setHoursMany(t: number, h: number): string { const d = new Date(t); d.setUTCHours(h, 61, 61, 1001); return String(d.getTime()) }
export function dateParts(t: number): string { const d = new Date(t); return [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCDay(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds()].join() }
export function inList(t: number): string { const d = new Date(t); const xs = [d, d]; xs[0]!.setTime(5); return xs.map((x) => x.getTime()).join() }
export function inMap(): string { const d = new Date(1), e = new Date(1); const m = new Map([[d, "d"], [e, "e"]]); return `${m.size} ${m.get(d)} ${d === e}` }
