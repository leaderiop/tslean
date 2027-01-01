// whole numbers at the edge of what a double holds
export function add(a: number, b: number): number { return a + b }
export function mul(a: number, b: number): number { return a * b }
export function sub(a: number, b: number): number { return a - b }
export function cmp(a: number, b: number): string { return `${a < b} ${a === b} ${a > b}` }
export function rem(a: number, b: number): number { return a % b }
export function inc(a: number): boolean { return a + 1 > a }
export function lits(): string { return `${9007199254740993 === 9007199254740992} ${0.1 === 0.10000000000000001} ${1e3 === 1000} ${1.0 === 1} ${0.5 === .5} ${4.35 * 100 === 435}` }
export function big(): boolean { return 9007199254740992 + 1 === 9007199254740992 }
export function cut(a: number): number { return Math.trunc(a / 10) }
export function digitSum(n: number): number { let s = 0; let k = Math.abs(n); while (k >= 1 && s < 1000) { s += k % 10; k = Math.floor(k / 10) } return s }
export function absMin(a: number): number { return Math.min(Math.abs(a), 5) }
export function avg(a: number, b: number): number { return (a + b) / 2 }
export function half(a: number): boolean { return a / 2 === 0.5 }
export function third(): boolean { return 1 / 3 === 0.3333333333333333 }
export function inf(a: number): string { return `${a / 0} ${0 / a} ${a / Infinity} ${Infinity - a} ${Infinity * a}` }
export function neg(a: number): string { return `${-a} ${0 - a} ${-a === 0 - a}` }
