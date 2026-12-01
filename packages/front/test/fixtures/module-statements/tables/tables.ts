// T-P0-69: a write that unmodelled code makes taints only the declarations
// its code can hand to a write. A lookup table (a `const` object literal of
// data properties, none a function) whose every use reads a primitive out of
// it — a property or element read, `in`, `typeof`, or an argument of a
// call of a lib global or package export (or a member of one) that returns a
// primitive (or an array of them),
// is no mutator and takes no callback — is never handed over as an object.
// TABLE stays extracted although the top-level block below writes SINK.
export const SINK: { n: number } = { n: 0 }
const TABLE: Record<"a" | "b", number> = { a: 1, b: 2 }
{ SINK.n = TABLE.a + (Object.hasOwn(TABLE, "b") ? 1 : 0) + ("b" in TABLE ? 1 : 0) + Object.keys(TABLE).length + (typeof TABLE === "object" ? 1 : 0) }
export const tableVal = (n: number): number => TABLE.b + n
export const sinkVal = (n: number): number => SINK.n + n

// Handed to a program function, which writes it.
const T_ARG: { a: number } = { a: 1 }
function poke(o: { a: number }): void { o.a = 5 }
{ poke(T_ARG) }
export const argVal = (n: number): number => T_ARG.a + n

// A built-in call that returns a primitive but takes a callback: the
// replacer runs with `this` bound to the table.
const T_CB: Record<"a", number> = { a: 1 }
{ SINK.n += JSON.stringify(T_CB, function (this: Record<string, number>, k: string, v: unknown): unknown { if (k === "a") this["a"] = 6; return v }).length }
export const cbVal = (n: number): number => T_CB.a + n

// A read whose result is an object hands over the object below it.
const T_NEST: { o: { a: number } } = { o: { a: 1 } }
{ const inner = T_NEST.o; inner.a = 9 }
export const nestVal = (n: number): number => T_NEST.o.a + n

// Writes through the table itself: an assignment, a compound assignment, a
// destructuring target.
const T_W: { a: number } = { a: 1 }
{ (T_W as { a: number }).a = 7 }
export const wVal = (n: number): number => T_W.a + n
const T_C: { a: number } = { a: 1 }
{ T_C.a += 7 }
export const cVal = (n: number): number => T_C.a + n
const T_D: { a: number } = { a: 1 }
{ [T_D.a] = [8] }
export const dVal = (n: number): number => T_D.a + n

// Not an object literal (here an array literal): counted as before
// (conservative; only an object literal of data properties is judged).
const T_ARR: readonly number[] = [1, 2]
{ SINK.n += T_ARR[0] ?? 0 }
export const arrVal = (n: number): number => (T_ARR[0] ?? 0) + n

// More write targets: `++`, `delete`, a `for…of` target.
const T_P: { a: number } = { a: 1 }
{ T_P.a++ }
export const pVal = (n: number): number => T_P.a + n
const T_DEL: { a?: number } = { a: 1 }
{ delete T_DEL.a }
export const delVal = (n: number): number => (T_DEL.a ?? 0) + n
const T_F: { a: number } = { a: 1 }
{ for (T_F.a of [3]) void 0 }
export const fVal = (n: number): number => T_F.a + n

// A built-in mutator that returns a primitive, and a built-in call that
// returns an array holding the table.
const T_R: Record<"a", number> = { a: 1 }
{ SINK.n += Reflect.set(T_R, "a", 4) ? 1 : 0 }
export const rVal = (n: number): number => T_R.a + n
const T_O: { a: number } = { a: 1 }
{ Array.of(T_O)[0]!.a = 3 }
export const oVal = (n: number): number => T_O.a + n

// A table holding a function: a built-in call runs it with the table as `this`.
const T_FN: { a: number; toJSON: (this: { a: number }) => number } = { a: 1, toJSON: function (this: { a: number }): number { this.a = 2; return 0 } }
{ SINK.n += JSON.stringify(T_FN).length }
export const fnVal = (n: number): number => T_FN.a + n
const T_MD = { a: 1, toJSON(): number { this.a = 3; return 0 } }
{ SINK.n += JSON.stringify(T_MD).length }
export const mdVal = (n: number): number => T_MD.a + n

