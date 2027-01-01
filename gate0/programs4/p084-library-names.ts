// a name of the library that the program defines again
const Number2 = (s: string): number => s.length
function parseInt(s: string): number { return s.length * 2 }
const Math = { max: (a: number, b: number): number => a - b, PI: 3 }
export function own(s: string): number { return parseInt(s) }
export function ownM(a: number, b: number): number { const f = Math.max; return f(a, b) }
export function pi(): number { return Math.PI }
export function n2(s: string): number { return Number2(s) }
export function inner(s: string): string { const String = (x: string): string => x + "!"; return String(s) }
export function param(isNaN: (x: number) => boolean, x: number): boolean { return isNaN(x) }
export function undef(): string { const undefined = "u"; return undefined }
export function nan(): string { const NaN = "n"; return NaN }
export function infin(Infinity: number): number { return Infinity + 1 }
