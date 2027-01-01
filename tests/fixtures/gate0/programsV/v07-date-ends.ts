export function utc(y: number, m: number, d: number): number { return Date.UTC(y, m, d) }
export function utc7(y: number, m: number, d: number, h: number, i: number, s: number, l: number): number { return Date.UTC(y, m, d, h, i, s, l) }
export function utc1(y: number): number { return Date.UTC(y) }
export function local(y: number, m: number, d: number): number { return new Date(y, m, d).getTime() }
export function setM(t: number, m: number): number { const d = new Date(t); d.setUTCMonth(m); return d.getTime() }
export function setD(t: number, x: number): number { const d = new Date(t); d.setUTCDate(x); return d.getTime() }
export function setY(t: number, y: number): number { const d = new Date(t); d.setUTCFullYear(y); return d.getTime() }
export function setH(t: number, h: number): number { const d = new Date(t); d.setUTCHours(h); return d.getTime() }
export function setMs(t: number, h: number): number { const d = new Date(t); d.setUTCMilliseconds(h); return d.getTime() }
export function iso(t: number): string { try { return new Date(t).toISOString() } catch { return "threw" } }
export function jsonD(t: number): string { return `${new Date(t).toJSON()}` }
export function day(t: number): string { const d = new Date(t); return `${d.getUTCFullYear()}|${d.getUTCMonth()}|${d.getUTCDate()}|${d.getUTCDay()}|${d.getUTCHours()}|${d.getUTCMilliseconds()}` }
