// T-P0-79: a holder record that leaves the function, or any other stored `unknown`, was TSL-E101; T-P0-46 admits its passthrough.

const takes = (x: unknown): boolean => x === null

export const holderParam = (f: { readonly value: unknown }): boolean => f.value === null

export const holderResult = (v: unknown): { readonly value: unknown } => ({ value: v })

export const holderConst: { readonly value: unknown } = { value: 1 }

export const holderToCall = (v: unknown): boolean => {
  const f = { value: v, n: 1 }
  return takes(f)
}

export const holderInMap = (v: unknown): number => {
  const m = new Map<string, { readonly value: unknown }>()
  m.set("k", { value: v })
  return m.size
}

export const holderCompared = (v: unknown): boolean => {
  const a: { readonly value: unknown } = { value: v }
  const b: { readonly value: unknown } = { value: v }
  return a === b
}

export const holderNested = (v: unknown): number => {
  const n: { readonly inner: { readonly value: unknown } } = { inner: { value: v } }
  return typeof n.inner.value === "string" ? 1 : 0
}

export const holderOptional = (v: unknown): number => {
  const o: { readonly value?: unknown } = { value: v }
  return o.value === undefined ? 0 : 1
}

type Box = { readonly value: unknown }

export const holderAlias = (v: unknown): number => {
  const b: Box = { value: v }
  return b.value === null ? 0 : 1
}

export const holderAssigned = (v: unknown, w: unknown): boolean => {
  let f: { readonly value: unknown } = { value: v }
  f = { value: w }
  return f.value === null
}

export const holderMapped = (v: unknown): number => {
  const xs: Array<{ readonly value: unknown }> = [{ value: v }]
  return xs.map((f) => (f.value === null ? 1 : 0)).length
}

export const holderSpread = (v: unknown): number => {
  const xs: Array<{ readonly value: unknown }> = [{ value: v }]
  const ys = [...xs]
  return ys.length
}

export const holderListReturned = (v: unknown): Array<{ readonly value: unknown }> => {
  const xs: Array<{ readonly value: unknown }> = [{ value: v }]
  return xs
}

export const holderTruthy = (v: unknown): number => {
  const f: { readonly value: unknown } = { value: v }
  return f.value ? 1 : 0
}

export const stackFromParameter = (frames: Array<{ readonly depth: number }>): number => {
  const top = frames.pop()
  return top === undefined ? 0 : top.depth
}

export const popReturned = (): number | undefined => {
  const stack: number[] = [1, 2]
  return stack.pop()
}

export const popInExpression = (): number => {
  const stack: number[] = [1, 2]
  const n = 1 + (stack.pop() ?? 0)
  return n + stack.length
}

export const popInFinally = (): number => {
  const stack: number[] = [1, 2]
  try {
    return stack.length
  } finally {
    const top = stack.pop()
    if (top === undefined) stack.push(0)
  }
}

export const popAliased = (): number => {
  const stack: number[] = [1, 2]
  const alias = stack
  const top = stack.pop()
  return (top ?? 0) + alias.length
}

interface Slot {
  readonly value: unknown
}

export const holderInterface = (v: unknown): boolean => {
  const f: Slot = { value: v }
  return f.value === null
}

export const holderIterated = (v: unknown): number => {
  const frames: Array<{ readonly value: unknown }> = [{ value: v }]
  let n = 0
  for (const f of frames) if (f.value === null) n = n + 1
  return n
}

// A holder record inside another type at the boundary (reviewer findings F1, F3: each branch of `holdsUnknown`).
export const tupleParam = (t: [{ readonly value: unknown }, number]): number => t[1]

export const fnParam = (g: (fr: { readonly value: unknown }) => number): number => (g === undefined ? 0 : 1)

export const fnResult = (n: number): ((fr: number) => { readonly value: unknown }) => (fr) => ({ value: fr + n })

export const holderOptionParam = (f: { readonly value: unknown } | undefined): boolean => f === undefined

export const holderSetParam = (s: ReadonlySet<{ readonly value: unknown }>): number => s.size

// A member-less generic interface maps as a library type (`lib:ts/Handle#type`) with its arguments.
interface Handle<T> {}

export const holderLib = (h: Handle<{ readonly value: unknown }>): number => (h === undefined ? 0 : 1)

// The holder-list rule admits `push` on a list of HOLDER records only: on a local `unknown[]` it is a stored `unknown`
// (reviewer finding F2).
export const unknownListPush = (): unknown[] => {
  const xs: unknown[] = []
  xs.push(1)
  return xs
}
