/** T-P6-406: what stays refused beside `Object.freeze({ us })`. */
type Names = readonly string[]
interface Slot { xs: number[] }
interface Len { readonly length: number }

// `object` is the type of the parameter: the list would be converted to it.
function anyObject(o: object): number { return o === null ? 0 : 1 }
export function parameter(us: Names): number { return anyObject(us) }
function holds(o: { readonly a: object }): number { return o.a === null ? 0 : 1 }
export function parameterField(us: Names): number { return holds({ a: us }) }

// The function reads the value as the record shape of its constraint, and a list would lose `length`.
function copied<T extends Len>(x: T): number { return { ...x }.length }
export function shape(us: Names): number { return copied(us) }

// A write into what is frozen: Node throws a `TypeError`.
export function field(): number { const r = Object.freeze({ xs: [1] }) as Slot; r.xs = [1, 2]; return r.xs.length }
export function innerFrozen(): number { const r = Object.freeze({ xs: Object.freeze([1]) as number[] }); r.xs.push(2); return r.xs.length }
export function innerNamed(): number { const xs = Object.freeze([1]) as number[]; const r = Object.freeze({ xs }); r.xs.push(2); return r.xs.length }

// `Object.freeze` is shallow: the list below is written, and both names show it.
export function shared(): number { const xs = [1]; const r = Object.freeze({ xs }); xs.push(2); return r.xs.length }
export function sharedBack(): number { const xs = [1]; const r = Object.freeze({ xs }); r.xs.push(2); return xs.length }
export function below(): number { const r = Object.freeze({ xs: [1] }); r.xs.push(2); return r.xs.length }
export function sharedMap(): number { const m = new Map<string, number>(); const r = Object.freeze({ m }); m.set("a", 1); return r.m.size }
export function sharedDate(): number { const d = new Date(1); const r = Object.freeze({ d }); d.setTime(5); return r.d.getTime() }
