export function first(): string { return JSON.stringify([{ p: 1, q: 2 }, { q: 2, p: 1 }]) }
export function second(): string { return JSON.stringify([{ q: 2, p: 1 }, { p: 1, q: 2 }]) }
export function third(): string { return JSON.stringify([{ p: 1, q: 2 }, { q: 2, p: 1 }, { p: 1, q: 2 }]) }
export function fourth(): string { return JSON.stringify([{ p: 1, q: 2 }, { p: 1, q: 2 }, { q: 2, p: 1 }]) }
export function inA(): string { return JSON.stringify({ l: [{ p: 1, q: 2 }, { q: 2, p: 1 }, { p: 1, q: 2 }] }) }
export function inB(): string { return JSON.stringify({ l: [{ p: 1, q: 2 }, { p: 1, q: 2 }, { q: 2, p: 1 }] }) }
export function same(): boolean { return JSON.stringify([{ p: 1, q: 2 }, { q: 2, p: 1 }]) === JSON.stringify([{ q: 2, p: 1 }, { p: 1, q: 2 }]) }
export function same3(): boolean { return JSON.stringify([{ p: 1, q: 2 }, { q: 2, p: 1 }, { p: 1, q: 2 }]) === JSON.stringify([{ p: 1, q: 2 }, { p: 1, q: 2 }, { q: 2, p: 1 }]) }
export function undA(): string { return JSON.stringify([{ p: undefined, q: 1 }, { q: 1, p: undefined }]) }
export function keysA(): string { return Object.keys([{ p: 1, q: 2 }, { q: 2, p: 1 }]).join() }
export function valA(): number { return Object.values({ a: { p: 1, q: 2 }, b: { q: 2, p: 1 } }).length }
