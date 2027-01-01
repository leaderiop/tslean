export function parse(s: string): number { return Date.parse(s) }
export function viaDate(s: string): number { return new Date(s).getTime() }
export function num(s: string): number { return Number(s) }
export function flo(s: string): number { return parseFloat(s) }
export function int(s: string): number { return parseInt(s, 10) }
export function int0(s: string): number { return parseInt(s) }
export function radix(s: string, r: number): number { return parseInt(s, r) }
export function back(s: string): string { return String(Number(s)) }
export function isNum(s: string): boolean { return Number(s) === Number(s) }
