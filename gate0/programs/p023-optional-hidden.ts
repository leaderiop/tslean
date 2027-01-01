// a field that the wider type has as optional, and the value holds at another type
interface Opts { readonly name: string; readonly retries?: number }
interface Named { readonly name: string }
const raw = { name: "a", retries: "many" }
const hide = (n: Named): Named => n
export function read(): string { const n: Named = raw; const o: Opts = n; return typeof o.retries }
export function read2(): string { const o: Opts = hide(raw); return typeof o.retries }
export function plus(): string { const o: Opts = hide(raw); return String((o.retries ?? 3) + 1) }
export function has(): boolean { const o: Opts = hide(raw); return o.retries === undefined }
export function dflt(): string { const { retries = 5 }: Opts = hide(raw); return `${retries}` }
export function param(n: Named): Opts { return n }
export function inList(ns: readonly Named[]): readonly (number | undefined)[] { const os: readonly Opts[] = ns; return os.map((o) => o.retries) }
export function viaSpread(n: Named): Opts { return { ...n } }
export function runSpread(): string { return typeof viaSpread(raw).retries }
export function exact(): string { const n: Named = { name: "x" }; const o: Opts = n; return typeof o.retries }
