import { writeFileSync } from "node:fs"
import { join } from "node:path"

/* The programs of literal-of-many-elements.test.ts (T-P6-256). `node <this file>` writes them. */

const many = (n: number, item: (i: number) => string): string => Array.from({ length: n }, (_, i) => item(i)).join(", ")
const HEAD = "// Written by write.ts: list literals of many elements."
const FIELDS = Array.from({ length: 8 }, (_, i) => `f${i}`)

/** Every export is a list, or a function without parameters that gives one. */
export const INPUT = `${[
  HEAD,
  "export interface Row { readonly id: number; readonly name: string; readonly note?: string }",
  'export type Shape = { readonly kind: "dot"; readonly at: number } | { readonly kind: "none" }',
  `export interface Columns { ${FIELDS.map((f) => `readonly ${f}: readonly number[]`).join("; ")} }`,
  `export const numbers: readonly number[] = [${many(3000, (i) => String((i * 7919) % 10007))}]`,
  // The largest that is emitted: the list and its elements weigh 10000. A number at an optional type costs Lean the most.
  `export const largest: readonly (number | undefined)[] = [${many(9996, String)}]`,
  `export const negatives: readonly number[] = [${many(1500, (i) => String(i % 20 === 1 ? -i : i))}]`,
  `export const texts: readonly string[] = [${many(1500, (i) => `"t${i}"`)}]`,
  `export const flags: readonly boolean[] = [${many(1300, (i) => String(i % 3 === 0))}]`,
  `export const maybe: readonly (number | undefined)[] = [${many(1300, (i) => (i % 5 === 0 ? "undefined" : String(i)))}]`,
  `export const pairs: readonly (readonly [string, number])[] = [${many(1200, (i) => `["k${i}", ${i}]`)}]`,
  `export const records: readonly Row[] = [${many(1100, (i) => `{ id: ${i}, name: "n${i}"${i % 2 === 0 ? `, note: "even"` : ""} }`)}]`,
  `export const shapes: readonly Shape[] = [${many(1200, (i) => (i % 4 === 0 ? '{ kind: "none" }' : `{ kind: "dot", at: ${i} }`))}]`,
  `export const single: readonly (readonly number[])[] = [${many(1300, (i) => `[${i}]`)}]`,
  `export const rows: readonly (readonly number[])[] = [${many(560, (i) => `[${many(10, (j) => String(i + j))}]`)}]`,
  `const NESTED: readonly (readonly number[])[] = [[${many(1500, String)}], [], [${many(1500, (i) => String(i + 1))}]]`,
  "export const nested = (): readonly number[] => NESTED.flat()",
  // The lists are in a record, none of them long by itself.
  `const COLUMNS: Columns = { ${FIELDS.map((f, i) => `${f}: [${many(300, (j) => String(1000 * i + j))}]`).join(", ")} }`,
  `export const columns = (): readonly number[] => [${FIELDS.map((f) => `...COLUMNS.${f}`).join(", ")}]`,
  `const MAP: ReadonlyMap<string, number> = new Map([${many(1000, (i) => `["m${i}", ${i}]`)}])`,
  "export const entries = (): readonly (readonly [string, number])[] => [...MAP]",
  // In a function, whose locals the first and the last element read.
  `const around = (x: number, y: string): readonly (number | string)[] => [x, ${many(1500, String)}, y]`,
  'export const inFunction = (): readonly (number | string)[] => around(-7, "end")',
  `const afterSpread = (xs: readonly number[]): readonly number[] => [...xs, ${many(1500, String)}, ...xs]`,
  "export const spread = (): readonly number[] => afterSpread([5, 6])",
  `export const inLambda = (): readonly number[] => [1, 2].map((x) => [x, ${many(1300, String)}].length + x)`,
  // Lean computes the constant.
  `export const computed: readonly number[] = [${many(1300, String)}].map((x) => x + 1)`,
  `const READ: readonly number[] = [${many(2200, String)}]`,
  "export const reads: readonly number[] = [READ.reduce((a, b) => a + b, 0), READ.length + 1]",
].join("\n")}\n`

/** Lists in statements, and the arguments of calls, in a program of their own: the front end compares the arguments of a call two by two
 * where a record has an optional field. */
export const CALLS = `${[
  HEAD,
  // Below a block of statements that is itself in a list.
  `const inBlocks = (k: number): readonly number[] => [k, [k].map((x) => { const t: readonly number[] = [${many(3000, String)}]; return t.length + t[2999]! + x })[0]!]`,
  "export const inBlock = (): readonly number[] => inBlocks(7)",
  // Beside many lists that are spread, none of them many elements.
  `const between = (xs: readonly number[]): readonly number[] => [${many(1300, (i) => `...xs, ${i}`)}]`,
  "export const spreads = (): readonly number[] => between([-1, -2])",
  // The arguments of a call are the list.
  `const pushes = (k: number): readonly number[] => { const out: number[] = [k]; out.push(k, ${many(3000, String)}); return out }`,
  "export const pushed = (): readonly number[] => pushes(-7)",
  `const unshifts = (k: number): readonly number[] => { const out: number[] = [k]; out.unshift(k, ${many(3000, String)}); return out }`,
  "export const unshifted = (): readonly number[] => unshifts(-7)",
  `const splices = (k: number): readonly number[] => { const out: number[] = [k, 1, 2, 3]; out.splice(1, 2, k, ${many(3000, String)}); return out }`,
  "export const spliced = (): readonly number[] => splices(-7)",
  `const ends = (k: number): readonly number[] => [Math.max(k, ${many(3000, (i) => String((i * 7919) % 10007))}), Math.min(k, ${many(3000, (i) => String((i * 7919) % 10007))})]`,
  "export const extremes = (): readonly number[] => ends(5)",
].join("\n")}\n`

/** Lists of two numbers that weigh 4394 together: of that weight, what takes the kernel the least. */
const PAIRS = many(732, (i) => (i === 0 ? "[0, 1, 2, 3]" : `[${i}, ${i + 1}]`))

export const REFUSED = `${[
  HEAD,
  `export const largest: readonly (number | undefined)[] = [${many(9997, String)}]`,
  `export const inFunction = (x: number): readonly number[] => [x, ${many(9996, String)}]`,
  `export const computed: number = [${PAIRS}].length + 1`,
  `export const computedInBlock: number = [1].map((x) => { const t: readonly (readonly number[])[] = [${PAIRS}]; return t.length + x }).length`,
  `export const inBlock = (k: number): readonly number[] => [k].map((x) => { const t: readonly number[] = [${many(9997, String)}]; return t.length + x })`,
  `export const spreads = (xs: readonly number[]): readonly number[] => [${many(1700, (i) => `...xs, ${i}`)}]`,
  `export const pushed = (k: number): readonly number[] => { const out: number[] = []; out.push(k, ${many(9998, String)}); return out }`,
  `export const highest = (k: number): number => Math.max(k, ${many(9999, String)})`,
  `export const joined = (xs: readonly number[]): readonly number[] => xs.concat(${many(1501, String)})`,
  `export const joinedList = (xs: readonly number[]): readonly number[] => xs.concat([${many(3000, String)}], [${many(3000, String)}], 1, 2, 3)`,
].join("\n")}\n`

if ((import.meta as { readonly main?: boolean }).main === true) {
  writeFileSync(join(import.meta.dirname, "input.ts"), INPUT)
  writeFileSync(join(import.meta.dirname, "calls.ts"), CALLS)
  writeFileSync(join(import.meta.dirname, "refused.ts"), REFUSED)
}
