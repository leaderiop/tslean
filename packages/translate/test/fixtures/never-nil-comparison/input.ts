// T-P6-183: a value that is never a nil compared with one, and unary `-` of a value that is no number.

type Fn = (n: number) => number
export enum Level { Low = "1", High = "x" }
interface Handlers { readonly run: Fn; readonly at: Date }

export function fnParam(h: (n: number) => number): number { return h === undefined ? 1 : 2 }
export function fnNull(h: (n: number) => number): number { return h === null ? 1 : 2 }
export function fnNot(h: Fn): boolean { return h !== undefined }
export function fnNotNull(h: Fn): boolean { return h !== null }
export function fnLeft(h: Fn): boolean { return undefined === h }
export function fnLeftNull(h: Fn): boolean { return null !== h }
export function fnNoParam(h: () => number): boolean { return h === undefined }
export function fnLocal(v: number): number { const f = (n: number): number => n; return f !== undefined ? f(v) : 2 }
export function fnUnused(): number { const f = (n: number): number => n; return f !== undefined ? 1 : 2 }
export function fnLambda(): boolean { return ((n: number): number => n) === undefined }
export function fnField(h: Handlers): boolean { return h.run === undefined }
export function fnCoalesce(h: Fn, g: Fn, v: number): number { const k = h ?? g; return k(v) }
// an element may be absent, and an option of a function is still tested
export function fnElement(hs: Fn[], i: number): boolean { return hs[i] === undefined }
export function fnOption(h: Fn | undefined, v: number): number { if (h === undefined) return 0; return h !== undefined ? h(v) : 1 }

function adder(v: number): Fn { if (v < 0) throw new Error("negative"); return (x) => x + v }
// the operand is still evaluated: it throws
export function called(v: number): boolean { return adder(v) === undefined }
export function calledNot(v: number): boolean { return null !== adder(v) }

export function dateParam(d: Date): number { return d === undefined ? 1 : 2 }
export function dateNot(d: Date): boolean { return d !== undefined }
export function dateNull(d: Date): boolean { return d === null }
export function dateNotNull(d: Date): boolean { return d !== null }
export function dateLeft(d: Date): boolean { return undefined === d }
export function dateLeftNull(d: Date): boolean { return null !== d }
export function dateField(h: Handlers): boolean { return h.at === undefined }
export function dateNew(ms: number): boolean { return new Date(ms) === undefined }
export function dateCoalesce(d: Date, e: Date): number { return (d ?? e).getTime() }
export function dateOption(d: Date | null): boolean { return d === null }

export function regExp(r: RegExp): boolean { return r === undefined }
export function error(m: string): boolean { return new RangeError(m) !== null }
export function object(x: {}): boolean { return x === undefined }

export function negString(s: string): number { return -s }
export function negLiteral(): number { return -"12" }
export function negBoolean(b: boolean): number { return -b }
export function negTrue(): number { return -true }
export function negEnum(l: Level): number { return -l }
export function negUnion(s: "1" | "2"): number { return -s }
export function negTwice(s: string): number { return -(-s) }
export function negBoth(b: boolean, s: string): number { return -s + -b }
export function negNumber(n: number): number { return -n }
export function negNumberLiteral(n: 5 | 6): number { return -n }
export function negDate(d: Date): number { return -d }
