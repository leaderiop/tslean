// T-P6-153: a `Set` spread in an array literal whose elements are wider than the set's own. Each function lists what the
// literal holds, in order.

const NUMS: ReadonlySet<number> = new Set<number>([3, 1, 2])
const STRS: ReadonlySet<string> = new Set<string>(["b", "a"])
const FLAGS: ReadonlySet<boolean> = new Set<boolean>([false, true])
const NONE: ReadonlySet<number> = new Set<number>()

function nums(xs: readonly (number | null)[]): string { let out = ""; for (const e of xs) out += e === null ? "null," : `n${e},`; return out }
function optional(xs: readonly (number | undefined)[]): string { let out = ""; for (const e of xs) out += e === undefined ? "undefined," : `n${e},`; return out }
function either(xs: readonly (number | null | undefined)[]): string { let out = ""; for (const e of xs) out += e === null ? "null," : e === undefined ? "undefined," : `n${e},`; return out }
function strs(xs: readonly (string | null)[]): string { let out = ""; for (const e of xs) out += e === null ? "null," : `s${e},`; return out }
function bools(xs: readonly (boolean | null)[]): string { let out = ""; for (const e of xs) out += e === null ? "null," : e ? "yes," : "no,"; return out }
function kinds(xs: readonly (number | string)[]): string { let out = ""; for (const e of xs) out += typeof e === "number" ? `n${e},` : `s${e},`; return out }
function anything(v: unknown): string {
  if (!Array.isArray(v)) return "no list"
  const list: readonly unknown[] = v
  let out = ""
  for (const e of list) out += e === null ? "null," : e === undefined ? "undefined," : typeof e === "number" ? `n${e},` : typeof e === "string" ? `s${e},` : "other,"
  return out
}

// The literal takes its own type.
export function nullLast(): string { const a = [...NUMS, null]; return nums(a) }
export function nullFirst(): string { const a = [null, ...NUMS]; return nums(a) }
export function undefLast(): string { const a = [...NUMS, undefined]; return optional(a) }
export function undefFirst(): string { const a = [undefined, ...NUMS]; return optional(a) }
export function bothLast(): string { const a = [...NUMS, null, undefined]; return either(a) }
export function bothFirst(): string { const a = [null, undefined, ...NUMS]; return either(a) }
export function around(): string { const a = [null, ...NUMS, undefined, ...NONE, 7, ...NUMS]; return either(a) }
export function strings(): string { const a = [...STRS, null]; return strs(a) }
export function flags(): string { const a = [...FLAGS, null]; return bools(a) }
function given(s: ReadonlySet<number>): string { const a = [...s, null]; return nums(a) }
export function parameter(): string { return given(NUMS) }
type Ids = Set<number>
function givenIds(s: Ids): string { const a = [null, ...s]; return nums(a) }
export function aliased(): string { return givenIds(new Set<number>([8, 9])) }
type Digit = 7
function givenDigits(s: ReadonlySet<Digit>): string { const a = [...s, null]; return nums(a) }
export function digits(): string { return givenDigits(new Set<Digit>([7])) }
type Side = "left" | "right"
function givenSides(s: ReadonlySet<Side>): string { const a = [...s, null]; return strs(a) }
export function literals(): string { return givenSides(new Set<Side>(["right", "left"])) }
export function inline(): string { return nums([...new Set<number>([6, 6, 5]), null]) }

// A declared slot.
export function declaredNull(): string { const a: readonly (number | null)[] = [...NUMS, null]; return nums(a) }
export function declaredUndef(): string { const a: readonly (number | undefined)[] = [undefined, ...NUMS]; return optional(a) }
export function declaredBoth(): string { const a: readonly (number | null | undefined)[] = [...NUMS, null]; return either(a) }
export function declaredAlone(): string { const a: readonly (number | null)[] = [...NUMS]; return nums(a) }
export function argument(): string { return either([...NUMS, undefined, null]) }
function make(): readonly (number | null)[] { return [null, ...NUMS] }
export function returned(): string { return nums(make()) }

// An `unknown` slot.
export function unknownNull(): string { return anything([...NUMS, null]) }
export function unknownNullFirst(): string { return anything([null, ...NUMS]) }
export function unknownUndef(): string { return anything([undefined, ...NUMS]) }
export function unknownUndefLast(): string { return anything([...NUMS, undefined]) }
export function unknownBoth(): string { return anything([...STRS, null, undefined]) }
export function unknownBothFirst(): string { return anything([null, undefined, ...STRS]) }
export function unknownList(): string { const a: readonly unknown[] = [null, ...NUMS, undefined]; return anything(a) }

// Elements of two kinds, and the set's own elements, which take no conversion.
export function mixed(): string { const a: readonly (number | string)[] = [...NUMS, "x", ...STRS]; return kinds(a) }
export function same(): string { const a = [0, ...NUMS]; return nums(a) }

// Only the spread of a set lists values: an array beside it is spread as it is, and a set that is an item stays a set.
export function besideArray(): string { const list: readonly number[] = [9, 8]; const a = [...list, ...NUMS, null]; return nums(a) }
export function setItems(): string { const a = [NUMS, NONE]; let out = ""; for (const s of a) out += `${s.size},`; return out }

export const CONST: readonly (number | null)[] = [...new Set<number>([4, 4, 5]), null]
export const CONST_LENGTH: number = CONST.length
