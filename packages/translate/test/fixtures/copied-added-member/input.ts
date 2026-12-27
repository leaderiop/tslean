// T-P6-266: a member that comes to a type by an added `extends`, copied by a mapped type. A type predicate claims the copy of a value
// that is made without the member. The members have names that Lean's own types have, and that JavaScript gives other values.
interface Added {
  readonly isEmpty: boolean
  readonly head: number
  readonly reverse: readonly number[]
  readonly fst: number
  readonly snd: string
  readonly val: number
  readonly keys: number
  readonly units: number
  readonly hint?: number
  readonly length: number
}
declare global {
  interface Date extends Added {}
}
type Copy<K extends keyof Added> = Pick<Date, K>
type Twice<K extends keyof Added> = Readonly<Copy<K>>
type Own<K extends keyof Added> = { readonly [P in K]: Date[P] }
interface Heir extends Pick<Date, "units" | "isEmpty"> {}
interface Rec { readonly a: number }
type Both = { readonly t: "x"; readonly a: number } | { readonly t: "y"; readonly c: string }
type Dict = Readonly<Record<string, number>>
const isListEmpty = (x: readonly number[]): x is readonly number[] & Copy<"isEmpty"> => true
export function listEmpty(x: readonly number[]): boolean { return isListEmpty(x) ? x.isEmpty : false }
const isListHead = (x: readonly number[]): x is readonly number[] & Copy<"head"> => true
export function listHead(x: readonly number[]): number { return isListHead(x) ? x.head : 0 }
const isListReverse = (x: readonly number[]): x is readonly number[] & Copy<"reverse"> => true
export function listReverse(x: readonly number[]): readonly number[] { return isListReverse(x) ? x.reverse : [] }
const isListHint = (x: readonly number[]): x is readonly number[] & Copy<"hint"> => true
export function listHint(x: readonly number[]): number { return isListHint(x) ? x.hint ?? 7 : 0 }
const isListTwice = (x: readonly number[]): x is readonly number[] & Twice<"units"> => true
export function listTwice(x: readonly number[]): number { return isListTwice(x) ? x.units : 0 }
const isListPartial = (x: readonly number[]): x is readonly number[] & Partial<Copy<"isEmpty">> => true
export function listPartial(x: readonly number[]): boolean { return isListPartial(x) ? x.isEmpty ?? true : false }
const isListOmit = (x: readonly number[]): x is readonly number[] & Omit<Copy<"units" | "head">, "units"> => true
export function listOmit(x: readonly number[]): number { return isListOmit(x) ? x.head : 0 }
const isListOwn = (x: readonly number[]): x is readonly number[] & Own<"isEmpty"> => true
export function listOwn(x: readonly number[]): boolean { return isListOwn(x) ? x.isEmpty : false }
const isListHeir = (x: readonly number[]): x is readonly number[] & Heir => true
export function listHeir(x: readonly number[]): boolean { return isListHeir(x) ? x.isEmpty : false }
const isTextEmpty = (x: string): x is string & Copy<"isEmpty"> => true
export function textEmpty(x: string): boolean { return isTextEmpty(x) ? x.isEmpty : false }
const isTextUnits = (x: string): x is string & Copy<"units"> => true
export function textUnits(x: string): number { return isTextUnits(x) ? x.units : 0 }
const isTextHint = (x: string): x is string & Copy<"hint"> => true
export function textHint(x: string): number { return isTextHint(x) ? x.hint ?? 7 : 0 }
const isPairFst = (x: readonly [number, string]): x is readonly [number, string] & Copy<"fst"> => true
export function pairFst(x: readonly [number, string]): number { return isPairFst(x) ? x.fst : 0 }
const isPairSnd = (x: readonly [number, string]): x is readonly [number, string] & Copy<"snd"> => true
export function pairSnd(x: readonly [number, string]): string { return isPairSnd(x) ? x.snd : "" }
const isSetKeys = (x: ReadonlySet<string>): x is ReadonlySet<string> & Pick<Copy<"units" | "head">, "head"> => true
export function setKeys(x: ReadonlySet<string>): number { return isSetKeys(x) ? x.head : 0 }
const isNumberVal = (x: number): x is number & Copy<"val"> => true
export function numberVal(x: number): number { return isNumberVal(x) ? x.val : 0 }
const isFlagHint = (x: boolean): x is boolean & Copy<"hint"> => true
export function flagHint(x: boolean): number { return isFlagHint(x) ? x.hint ?? 7 : 0 }
const isRecordUnits = (x: Rec): x is Rec & Copy<"units"> => true
export function recordUnits(x: Rec): number { return isRecordUnits(x) ? x.units : 0 }
const isRecordHint = (x: Rec): x is Rec & Copy<"hint"> => true
export function recordHint(x: Rec): number { return isRecordHint(x) ? x.hint ?? 7 : 0 }
const isUnionHint = (x: Both): x is Both & Copy<"hint"> => true
export function unionHint(x: Both): number { return isUnionHint(x) ? x.hint ?? 7 : 0 }
const isDictHint = (x: Dict): x is Dict & Copy<"hint"> => true
export function dictHint(x: Dict): number { return isDictHint(x) ? x.hint ?? 7 : 0 }
const isDictUnits = (x: Dict): x is Dict & Copy<"units"> => true
export function dictUnits(x: Dict): number { return isDictUnits(x) ? x.units : 0 }
const isMaybe = (x: readonly number[] | undefined): x is readonly number[] & Copy<"hint"> => x !== undefined
export function maybeHint(x: readonly number[] | undefined): number { return isMaybe(x) ? (x?.hint ?? 7) : 0 }
export function closureEmpty(x: readonly number[]): boolean { if (!isListEmpty(x)) return true; const f = (): boolean => x.isEmpty; return f() }
export function keyedEmpty(x: readonly number[]): boolean { return isListEmpty(x) ? x["isEmpty"] : true }
// The member is there: by the same copy, a value of the list itself, or a record that has the field.
const isListLength = (x: readonly number[]): x is readonly number[] & Copy<"length"> => true
export function listLength(x: readonly number[]): number { return isListLength(x) ? x.length : 0 }
const isTextLength = (x: string): x is string & Copy<"length"> => true
export function textLength(x: string): number { return isTextLength(x) ? x.length : 0 }
export function copied(x: Readonly<Pick<Date, "hint" | "units">>): number { return (x.hint ?? 7) + x.units }
