// values that are not compared with Node: what can be proved of them?
export function fix(a: number): string { return a.toFixed(2) }
export function fixB(a: number): string { return a.toFixed(3) }
export function fix2(): string { const a = 2; return a.toFixed(2) }
export function fixZero(): string { const a = -0; return a.toFixed(2) }
export function fixPlus(): string { const a = 0; return a.toFixed(2) }
export function up(s: string): string { return s.toUpperCase() }
export function low(s: string): string { return s.toLowerCase() }
export function bad(n: number): string { return "a".repeat(n) }
export function badDigits(): string { const a = 1; return a.toFixed(101) }
export function guarded(s: string): number { try { return s.repeat(-1).length } catch { return -1 } }
export function cmp(a: string, b: string): number { return a.localeCompare(b) }
export function root(a: number): number { return Math.sqrt(a) }
export function rootIs(a: number): boolean { return Math.sqrt(a) >= 0 }
export function lastA(xs: readonly ("a" | "b")[]): "a" | "b" | undefined { return xs.findLast((x) => x === "a") }
export function idx(xs: readonly number[], a: number): number { return xs.indexOf(a) }
export function find1(xs: readonly number[]): number { return xs.findIndex((x) => x === 1) }
export function find1b(xs: readonly number[]): number { return xs.findIndex((x) => !(x !== 1)) }
export function q(): boolean { const a: number = 0.1; return a === 1 }
export function third(): number { return 1 / 3 }
export function thirdIsInt(): boolean { return Number.isInteger(1 / 3) }
export function twoThirds(): number { return 2 / 6 }
export function adder(n: number): (x: number) => number { return (x) => x + n }
export function big(): bigint { return 9007199254740993n }
export function bigSame(): boolean { const a: bigint = 9007199254740993n; const b: bigint = 9007199254740992n; return a === b }
