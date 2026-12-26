// S6 and S7: an external is applied to a value the model has simplified (a fraction, -0, key order, function text, frozen state, a key that holds undefined)
interface P { readonly a: number; readonly b: number }
interface Q { readonly a: number }
type T = { readonly a: number; readonly b: number }
interface OU { readonly a?: number | undefined }
const inc1 = (x: number): number => x + 1
const inc2 = (y: number): number => y + 1
export function toFixedEq(): boolean { const a = 0.25; const b = 0.75; return a.toFixed(2) === b.toFixed(2) }
export function toStringEq(): boolean { const a = 0.25; const b = 0.75; return a.toString() === b.toString() }
export function joinEq(): boolean { return [0.25].join() === [0.75].join() }
export function jsonFractionEq(): boolean { return JSON.stringify({ a: 0.25 }, null, 2) === JSON.stringify({ a: 0.75 }, null, 2) }
export function localeZeroEq(): boolean { const a = 0; const b = -0; return a.toLocaleString() === b.toLocaleString() }
export function jsonOrderEq(): boolean { const p: P = { a: 1, b: 2 }; const q: P = { b: 2, a: 1 }; return JSON.stringify(p) === JSON.stringify(q) }
export function jsonIndentOrderEq(): boolean { const p: P = { a: 1, b: 2 }; const q: P = { b: 2, a: 1 }; return JSON.stringify(p, null, 2) === JSON.stringify(q, null, 2) }
export function keysOrderEq(): boolean { const p: P = { a: 1, b: 2 }; const q: P = { b: 2, a: 1 }; return Object.keys(p).join() === Object.keys(q).join() }
export function functionTextEq(): boolean { return inc1.toString() === inc2.toString() }
export function frozenEq(): boolean { const b: Q = Object.freeze({ a: 1 }); const d: Q = { ...b }; return Object.isFrozen(b) === Object.isFrozen(d) }
export function log2Eq(): boolean { return Math.log2(0.25) === Math.log2(0.125) }
export function clz32Eq(): boolean { return Math.clz32(0.5) === Math.clz32(1.5) }
export function lastIndexOfEq(): boolean { return [0.25, 0.75].lastIndexOf(0.25) === [0.25, 0.75].lastIndexOf(0.75) }
export function atan2Eq(): boolean { return Math.atan2(0, -4) === Math.atan2(-0, -4) }
export function namesOrderEq(): boolean { const p: P = { a: 1, b: 2 }; const q: P = { b: 2, a: 1 }; return Object.getOwnPropertyNames(p).join() === Object.getOwnPropertyNames(q).join() }
export function valuesOrderEq(): boolean { const p: T = { a: 1, b: 2 }; const q: T = { b: 2, a: 1 }; return Object.values(p).join() === Object.values(q).join() }
export function hasOwnUndefinedEq(): boolean { const o: OU = { a: undefined }; const p: OU = {}; return Object.hasOwn(o, "a") === Object.hasOwn(p, "a") }
export function keysUndefinedEq(): boolean { const o: OU = { a: undefined }; const p: OU = {}; return Object.keys(o).length === Object.keys(p).length }
export function toFixedWhole(): boolean { const a = 1; const b = 2; return a.toFixed(2) === b.toFixed(2) }
export function startsWithText(): boolean { return "ab".startsWith("a") === "ab".startsWith("b") }
export function repeatText(): string { return "ab".repeat(2) }
