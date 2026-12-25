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
