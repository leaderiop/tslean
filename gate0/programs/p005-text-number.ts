// texts as numbers
export function num(s: string): number { return Number(s) }
export function unary(s: string): number { return +s }
export function pi(s: string): number { return parseInt(s) }
export function pi10(s: string): number { return parseInt(s, 10) }
export function pf(s: string): number { return parseFloat(s) }
export function times(s: string): number { return Number(s) * 1 }
export function valid(s: string): boolean { return !isNaN(Number(s)) && s.trim() !== "" }
export function all(ss: readonly string[]): readonly number[] { return ss.map(Number) }
export function bool(b: boolean): number { return Number(b) + Number(!b) * 10 }
