// every question about a fraction that the model answers, and the ways to get one
export function q(a: number, b: number): number { return a / b }
export function isInt(a: number): string { return `${Number.isInteger(a)}${Number.isSafeInteger(a)}${Number.isFinite(a)}${Number.isNaN(a)}${typeof a}` }
export function eqInt(a: number): string { return `${a === 0}${a === 1}${a === -1}${a !== 2}${a === Infinity}` }
export function inf(a: number): string { return `${a < Infinity}${a > -Infinity}${a <= -Infinity}${a >= Infinity}` }
export function zero(a: number): string { return `${1 / (a * 0)}${1 / (a * -0)}${1 / (0 * a)}` }
export function absNeg(a: number): string { const b = Math.abs(a); const c = -a; return `${b === a}|${c === a}|${b === c}` }
export function absNegI(a: number): boolean { return Number.isInteger(Math.abs(-a)) === Number.isInteger(a) }
export function powB(a: number): string { return `${a ** 0}|${1 ** a}|${0 ** a}|${(-0) ** a}|${(-2) ** a}|${NaN ** a}|${a ** NaN}` }
export function truthy(a: number): string { return `${a ? "t" : "f"}${!a}${a || "z"}`.slice(0, 5) }
export function inList(a: number): string { return `${[1, 2, 0].includes(a)}` }
export function inMixed(a: number, b: number): boolean { return [a, b, 1].includes(1) }
export function sw(a: number): string { switch (a) { case 0: return "0"; case 1: return "1"; default: return "d" } }
export function setN(a: number): boolean { return new Set([1, 2]).has(a) }
export function mapN(a: number): string { return new Map([[1, "o"]]).get(a) ?? "-" }
export function qInt(a: number, b: number): boolean { return Number.isInteger(a / b) }
export function qZero(a: number, b: number): boolean { return a / b === 0 }
export function half(a: number): boolean { return a / 2 === a }
export function twoQ(a: number, b: number): string { const x = a / b; return `${x > 0}|${x < 0}` }
export function modF(a: number): boolean { return Number.isInteger(a % 1) }
export function flo(a: number, b: number): number { return Math.floor(a / b) }
export function tru(a: number, b: number): number { return Math.trunc(a / b) }
export function cei(a: number, b: number): number { return Math.ceil(a / b) }
export function mx(a: number): string { return `${Math.max(a, NaN)}|${Math.max(a, Infinity) === Infinity}|${Math.min(a, -Infinity) === -Infinity}` }
export function divF(a: number): string { return `${a / Infinity === 0}|${Infinity / a === 0}|${a / 0 === 0}` }
export function keep(a: number): number { return a }
export function inRec(a: number): number { const o = { v: a }; return o.v }
export function neg(a: number): number { return -a }
export function abs(a: number): number { return Math.abs(a) }
