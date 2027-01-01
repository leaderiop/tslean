// local time, in the zone of the run
export function hour(t: number): number { return new Date(t).getHours() }
export function minute(t: number): number { return new Date(t).getMinutes() }
export function day(t: number): number { return new Date(t).getDate() }
export function wday(t: number): number { return new Date(t).getDay() }
export function month(t: number): number { return new Date(t).getMonth() }
export function year(t: number): number { return new Date(t).getFullYear() }
export function offset(t: number): number { return new Date(t).getTimezoneOffset() }
export function parseL(s: string): number { return Date.parse(s) }
export function ofText(s: string): number { return new Date(s).getTime() }
export function midnight(t: number): number { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime() }
export function setH(t: number, h: number): number { const d = new Date(t); d.setHours(h); return d.getTime() }
export function setM(t: number, m: number): number { const d = new Date(t); d.setMonth(m); return d.getTime() }
export function nextDay(t: number): number { const d = new Date(t); d.setDate(d.getDate() + 1); return d.getTime() }
export function setMin(t: number, m: number): number { const d = new Date(t); d.setMinutes(m); return d.getTime() }
export function setY(t: number, y: number): number { const d = new Date(t); d.setFullYear(y); return d.getTime() }
export function ofsInt(t: number): boolean { return Number.isInteger(new Date(t).getTimezoneOffset()) || Number.isNaN(new Date(t).getTime()) }
export function dayLen(t: number): number { const a = new Date(t); a.setHours(0, 0, 0, 0); const b = new Date(a.getTime()); b.setDate(b.getDate() + 1); return b.getTime() - a.getTime() }
export function utcSame(t: number): boolean { return new Date(t).getUTCHours() === new Date(t).getHours() }
export function back(t: number): boolean { const d = new Date(t); d.setHours(d.getHours()); return d.getTime() === t }
