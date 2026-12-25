// Module-level code that reads a container it allocates and then writes an element it allocates. The write changes no module
// state, so the constant the code holds beside it keeps its value, and its reader is extracted.
const flatOf: { A: number } = { A: 1 }
{ const box = [{ A: 0 }]; void box.flat(); box[0]!.A = 90; const kept = [flatOf]; void kept }
export const flatRead = (n: number): number => flatOf.A + n
const textOf: { A: number } = { A: 2 }
{ const box = [{ A: 0 }]; void box.toString(); box.at(0)!.A = 90; const kept = [textOf]; void kept }
export const textRead = (n: number): number => textOf.A + n
const localeOf: { A: number } = { A: 3 }
{ const box = [{ A: 0 }]; void box.toLocaleString(); box[0]!.A = 90; const kept = [localeOf]; void kept }
export const localeRead = (n: number): number => localeOf.A + n
// Refused: the code does write the constant, or the scan cannot tell.
const inside: { A: number } = { A: 4 }
{ const box = [inside]; void box.flat(); box[0]!.A = 90 }
export const insideRead = (n: number): number => inside.A + n
const flattened: { A: number } = { A: 5 }
{ const box = [[flattened]]; const all = box.flat(); all[0]!.A = 90 }
export const flattenedRead = (n: number): number => flattened.A + n
const renamed: { A: number } = { A: 6 }
{ const box = [{ A: 0 }]; const other = box.valueOf() as { A: number }[]; other[0] = renamed; box[0]!.A = 90 }
export const renamedRead = (n: number): number => renamed.A + n
const field: { A: number } = { A: 7 }
class Holder { x = field; union(): void {} }
{ const box = new Holder(); box.union(); box["x"].A = 90 }
export const fieldRead = (n: number): number => field.A + n
const got: { A: number } = { A: 8 }
class Getter { x = got; get(): void {} }
{ const box = new Getter(); box.get(); box["x"].A = 90 }
export const gotRead = (n: number): number => got.A + n
// Refused: a new object of a program class is no empty container. Its field initializers and its constructor fill it, here
// with the constant, and the built-in members it inherits are reads as they are of a built-in container.
interface O { A: number }
const witness: O = { A: 9 }
class Plain { x = witness }
{ const k = new Plain(); k["x"].A = 90 }
export const witnessRead = (n: number): number => witness.A + n
const unnamed: O = { A: 20 }
{ const k = new (class { x = unnamed })(); k["x"].A = 90 }
export const unnamedRead = (n: number): number => unnamed.A + n
const aliased: O = { A: 21 }
class Aliased { x = aliased }
{ const Alias = Aliased; const k = new Alias(); k["x"].A = 90 }
export const aliasedRead = (n: number): number => aliased.A + n
const printed: O = { A: 10 }
class Printed { x = printed }
{ const k = new Printed(); void k.toString(); k["x"].A = 90 }
export const printedRead = (n: number): number => printed.A + n
const localePrinted: O = { A: 11 }
class LocalePrinted { x = localePrinted }
{ const k = new LocalePrinted(); void k.toLocaleString(); k["x"].A = 90 }
export const localePrintedRead = (n: number): number => localePrinted.A + n
const typed: O = { A: 12 }
class Typed { x = typed }
{ const k: { x: O } = new Typed(); void k.toString(); k["x"].A = 90 }
export const typedRead = (n: number): number => typed.A + n
const listed: O = { A: 13 }
class List extends Array<O> { constructor() { super(); this.push(listed) } }
{ const k = new List(); void k.toString(); k[0]!.A = 90 }
export const listedRead = (n: number): number => listed.A + n
const flatListed: O = { A: 14 }
class FlatList extends Array<O> { constructor() { super(); this.push(flatListed) } }
{ const k = new FlatList(); void k.flat(); k[0]!.A = 90 }
export const flatListedRead = (n: number): number => flatListed.A + n
const atListed: O = { A: 15 }
class AtList extends Array<O> { constructor() { super(); this.push(atListed) } }
{ const k = new AtList(); k.at(0)!.A = 90 }
export const atListedRead = (n: number): number => atListed.A + n
const grouped: O = { A: 16 }
class Group extends Set<O> { x = grouped }
{ const k = new Group(); void k.isSubsetOf(new Set()); k["x"].A = 90 }
export const groupedRead = (n: number): number => grouped.A + n
const mapped: O = { A: 17 }
class Dict extends Map<string, O> { constructor() { super(); this.set("a", mapped) } }
{ const k = new Dict(); k.get("a")!.A = 90 }
export const mappedRead = (n: number): number => mapped.A + n
// Extracted: a new built-in container is empty, and a write to a field of a new object is a write to that object.
const dictOf: O = { A: 18 }
{ const box = new Map<string, O>(); box.set("a", { A: 0 }); void box.toString(); box.get("a")!.A = 90; const kept = [dictOf]; void kept }
export const dictRead = (n: number): number => dictOf.A + n
const replacedOf: O = { A: 19 }
class Replaced { x: O = replacedOf }
{ const k = new Replaced(); k.x = { A: 90 } }
export const replacedRead = (n: number): number => replacedOf.A + n
