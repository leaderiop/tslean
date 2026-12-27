import { read, readAll, text, texts, type U } from "./shared.ts"

// The same of the calls that stay externals: the test gives each a definition.
export function flatMapLists(n: number): number { const us: readonly U[] = texts(n).flatMap((b) => [{ a: 0, ...(b !== undefined ? { b } : {}) }, { a: 1 }]); return readAll(us) }
export function flatMapOnes(n: number): number { const us: readonly U[] = texts(n).flatMap((b) => ({ a: 0, ...(b !== undefined ? { b } : {}) })); return readAll(us) }
export function fromCallback(n: number): number { const us: readonly U[] = Array.from(texts(n), (b) => ({ a: 0, ...(b !== undefined ? { b } : {}) })); return readAll(us) }
export function fromList(n: number): number { const b = text(n); const us: readonly U[] = Array.from([{ a: 0, ...(b !== undefined ? { b } : {}) }]); return readAll(us) }
export function ofOnes(n: number): number { const b = text(n); const us: readonly U[] = Array.of({ a: 0, ...(b !== undefined ? { b } : {}) }, { a: 1, ...(b !== undefined ? { b } : {}) }); return readAll(us) }
export function withOne(n: number): number { const b = text(n); const us: readonly U[] = [{ a: 0, ...(b !== undefined ? { b } : {}) }, { a: 1, b: "kk" }].with(1, { a: 2, ...(b !== undefined ? { b } : {}) }); return readAll(us) }
export function concatOnes(n: number): number { const b = text(n); const us: readonly U[] = [{ a: 0, ...(b === undefined ? { b: "k" } : {}) }].concat([{ a: 1, ...(b !== undefined ? { b } : {}) }], { a: 2, ...(b !== undefined ? { b } : {}) }); return readAll(us) }
// Only the type is known of a list that is flattened by a depth, and it says that the key holds a value where it is there (T-P6-298).
export function flatDepth(n: number): number { const b = text(n); const us: readonly U[] = [[{ a: 0, ...(b !== undefined ? { b } : {}) }]].flat(1); return readAll(us) }
// A call that restricts its operand and gives it back builds nothing: what it is given is what it gives.
export function frozenOnes(n: number): number { const us: readonly U[] = Object.freeze(texts(n).map((b) => ({ a: 0, ...(b !== undefined ? { b } : {}) }))); return readAll(us) }
export function sealedOne(n: number): number { const b = text(n); const u: U = Object.seal({ a: n, ...(b !== undefined ? { b } : {}) }); return read(u) }
