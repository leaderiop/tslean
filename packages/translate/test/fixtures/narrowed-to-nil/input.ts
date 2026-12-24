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
export function unit(s: string): undefined { if (s[0] !== undefined) throw new Error("x"); return s[0] }
export function unitOption(s: string): string | undefined { if (s[0] !== undefined) return "k"; return s[0] }
export function unitChained(h: { readonly s?: string }): undefined { if (h.s?.[0] !== undefined) throw new Error("x"); return h.s?.[0] }

// An arm, a record slot, an array item, a cast.
export function arm(y: number | null, c: boolean): null { if (y !== null) throw new Error("x"); return c ? y : null }
export function slot(y: number | null): { readonly a: number | null } { if (y !== null) return { a: 1 }; return { a: y } }
export function item(y: number | null): null[] { if (y !== null) return []; return [y] }
export function cast(y: number | null): null { if (y !== null) throw new Error("x"); return y as null }

export function chained(y: number | null, z: number): number { return y ?? y ?? z }
export function coalesced(y: number | null, d: number | null): number | null { if (y !== null) return 0; return y ?? d }
export function coalescedFallible(y: number | null, a: number): number | null { if (y !== null) return 0; return y ?? (a > 0 ? a * 2 : null) }
// Both operands are a nil: the value is the right one.
export function nilThenNull(y: number | null): null { if (y !== null) throw new Error("x"); return y ?? null }
export function nilThenUndef(y: N): undefined { if (y !== undefined) throw new Error("x"); return y ?? undefined }
export function nilThenOther(y: number | null): undefined { if (y !== null) throw new Error("x"); return y ?? undefined }
export function nilTwice(y: number | null): null { if (y !== null) throw new Error("x"); return y ?? y }
export function undefTwice(y: N): undefined { if (y !== undefined) throw new Error("x"); return y ?? y }
export function nilPair(y: number | null, z: string | null): null { if (y !== null || z !== null) throw new Error("x"); return y ?? z }
export function nilTwiceOption(y: number | null): number | null { if (y !== null) return 0; return y ?? y }
export function undefTwiceOption(y: N): N { if (y !== undefined) return 1; return y ?? y }
export function nilThrice(y: number | null): number | null { if (y !== null) return 0; return y ?? y ?? null }
export function nilTwiceThen(y: number | null, d: number | null): number | null { if (y !== null) return 0; return y ?? y ?? d }
export function thenNilTwice(y: number | null, d: number | null): number | null { if (y !== null) return 0; return d ?? (y ?? y) }
export function nilTwiceArm(y: number | null, a: number): number | null { if (y !== null) return 0; return y ?? y ?? (a > 0 ? a : null) }
export function nilTwiceFallible(y: number | null, a: number): number | null { if (y !== null) return 0; return y ?? y ?? (a > 0 ? positive(a) : null) }
export function nilPairOption(y: number | null, z: number | null): number | null { if (y !== null || z !== null) return 0; return y ?? z }
export function nilPairThen(y: number | null, z: number | null, d: number | null): number | null { if (y !== null || z !== null) return 0; return y ?? z ?? d }
function positive(a: number): number { if (a > 5) throw new Error("x"); return a }
// The result is `T | null | undefined`: either nil of the left operand selects the right one.
export function joinBoth(y: N, z: N): N { if (y !== undefined) return 1; return y ?? z }
export function joinBothNull(y: N, z: N): N { if (y !== null) return 1; return y ?? z }
export function joinOne(y: number | null, z: N): N { if (y !== null) return 1; return y ?? z }
export function joinUndef(y: number | undefined, z: N): N { if (y !== undefined) return 1; return y ?? z }
export function joinText(y: string | null, z: N): N { if (y !== null) return 1; return y ?? z }
export function joinHeld(y: number | null, z: N): N { return y ?? z }
export function joinTwice(y: N, z: N): N { if (y !== undefined) return 1; return y ?? y ?? z }
export function joinThen(y: N, z: N): number { if (y !== undefined) return 1; return y ?? z ?? 9 }
export function joinField(h: Holder): N { if (h.v !== null) return 1; return h.v ?? h.w }
export function joinElement(xs: readonly number[], z: N): N { if (xs[0] !== undefined) return 1; return xs[0] ?? z }
export function joinElementHeld(xs: readonly number[], z: N): N { return xs[0] ?? z }
export function joinConst(y: N, z: N): N { if (y !== undefined) return 1; const q = y ?? z; return q }
export function joinItem(y: N, z: N): N[] { if (y !== undefined) return []; return [y ?? z] }
export function joinAssigned(y: N, z: N): N { if (y !== undefined) return 1; let r: N = y; r = r ?? z; return r }
export function joinArm(y: N, a: number): N { if (y !== undefined) return 1; return y ?? (a > 0 ? positive(a) : null) }
export function joinArmHeld(y: number | null, a: number): N { return y ?? (a > 0 ? positive(a) : undefined) }
// A right operand that can fail runs only when it is selected.
function wide(a: number): N { if (a > 5) throw new Error("x"); return a > 0 ? a : a < 0 ? undefined : null }
export function joinCall(y: N, a: number): N { if (y !== undefined) return 1; return y ?? wide(a) }
export function joinCallHeld(y: number | null, a: number): N { return y ?? wide(a) }
export function joinNested(y: number | null, a: number): N { return y ?? (a > 3 ? wide(a) : a > 0 ? undefined : null) }
export function joinLong(xs: readonly number[], z: N): N { return xs[0] ?? (xs[1] ?? (xs[2] ?? (xs[3] ?? (xs[4] ?? (xs[5] ?? (xs[6] ?? (xs[7] ?? z))))))) }
export function joinOption(y: N, d: number | null): number | null { return y ?? d }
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
function claimsUnit(v: string | undefined): v is undefined { return true }
export function lieUnit(s: string): undefined { if (!claimsUnit(s[0])) throw new Error("x"); return s[0] }
export function lieJoin(y: number | null, z: N): N { if (!claimsNull(y)) return 1; return y ?? z }
export function lieOption(y: number | null): number | null { if (!claimsNull(y)) return 1; return y }
export function lieOther(y: N): number | undefined { if (!claimsUndef(y)) return 1; return y }
export function lieCoalesced(y: number | null): null { if (!claimsNull(y)) throw new Error("x"); return y ?? null }
// The left operand's check runs before the right one's throw.
function thrown(): null { throw new Error("x") }
export function lieThenThrow(y: number | null): null { if (!claimsNull(y)) throw new Error("x"); return y ?? thrown() }
// At an option result the left operand is still the option it is held at: a present value is that value, as in Node.
export function lieLeft(y: number | null, d: number | null): number | null { if (!claimsNull(y)) return 1; return y ?? d }
