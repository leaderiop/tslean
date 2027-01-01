export function nestA(s: string): string { return JSON.stringify({ z: { y: [s] }, a: true }) }
export function nestB(s: string): string { return JSON.stringify({ a: true, z: { y: [s] } }) }
export function inA(s: string): string { return JSON.stringify({ z: { y: [s], x: 1 } }) }
export function inB(s: string): string { return JSON.stringify({ z: { x: 1, y: [s] } }) }
export function lsA(s: string): string { return JSON.stringify([{ a: 1, b: [s] }]) }
export function lsB(s: string): string { return JSON.stringify([{ b: [s], a: 1 }]) }
export function flA(a: number): string { return JSON.stringify({ a, b: 1 }) }
export function flB(a: number): string { return JSON.stringify({ b: 1, a }) }
interface T { readonly a?: number; readonly l: readonly string[] }
export function opA(): string { const t: T = { a: 1, l: [] }; return JSON.stringify(t) }
export function opB(): string { const t: T = { l: [], a: 1 }; return JSON.stringify(t) }
export function undA(s: string): string { return JSON.stringify({ a: undefined, l: [s] }) }
export function undB(s: string): string { return JSON.stringify({ l: [s] }) }
export function laA(s: string): string { return JSON.stringify([undefined, s]) }
export function laB(s: string): string { return JSON.stringify([null, s]) }
export function numKA(s: string): string { return JSON.stringify({ b: [s], 1: 2 }) }
export function numKB(s: string): string { return JSON.stringify({ 1: 2, b: [s] }) }
export function dupA(s: string): string { const o = { a: [s], b: 2 }; return JSON.stringify({ ...o, a: [s] }) }
export function dupB(s: string): string { const o = { b: 2, a: [s] }; return JSON.stringify({ ...o, a: [s] }) }
export function condA(b: boolean, s: string): string { const o = b ? { p: [s], q: 1 } : { q: 1, p: [s] }; return JSON.stringify(o) }
export function kA(s: string): string { return Object.keys({ p: [s], q: 1 }).join() }
export function kB(s: string): string { return Object.keys({ q: 1, p: [s] }).join() }
export function vA(): string { return Object.values({ p: 2, q: 1 }).join() }
export function vB(): string { return Object.values({ q: 1, p: 2 }).join() }
export function eA(): string { return JSON.stringify(Object.entries({ p: 2, q: 1 })) }
export function eB(): string { return JSON.stringify(Object.entries({ q: 1, p: 2 })) }
export function dA(): string { const d: Readonly<Record<string, number>> = { p: 2, q: 1 }; return Object.keys(d).join() }
export function dB(): string { const d: Readonly<Record<string, number>> = { q: 1, p: 2 }; return Object.keys(d).join() }
export function mA(): string { const m = new Map([["p", 2], ["q", 1]]); return JSON.stringify([...m]) }
export function mB(): string { const m = new Map([["q", 1], ["p", 2]]); return JSON.stringify([...m]) }
export function fA(): string { return Object.keys(Object.fromEntries([["p", 2], ["q", 1]])).join() }
export function asg(s: string): string { return JSON.stringify(Object.assign({ b: [s] }, { a: 1 })) }
