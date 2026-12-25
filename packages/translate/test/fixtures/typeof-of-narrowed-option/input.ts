/** T-P6-179: a type test of an option of a union of primitive members a written type predicate narrowed. Each predicate
 * claims by the value, so it is true of some values and false of others: Node's test reads the value, not the claim. */

export type Text = string | number | boolean
export type Listed = string | readonly string[]
export type Dated = string | Date
export interface Point { readonly x: number }
export type Mixed = string | Date | Point

export interface Holder {
  readonly nullable: Text | null
  readonly optional?: Text
  readonly both: Text | null | undefined
  readonly listed: Listed | null
  readonly dated: Dated | null
}

const strNull = (x: Text | null): x is string | null => x !== true
const strUndef = (x: Text | undefined): x is string | undefined => x !== true
const numNull = (x: Text | null): x is number | null => x !== true
const strNumNull = (x: Text | null): x is string | number | null => x !== true
const literalNull = (x: Text | null): x is "a" | null => x !== true
const strOnlyNull = (x: Text | null | undefined): x is string | null => x !== undefined
const str = (x: Text | null): x is string => x !== true
const nil = (x: Text | null): x is null => x !== true
const undef = (x: Text | undefined): x is undefined => x !== true
const nilOfBoth = (x: Text | null | undefined): x is null => x !== undefined
const nilOfOne = (x: string | null): x is null => x !== "no"
const listNull = (x: Listed | null): x is readonly string[] | null => true
const listUndef = (x: Listed | undefined): x is readonly string[] | undefined => true
const textNull = (x: Listed | null): x is string | null => true
const nilOfListed = (x: Listed | null): x is null => true
const dateNull = (x: Dated | null): x is Date | null => true
const dateUndef = (x: Dated | undefined): x is Date | undefined => true
const dateText = (x: Dated | null): x is string | null => true
const pointNull = (x: Mixed | null): x is Point | null => true

// `typeof` of a local.
export function localNull(x: Text | null): boolean { return strNull(x) ? typeof x === "string" : false }
export function localNullNot(x: Text | null): boolean { return strNull(x) ? typeof x !== "string" : false }
export function localNullObject(x: Text | null): boolean { return strNull(x) ? typeof x === "object" : false }
export function localNullOther(x: Text | null): boolean { return strNull(x) ? typeof x === "number" : false }
export function localNumber(x: Text | null): boolean { return numNull(x) ? typeof x === "number" : false }
export function localUndef(x: Text | undefined): boolean { return strUndef(x) ? typeof x === "string" : false }
export function localUndefAbsent(x: Text | undefined): boolean { return strUndef(x) ? typeof x === "undefined" : false }
export function localUndefOther(x: Text | undefined): boolean { return strUndef(x) ? typeof x === "boolean" : false }
export function localKinds(x: Text | null): boolean { return strNumNull(x) ? typeof x === "string" : false }
export function localLiteral(x: Text | null): boolean { return literalNull(x) ? typeof x === "string" : false }
export function localValue(x: Text | null): string { return strNull(x) ? typeof x : "" }
export function localPresent(x: Text | null): boolean { return str(x) ? typeof x === "string" : false }
export function localLessUndef(x: Text | null | undefined): boolean { return strOnlyNull(x) ? typeof x === "string" : false }
export function checked(x: Text | null): boolean { if (typeof x === "number" || typeof x === "boolean") return true; return typeof x === "string" }

// Of a field, a field behind `?.`, a tuple member and an array element.
export function field(h: Holder): boolean { return strNull(h.nullable) ? typeof h.nullable === "string" : false }
export function fieldOptional(h: Holder): boolean { return strUndef(h.optional) ? typeof h.optional === "string" : false }
export function fieldOther(h: Holder): boolean { return strNull(h.nullable) ? typeof h.nullable === "number" : false }
export function fieldLessUndef(h: Holder): boolean { return strOnlyNull(h.both) ? typeof h.both === "string" : false }
export function chained(h: Holder | undefined): boolean { return strUndef(h?.optional) ? typeof h?.optional === "string" : false }
export function member(t: readonly [number, Text | null]): boolean { return strNull(t[1]) ? typeof t[1] === "string" : false }
export function memberOther(t: readonly [number, Text | null]): boolean { return strNull(t[1]) ? typeof t[1] === "boolean" : false }
export function element(xs: readonly Text[]): boolean { return strUndef(xs[0]) ? typeof xs[0] === "string" : false }
export function elementOther(xs: readonly Text[]): boolean { return strUndef(xs[0]) ? typeof xs[0] === "number" : false }

