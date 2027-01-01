// rounding and checks
export function r(x: number): string { return `${Math.round(x)} ${Math.floor(x)} ${Math.ceil(x)} ${Math.trunc(x)}` }
export function half(x: number): number { return Math.round(x / 2) }
export function cents(x: number): number { return Math.round(x * 100) / 100 }
export function kinds(x: number): string { return `${Number.isInteger(x)} ${Number.isSafeInteger(x)} ${Number.isFinite(x)} ${Number.isNaN(x)} ${isNaN(x)} ${isFinite(x)}` }
export function next(x: number): boolean { return x + 1 === x }
export function mid(lo: number, hi: number): number { return Math.floor((lo + hi) / 2) }
export function sq(x: number): string { return `${Math.sqrt(x)} ${Math.cbrt(x)} ${Math.hypot(x, x)}` }
export function fr(x: number): number { return Math.fround(x) }
export function clz(x: number): number { return Math.clz32(x) }
