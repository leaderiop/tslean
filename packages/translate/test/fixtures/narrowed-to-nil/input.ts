/** T-P6-133: a value the checker narrowed to `null` or `undefined` is read as that nil. */

export type N = number | null | undefined
export type One = number | null
export interface Holder { readonly v: number | null; readonly w: N; readonly o?: number }
export interface Outer { readonly inner?: { readonly n: number; readonly o?: number } }

function takeNull(n: null): boolean { return n === null }
function takeUndef(n: undefined): boolean { return n === undefined }

// The three probes of the task, for one nil and for both: a return, an external argument, a program-call argument.
export function oneNull(y: number | null): null { if (y !== null) throw new Error("x"); return y }
export function oneUndef(y: number | undefined): undefined { if (y !== undefined) throw new Error("x"); return y }
export function bothNull(y: N): null { if (y !== null) throw new Error("x"); return y }
export function bothUndef(y: N): undefined { if (y !== undefined) throw new Error("x"); return y }
export function throughAlias(y: One): null { if (y !== null) throw new Error("x"); return y }
export function byTypeof(y: number | null): null { if (typeof y === "number") throw new Error("x"); return y }
export function externalOne(xs: (number | null)[], y: number | null): boolean { if (y !== null) return false; return xs.includes(y) }
export function externalBoth(xs: N[], y: N): boolean { if (y !== undefined) return false; return xs.includes(y) }
export function programOne(y: number | null): boolean { if (y !== null) return false; return takeNull(y) }
export function programBoth(y: N): boolean { if (y !== undefined) return false; return takeUndef(y) }

// A local, one only ever given a nil, a module constant.
export function localNull(y: number | null): null { if (y !== null) throw new Error("x"); const z = y; return z }
export function localOption(y: number | null): number | null { if (y !== null) return 0; const z: number | null = y; return z }
export function localBoth(y: N): N { if (y !== null) return 0; const z: N = y; return z }
export function assignedNil(b: boolean): null { let y: number | null = null; if (b) { y = null } return y }
const NONE: number | null = null as number | null
export function constantNull(): null { if (NONE !== null) throw new Error("x"); return NONE }

// A field, an optional field, a field behind `?.`, a tuple member, an array element.
export function fieldOne(h: Holder): null { if (h.v !== null) throw new Error("x"); return h.v }
export function fieldBoth(h: Holder): undefined { if (h.w !== undefined) throw new Error("x"); return h.w }
export function fieldOptional(h: Holder): undefined { if (h.o !== undefined) throw new Error("x"); return h.o }
export function fieldChained(d: Outer): undefined { if (d.inner?.n !== undefined) throw new Error("x"); return d.inner?.n }
export function fieldChainedOptional(d: Outer): undefined { if (d.inner?.o !== undefined) throw new Error("x"); return d.inner?.o }
export function memberOne(t: readonly [string, number | null]): null { if (t[1] !== null) throw new Error("x"); return t[1] }
export function memberBoth(t: readonly [string, N]): undefined { if (t[1] !== undefined) throw new Error("x"); return t[1] }
export function element(xs: readonly number[]): undefined { if (xs[0] !== undefined) throw new Error("x"); return xs[0] }

// An arm, a record slot, an array item, a cast.
export function arm(y: number | null, c: boolean): null { if (y !== null) throw new Error("x"); return c ? y : null }
export function slot(y: number | null): { readonly a: number | null } { if (y !== null) return { a: 1 }; return { a: y } }
export function item(y: number | null): null[] { if (y !== null) return []; return [y] }
export function cast(y: number | null): null { if (y !== null) throw new Error("x"); return y as null }

export function chained(y: number | null, z: number): number { return y ?? y ?? z }
export function coalesced(y: number | null, d: number | null): number | null { if (y !== null) return 0; return y ?? d }
export function coalescedFallible(y: number | null, a: number): number | null { if (y !== null) return 0; return y ?? (a > 0 ? a * 2 : null) }
// The nil lands where an option is expected, and is read where the option itself is tested.
export function optionOne(y: number | null): number | null { if (y !== null) return 1; return y }
export function optionBoth(y: N): number | undefined { if (y !== undefined) return 1; return y }
export function tested(y: N): boolean { if (y !== null) return false; if (y) return false; return y === null && !y && typeof y === "object" }

export function optionUndef(y: number | undefined): number | undefined { if (y !== undefined) return 1; return y }
export function widened(y: number | null): N { if (y !== null) return 1; return y }

// Controls: nothing was narrowed away, or the present value was kept.
export function present(y: number | null): number | null { if (y === null) return 0; return y }
export function plainNull(y: null): null { return y }
export function plainField(h: { readonly u: undefined }): undefined { return h.u }
export function plainElement(xs: readonly undefined[]): undefined { return xs[0] }
export function carrierElement(xs: readonly unknown[]): undefined { if (xs[0] !== undefined) throw new Error("x"); return xs[0] }
export function plainMember(t: readonly [string, undefined]): undefined { return t[1] }

// The predicate is false: the value is not the nil the checker narrowed it to.
function claimsNull(v: N): v is null { return true }
function claimsUndef(v: N): v is undefined { return true }
export function lieOne(y: number | null): null { if (!claimsNull(y)) throw new Error("x"); return y }
export function lieNull(y: N): null { if (!claimsNull(y)) throw new Error("x"); return y }
export function lieUndef(y: N): undefined { if (!claimsUndef(y)) throw new Error("x"); return y }
export function lieOption(y: number | null): number | null { if (!claimsNull(y)) return 1; return y }
export function lieOther(y: N): number | undefined { if (!claimsUndef(y)) return 1; return y }
