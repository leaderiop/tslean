// a text, a list or a function where an object type is asked: no cast is needed
interface Sized { readonly length: number }
export function keysOf(o: Sized): readonly string[] { return Object.keys(o) }
export function copy(o: Sized): string { return JSON.stringify({ ...o }) }
export function json(o: Sized): string { return JSON.stringify(o) }
export function size(o: Sized): number { return o.length }
export function kind(o: Sized): string { return typeof o }
export function isList(o: Sized): boolean { return Array.isArray(o) }
export function runKeysText(): string { return keysOf("abc").join() }
export function runKeysList(): string { return keysOf([7, 8]).join() }
export function runKeysFn(): string { return keysOf((a: number) => a).join() }
export function runCopy(): string { return copy("ab") }
export function runCopyList(): string { return copy([5]) }
export function runJson(): string { return json([1, 2]) }
export function runJsonText(): string { return json("x") }
export function runSize(): number { return size("abcd") + size([1]) }
export function runKind(): string { return kind("a") + kind([1]) + kind((a: number) => a) }
export function runIsList(): boolean { return isList([1]) }
export function direct(): string { const s: Sized = "hello"; return JSON.stringify(s) }
export function directKeys(): number { const s: Sized = [1, 2, 3]; return Object.keys(s).length }