// `Array.isArray`.
export function listLocal(x: Listed | null): boolean { return listNull(x) ? Array.isArray(x) : false }
export function listText(x: Listed | null): boolean { return textNull(x) ? Array.isArray(x) : false }
export function listTextOf(x: Listed | null): boolean { return textNull(x) ? typeof x === "string" : false }
export function listObject(x: Listed | null): boolean { return textNull(x) ? typeof x === "object" : false }
export function listField(h: Holder): boolean { return listNull(h.listed) ? Array.isArray(h.listed) : false }
export function listMember(t: readonly [number, Listed | null]): boolean { return listNull(t[1]) ? Array.isArray(t[1]) : false }
export function listElement(xs: readonly Listed[]): boolean { return listUndef(xs[0]) ? Array.isArray(xs[0]) : false }

// `instanceof Date`.
export function dateLocal(x: Dated | null): boolean { return dateNull(x) ? x instanceof Date : false }
export function dateTextOf(x: Dated | null): boolean { return dateText(x) ? typeof x === "string" : false }
export function dateArray(x: Dated | null): boolean { return dateText(x) ? Array.isArray(x) : false }
export function dateField(h: Holder): boolean { return dateNull(h.dated) ? h.dated instanceof Date : false }
export function dateMember(t: readonly [number, Dated | null]): boolean { return dateNull(t[1]) ? t[1] instanceof Date : false }
export function dateElement(xs: readonly Dated[]): boolean { return dateUndef(xs[0]) ? xs[0] instanceof Date : false }
export function pointObject(x: Mixed | null): boolean { return pointNull(x) ? typeof x === "object" : false }

// Claimed to be the nil itself: a present value is a model failure, whatever the test.
export function nilObject(x: Text | null): boolean { return nil(x) ? typeof x === "object" : false }
export function nilString(x: Text | null): boolean { return nil(x) ? typeof x === "string" : false }
export function nilValue(x: Text | null): string { return nil(x) ? typeof x : "" }
export function nilOne(x: string | null): boolean { return nilOfOne(x) ? typeof x === "object" : false }
export function nilUndef(x: Text | undefined): boolean { return undef(x) ? typeof x === "undefined" : false }
export function nilBoth(x: Text | null | undefined): boolean { return nilOfBoth(x) ? typeof x === "object" : false }
export function nilListed(x: Listed | null): boolean { return nilOfListed(x) ? Array.isArray(x) : false }
export function nilField(h: Holder): boolean { return nil(h.nullable) ? typeof h.nullable === "object" : false }
export function nilFieldOptional(h: Holder): boolean { return undef(h.optional) ? typeof h.optional === "undefined" : false }
export function nilMember(t: readonly [number, Text | null]): boolean { return nil(t[1]) ? typeof t[1] === "object" : false }
export function nilElement(xs: readonly Text[]): boolean { return undef(xs[0]) ? typeof xs[0] === "undefined" : false }
export function assigned(): boolean { let y: string | number | null = null; const t = typeof y === "object"; y = 1; return t }
export function nilThenKind(x: Text | null): string { if (x === null) return typeof x; return typeof x }
export function nilBothUndef(x: Text | null | undefined): boolean { return nilOfBoth(x) ? typeof x === "undefined" : false }
export function fieldNilBoth(h: Holder): boolean { return nilOfBoth(h.both) ? typeof h.both === "object" : false }
export function chainedNil(h: Holder | undefined): boolean { return undef(h?.optional) ? typeof h?.optional === "undefined" : false }

// Constants: the test is Node's where the claim is false of the value.
export const falseClaim = localNull(1)
export const falseClaimOther = localNullOther(1)
export const falseClaimUndef = localUndef(false)
export const falseClaimMember = member([0, 1])
export const falseClaimElement = element([1])
export const trueClaim = localNull("ab")
export const absent = localNullObject(null)
export const trueNil = nilObject(null)
