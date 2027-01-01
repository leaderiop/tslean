export function day(t: number): number { return new Date(t).getUTCDay() }
export function month(t: number): number { return new Date(t).getUTCMonth() }
export function year(t: number): number { return new Date(t).getUTCFullYear() }
export function hours(t: number): number { return new Date(t).getUTCHours() }
export function local(t: number): number { return new Date(t).getHours() }
export function parts(y: number, m: number, d: number): number { return Date.UTC(y, m, d) }
export function ctor(y: number, m: number, d: number): number { return new Date(y, m, d).getTime() }
export function valid(t: number): boolean { return !Number.isNaN(new Date(t).getTime()) }
export function cut(t: number): number { return new Date(t).getTime() }
export function parse(s: string): number { return Date.parse(s) }
export function ofText(s: string): number { return new Date(s).getTime() }
export function diff(a: Date, b: Date): number { return a.getTime() - b.getTime() }
export function less(a: Date, b: Date): boolean { return a < b }
export function same(a: Date): boolean { return new Date(a).getTime() === a.getTime() }
export function addDay(t: number): number { const d = new Date(t); return new Date(d.getTime() + 86400000).getUTCDate() }
export function zone(t: number): number { return new Date(t).getTimezoneOffset() }
