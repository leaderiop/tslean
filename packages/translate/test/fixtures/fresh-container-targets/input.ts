// Module-level code that stores into an element of an object it allocates and then writes that element. A destructuring
// target and the head of a for-of loop store as `o[k] = v` does. Refused: the stored object is a constant of the module, so
// the write changes it and Node reads 90.
type R = { A: number }
const listed: R = { A: 1 }
{ const o = { x: { A: 0 } }; [o["x"]] = [listed]; o["x"].A = 90 }
export const listedRead = (n: number): number => listed.A + n
const named: R = { A: 2 }
{ const o = { x: { A: 0 } }; ({ y: o["x"] } = { y: named }); o["x"].A = 90 }
export const namedRead = (n: number): number => named.A + n
const looped: R = { A: 3 }
{ const o = { x: { A: 0 } }; for (o["x"] of [looped]) {} o["x"].A = 90 }
export const loopedRead = (n: number): number => looped.A + n
const listDefaulted: R = { A: 4 }
{ const o = { x: { A: 0 } }; [o["x"] = { A: 0 }] = [listDefaulted] as [R?]; o["x"].A = 90 }
export const listDefaultedRead = (n: number): number => listDefaulted.A + n
const nameDefaulted: R = { A: 5 }
{ const o = { x: { A: 0 } }; ({ y: o["x"] = { A: 0 } } = { y: nameDefaulted }); o["x"].A = 90 }
export const nameDefaultedRead = (n: number): number => nameDefaulted.A + n
const nested: R = { A: 6 }
{ const o = { x: { A: 0 } }; ({ y: [o["x"]] } = { y: [nested] }); o["x"].A = 90 }
export const nestedRead = (n: number): number => nested.A + n
const rested: R = { A: 7 }
{ const o = { x: { A: 0 } }; [...[o["x"]]] = [rested]; o["x"].A = 90 }
export const restedRead = (n: number): number => rested.A + n
const loopListed: R = { A: 8 }
{ const o = { x: { A: 0 } }; for ([o["x"]] of [[loopListed] as [R]]) {} o["x"].A = 90 }
export const loopListedRead = (n: number): number => loopListed.A + n
const parenthesized: R = { A: 9 }
{ const o = { x: { A: 0 } }; (o["x"]) = parenthesized; o["x"].A = 90 }
export const parenthesizedRead = (n: number): number => parenthesized.A + n
const asserted: R = { A: 10 }
{ const o = { x: { A: 0 } }; (o["x"] as R) = asserted; o["x"].A = 90 }
export const assertedRead = (n: number): number => asserted.A + n
const prefixAsserted: R = { A: 11 }
{ const o = { x: { A: 0 } }; [<R>o["x"]] = [prefixAsserted]; o["x"].A = 90 }
export const prefixAssertedRead = (n: number): number => prefixAsserted.A + n
const compound: R = { A: 12 }
{ const o = { x: { A: 0 } }; (o["x"]) &&= compound; o["x"].A = 90 }
export const compoundRead = (n: number): number => compound.A + n
const satisfied: R = { A: 13 }
{ const o = { x: { A: 0 } }; (o["x"] satisfies R) = satisfied; o["x"].A = 90 }
export const satisfiedRead = (n: number): number => satisfied.A + n
const nonNull: R = { A: 14 }
{ const c = [{ A: 0 }]; [c[0]!] = [nonNull]; c[0]!.A = 90 }
export const nonNullRead = (n: number): number => nonNull.A + n
const listAsserted: R = { A: 15 }
{ const o = { x: { A: 0 } }; [o["x"] as R] = [listAsserted]; o["x"].A = 90 }
export const listAssertedRead = (n: number): number => listAsserted.A + n
const elementRead: R = { A: 16 }
{ const c = [{ A: 0 }]; for (c[0] of [elementRead]) {} c.at(0)!.A = 90 }
export const elementReadRead = (n: number): number => elementRead.A + n
const lengthListed: R = { A: 17 }
{ const o = { length: { A: 0 } }; [o.length] = [lengthListed]; o["length"].A = 90 }
export const lengthListedRead = (n: number): number => lengthListed.A + n
const sizeLooped: R = { A: 18 }
{ const o = { size: { A: 0 } }; for (o.size of [sizeLooped]) {} o["size"].A = 90 }
export const sizeLoopedRead = (n: number): number => sizeLooped.A + n
const lengthParenthesized: R = { A: 19 }
{ const o = { length: { A: 0 } }; (o.length) = lengthParenthesized; o["length"].A = 90 }
export const lengthParenthesizedRead = (n: number): number => lengthParenthesized.A + n
// Refused before too: the store is a call, or what the container holds was never the code's own.
const pushed: R = { A: 1 }
{ const c: R[] = []; c["push"](pushed); c[0]!.A = 90 }
export const pushedRead = (n: number): number => pushed.A + n
const methodStored: R = { A: 2 }
{ const o = { x: { A: 0 }, put(): void { this.x = methodStored } }; o["put"](); o["x"].A = 90 }
export const methodStoredRead = (n: number): number => methodStored.A + n
const callbackStored: R = { A: 3 }
{ const c = [{ A: 0 }]; c.forEach((_v, _i, all) => { [all[0]] = [callbackStored] }); c[0]!.A = 90 }
export const callbackStoredRead = (n: number): number => callbackStored.A + n
const getter: R = { A: 4 }
{ const o = { get x() { return getter } }; o["x"].A = 90 }
export const getterRead = (n: number): number => getter.A + n
const inherited: R = { A: 5 }
class Base { x = inherited }
class Derived extends Base {}
{ const k = new Derived(); k["x"].A = 90 }
export const inheritedRead = (n: number): number => inherited.A + n
const chosen: R = { A: 6 }
class Chosen { x = chosen }
{ const k = chosen.A === 1 ? new Chosen() : new Chosen(); k["x"].A = 90 }
export const chosenRead = (n: number): number => chosen.A + n
const shadowed: R = { A: 7 }
{ class Map { x = shadowed } const k = new Map(); k["x"].A = 90 }
export const shadowedRead = (n: number): number => shadowed.A + n
// Refused with no need: a for-in key is a string and an object rest is a new object, but the scan does not look at the value.
const keyLooped: R = { A: 1 }
{ const o = { k: { A: 0 } as R | string, x: { A: 0 } }; for (o["k"] in { a: 1 }) {} o["x"].A = 90; const kept = [keyLooped]; void kept }
export const keyLoopedRead = (n: number): number => keyLooped.A + n
const objectRested: R = { A: 2 }
{ const o = { x: { A: 0 } }; ({ ...o["x"] } = { A: 5 }); o["x"].A = 90; const kept = [objectRested]; void kept }
export const objectRestedRead = (n: number): number => objectRested.A + n
// Extracted: the element is read, also as the value or the default beside a target, or replaced by a new object.
const readOf: R = { A: 1 }
{ const o = { x: { A: 0 } }; const y = o["x"]; y.A = 90; const kept = [readOf]; void kept }
export const readOfRead = (n: number): number => readOf.A + n
const storedOf: R = { A: 2 }
{ const o = { x: { A: 0 } }; o["x"] = { A: 1 }; o["x"].A = 90; const kept = [storedOf]; void kept }
export const storedOfRead = (n: number): number => storedOf.A + n
const givenOf: R = { A: 3 }
{ const o = { x: { A: 0 } }; let y: R; [y] = [o["x"]]; ({ y } = { y: o["x"] }); void y; o["x"].A = 90; const kept = [givenOf]; void kept }
export const givenOfRead = (n: number): number => givenOf.A + n
const defaultOf: R = { A: 4 }
{ const o = { x: { A: 0 } }; let y: R; [y = o["x"]] = [undefined]; void y; o["x"].A = 90; const kept = [defaultOf]; void kept }
export const defaultOfRead = (n: number): number => defaultOf.A + n
const loopedOf: R = { A: 5 }
{ const o = { x: { A: 0 } }; for (const y of [o["x"]]) void y; o["x"].A = 90; const kept = [loopedOf]; void kept }
export const loopedOfRead = (n: number): number => loopedOf.A + n
const spreadOf: R = { A: 6 }
{ const o = { x: [0] }; void [...o["x"]]; void { ...o["x"] }; const c = [{ A: 0 }]; void c.length; c[0]!.A = 90; const kept = [spreadOf]; void kept }
export const spreadOfRead = (n: number): number => spreadOf.A + n
const comparedOf: R = { A: 7 }
{ const o = { x: { A: 0 } }; void ((o["x"]) === undefined); void ((o["x"]) instanceof Date); o["x"].A = 90; const kept = [comparedOf]; void kept }
export const comparedOfRead = (n: number): number => comparedOf.A + n
