import { writeFileSync } from "node:fs"
import { join } from "node:path"

/* The program of literal-in-pieces.test.ts (T-P6-741). `node <this file>` writes it. */

const many = (n: number, item: (i: number) => string, separator = ", "): string => Array.from({ length: n }, (_, i) => item(i)).join(separator)

/** The constants of each kind, all different, and the type they have. */
const KINDS = {
  int: ["number", (i: number) => `${5000 + i}`],
  frac: ["number", (i: number) => `${i * 7 + 3}.${(i % 97) + 1}5`],
  text: ["string", (i: number) => `"s${i}"`],
} as const
type Kind = keyof typeof KINDS

/** The literals that Lean did not take whole: a record of `n` parts, each a record or a list of `n` constants. `under` weighs 576 and is written
 * whole, `over` weighs 625, and `large` is more than Lean takes in one definition, which is 2000 integers, 1600 fractions and 3800 texts in records, 1500,
 * 1200 and 2400 in lists (found to within a twelfth). */
export const SIZES: Readonly<Record<"Row" | "List", Readonly<Record<Kind, readonly (readonly [size: string, n: number])[]>>>> = {
  Row: { int: [["under", 22], ["over", 23], ["large", 50]], frac: [["under", 22], ["over", 23], ["large", 45]], text: [["under", 22], ["over", 23], ["large", 67]] },
  List: { int: [["under", 22], ["over", 23], ["large", 44]], frac: [["under", 22], ["over", 23], ["large", 40]], text: [["under", 22], ["over", 23], ["large", 55]] },
}

const types: string[] = []
const values: string[] = []
for (const [part, kinds] of Object.entries(SIZES)) {
  for (const [kind, sizes] of Object.entries(kinds) as [Kind, readonly (readonly [string, number])[]][]) {
    const [type, constant] = KINDS[kind]
    for (const [size, n] of sizes) {
      const name = `${size}${part}${kind}`
      const row = part === "Row" ? `P${name}` : `readonly ${type}[]`
      if (part === "Row") types.push(`export interface P${name} { ${many(n, (i) => `readonly g${i}: ${type}`, "; ")} }`)
      types.push(`export interface R${name} { ${many(n, (i) => `readonly f${i}: ${row}`, "; ")} }`)
      const element = (j: number) => (i: number): string => (part === "Row" ? `g${i}: ${constant(j * n + i)}` : constant(j * n + i))
      values.push(`export const ${name}: R${name} = { ${many(n, (j) => `f${j}: ${part === "Row" ? `{ ${many(n, element(j))} }` : `[${many(n, element(j))}]`}`)} }`)
    }
  }
}

const list = (n: number, from: number): string => `[${many(n, (i) => String(from + i))}]`
const record = (n: number, from: number): string => `{ ${many(n, (j) => `c${j}: ${list(200, from + 200 * j)}`)} }`

export const INPUT = `${[
  "// Written by write.ts: large literals that are no list.",
  ...types,
  ...values,
  // In a function: the parts read its parameter and a local that changes.
  `export interface Columns { ${many(10, (j) => `readonly c${j}: readonly number[]`, "; ")} }`,
  `const columnsOf = (k: number): Columns => { let last = k; last = last + 1; return { ${many(10, (j) => `c${j}: [k, ${many(200, (i) => String(200 * j + i))}, last]`)} } }`,
  "export const inFunction = (): Columns => columnsOf(-7)",
  // In the elements of a list, each heavier than a piece.
  `export const inList: readonly Columns[] = [${many(3, (i) => record(10, 2000 * i))}]`,
  // In many statements, none of them large.
  `const statements = (k: number): number => { let t = k; ${many(30, (j) => `const a${j}: readonly number[] = ${list(60, 60 * j)}; t = t + a${j}[59]!`, "; ")}; return t }`,
  "export const inStatements = (): number => statements(1)",
  // In the body of a function in a function.
  `export const inLambda = (): readonly number[] => [1, 2].map((x) => { const c: Columns = ${record(10, 0)}; return c.c9[199]! + c.c0[0]! + x })`,
  // In a tuple, and a tuple in a record.
  `export const inTuple: readonly [Columns, string, readonly [Columns, number]] = [${record(10, 0)}, "t", [${record(10, 5000)}, 1]]`,
].join("\n")}\n`

if ((import.meta as { readonly main?: boolean }).main === true) writeFileSync(join(import.meta.dirname, "input.ts"), INPUT)
