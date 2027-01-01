// -0: who keeps the sign, who drops it
const sign = (x: number): string => (x === 0 ? (1 / x < 0 ? "-0" : "+0") : x < 0 ? "-" : x > 0 ? "+" : "nan")
export function rounded(x: number): string { return `${sign(Math.round(x))} ${sign(Math.trunc(x))} ${sign(Math.ceil(x))} ${sign(Math.floor(x))}` }
export function product(a: number, b: number): string { return sign(a * b) }
export function sum(a: number, b: number): string { return `${sign(a + b)} ${sign(a - b)} ${sign(-a)}` }
export function rem(a: number, b: number): string { return sign(a % b) }
export function pick(a: number, b: number): string { return `${sign(Math.max(a, b))} ${sign(Math.min(a, b))} ${sign(Math.abs(a))} ${sign(Math.sign(a))}` }
export function parsed(s: string): string { return `${sign(Number(s))} ${sign(parseInt(s, 10))} ${sign(parseFloat(s))} ${sign(+s)}` }
export function shown(x: number): string { return `${x} ${String(x)} ${[x].join()} ${JSON.stringify(x)}` }
export function found(x: number): string { return `${[0].includes(x)} ${[0].indexOf(x)} ${new Set([0]).has(x)} ${x === 0}` }
export function keyed(x: number): number { const m = new Map<number, string>(); m.set(x, "a"); return [...m.keys()][0]! }
export function bits(x: number): string { return `${sign(x | 0)} ${sign(x >> 1)} ${sign(~~x)}` }
