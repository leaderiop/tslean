// a function with a result where none is expected
const five = (): number => 5
export function isU(): boolean { const f: () => void = five; const r = f(); return r === undefined }
export function kind(): string { const f: () => void = five; const r = f(); return typeof r }
export function text(): string { const f: () => void = five; return `${f()}` }
export function inList(): string { const f: () => void = five; return [f()].map((x) => typeof x).join() }
export function cbk(g: () => void): boolean { const r = g(); return r === undefined }
export function runCbk(): boolean { return cbk(five) }
export function each(): string { const r = [1].map((): void => {}); return typeof r[0] }
export function opt(): string { const f: (() => void) | undefined = five; const r = f(); return r === undefined ? "u" : "v" }
export function gen<T>(f: () => T): T { return f() }
export function viaGen(): string { const f: () => void = five; const r = gen<void>(f); return r === undefined ? "u" : "v" }
export function orElse(): string { const f: () => void = five; const r: unknown = f(); return r === undefined ? "u" : "v" }
