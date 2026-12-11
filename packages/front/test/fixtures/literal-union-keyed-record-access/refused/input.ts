// T-P6-23, the refused side: a literal-union-keyed read that is not total, or not a read of a `const` object literal.
// (Its own project: a refused reader of a module table refuses the table, TSL-E244, and would hide the accepted cases.)

export type Op = ">" | ">=" | "=" | "<=" | "<" | "!="

// Refused: the key type admits a value that is not a key.
export function byString(key: string): number {
  const table = { yes: 1, no: 0 }
  // @ts-expect-error -- a `string` key on a literal without an index signature (TS7053)
  return table[key]
}

export function notOwnKey(key: "a" | "c"): number | undefined {
  const sparse: { a: number; b: number; c?: number } = { a: 1, b: 2 }
  return sparse[key]
}

// Refused: a field the annotation makes optional (its read type is not the field's).
export function optionalField(key: "a" | "b"): number | undefined {
  const sparse: { a?: number; b?: number } = { a: 1, b: 2 }
  return sparse[key]
}

// Refused: a prototype key in the literal.
export function ctorKey(key: "constructor" | "plain"): number {
  const withCtor = { constructor: 1, plain: 2 }
  return withCtor[key]
}

// Refused: a key expression that is not a plain read.
function pick(): "yes" | "no" {
  return "yes"
}

export function keyedByCall(): number {
  const table = { yes: 1, no: 0 }
  return table[pick()]
}

// Refused: the receiver is a `let`.
export function letTable(flag: "yes" | "no"): number {
  let table = { yes: 1, no: 0 }
  return table[flag]
}

// Refused: a write through the key.
export function writeThrough(flag: "yes" | "no"): number {
  const table = { yes: 1, no: 0 }
  table[flag] = 2
  return table.yes
}

// Refused: the receiver is a member of a `const`, not a `const` binding.
const nested = { inner: { x: 1, y: 2 } } as const

export function nestedOf(key: "x" | "y"): number {
  return nested.inner[key]
}
