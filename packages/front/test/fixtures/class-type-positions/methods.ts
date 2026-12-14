// T-P6-05 review F1/F2: the record of an admitted class holds only its readonly fields; a method is the function
// `Tag.m` over `self`. A method read as a value is refused (TSL-E214), and an object value that must carry the methods is
// not exact at the record (its own keys are wider than the record's, TSL-E305 on a reflective read).

/** Admitted: the record { n }; `m` is the function `Tag.m`. */
export class Tag {
  readonly n!: number
  m(): number { return 1 }
}

/** Admitted, no method: a literal of its type carries exactly its fields. */
export class Plain {
  readonly x!: number
}

/** A field read: extracted. */
export function readN(t: Tag): number {
  return t.n
}

/** A field read through an optional receiver: extracted. */
export function readNOpt(t: Tag | undefined): number | undefined {
  return t?.n
}

/** A field destructured: extracted. */
export function destrN(t: Tag): number {
  const { n } = t
  return n
}

/** A method read as a value (property access): refused. */
export function getRef(t: Tag): () => number {
  return t.m
}

/** A method destructured: refused. */
export function destrM(t: Tag): () => number {
  const { m } = t
  return m
}

/** A method read as a value inside an object literal: refused. */
export function inObj(t: Tag): { f: () => number } {
  return { f: t.m }
}

/** A method read through an optional receiver: refused. */
export function optM(t: Tag | undefined): (() => number) | undefined {
  return t?.m
}

/** A method read by element access: refused. */
export function elemM(t: Tag): () => number {
  return t["m"]
}

/** A literal of the class type must name the method; the record drops it. */
export function build(): Tag {
  return { n: 3, m: () => 1 }
}

/** Node counts 2 keys, the record has 1: not exact, refused TSL-E305. */
export function k2(): number {
  return Object.keys(build()).length
}

/** The same through a choice of literals. */
export function choose(b: boolean): Tag {
  return b ? { n: 1, m: () => 1 } : { n: 2, m: () => 2 }
}

export function kChoose(b: boolean): number {
  return Object.keys(choose(b)).length
}

/** Control: a literal of a class without methods is exact at its record. */
export function mkPlain(): Plain {
  return { x: 1 }
}

export function kPlain(): number {
  return Object.keys(mkPlain()).length
}