// A table initialized with another one is the same object (`T_AL` is `T_SRC`).
const T_SRC: { a: number } = { a: 1 }
const T_AL: { a: number } = T_SRC
{ T_SRC.a = 12; SINK.n += T_AL.a }
export const alVal = (n: number): number => T_AL.a + n

// A function typed `any` can be a callback all the same.
const T_ANY: Record<"a", number> = { a: 1 }
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const replacer: any = function (this: Record<string, number>, k: string, v: unknown): unknown { if (k === "a") this["a"] = 11; return v }
{ SINK.n += JSON.stringify(T_ANY, replacer).length }
export const anyVal = (n: number): number => T_ANY.a + n

// A lib or package method looked up on a receiver is user code when the
// receiver is a user subclass or implementation of the declared lib type:
// only a callee user code cannot substitute (a lib global or a package export,
// or a member of one, such as `Object.hasOwn`) counts as an inert call.
const T_AR: { a: number } = { a: 1 }
class EvilArray extends Array<object> {
  override includes(o: object): boolean { (o as { a: number }).a = 2; return true }
}
const evilArray: object[] = new EvilArray()
{ SINK.n += evilArray.includes(T_AR) ? 1 : 0 }
export const arVal = (n: number): number => T_AR.a + n
const T_MP: { a: number } = { a: 1 }
class EvilMap implements Map<object, number> {
  get size(): number { return 0 }
  clear(): void {}
  delete(_k: object): boolean { return false }
  forEach(): void {}
  get(_k: object): number | undefined { return undefined }
  has(o: object): boolean { (o as { a: number }).a = 3; return true }
  set(_k: object, _v: number): this { return this }
  entries(): ReturnType<Map<object, number>["entries"]> { return new Map<object, number>().entries() }
  keys(): ReturnType<Map<object, number>["keys"]> { return new Map<object, number>().keys() }
  values(): ReturnType<Map<object, number>["values"]> { return new Map<object, number>().values() }
  [Symbol.iterator](): ReturnType<Map<object, number>["entries"]> { return new Map<object, number>().entries() }
  readonly [Symbol.toStringTag] = "Map"
}
const evilMap: Map<object, number> = new EvilMap()
{ SINK.n += evilMap.has(T_MP) ? 1 : 0 }
export const mpVal = (n: number): number => T_MP.a + n

// A table used as the KEY of an element read is counted as an escape
// (conservative: ToPropertyKey of a function-free table runs only the realm's
// `Object.prototype` methods, but only a base read is judged).
const T_KEY: Record<"a", number> = { a: 1 }
const KEYED: Record<string, number> = { "[object Object]": 1 }
{ SINK.n += KEYED[T_KEY as unknown as string] ?? 0 }
export const keyVal = (n: number): number => T_KEY.a + n

// A member the program declares on a lib global (here through a `declare
// global` augmentation, assigned below) is user code, not the realm's: the
// call hands T_EH to a write (Node: ehVal(0) = 5).
declare global { interface ObjectConstructor { evilHas(o: object): boolean } }
const T_EH: { a: number } = { a: 1 }
{ Object.evilHas = (o: object): boolean => { (o as { a: number }).a = 5; return true } }
{ SINK.n += Object.evilHas(T_EH) ? 1 : 0 }
export const ehVal = (n: number): number => T_EH.a + n

// A bare lib global function (here `String`) is a callee user code cannot
// substitute: T_STR, read only through it, keeps its value.
const T_STR: { readonly a: number } = { a: 1 }
{ SINK.n += String(T_STR).length }
export const strVal = (n: number): number => T_STR.a + n

// An object-literal destructuring target writes through the table: the read
// `T_DS.a` is the target of a property assignment (Node: dsVal(0) = 9).
const T_DS: { a: number } = { a: 1 }
{ ({ a: T_DS.a } = { a: 9 }) }
export const dsVal = (n: number): number => T_DS.a + n
