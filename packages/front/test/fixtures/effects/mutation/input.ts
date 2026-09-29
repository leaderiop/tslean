/**
 * Parameter-mutation summary fixtures (T-P0-40). Lowered with
 * `keepReceiverMutation`: since T-P0-47 the lowering refuses every one of the
 * mutating shapes below for emission (TSL-E313 / TSL-E314); these functions
 * exercise the IR the ownership passes will see once T-P3-08 wires them.
 * JavaScript changes the caller's object in every `mutates*` function; a
 * `mutatesParams` that misses it lets the passes treat the parameter as
 * borrowed.
 */

export type Bag = { items: number[]; n: number }
export type Wrap = { items: number[] }

const inner = (b: Bag): void => {
  b.n = 1
}

/** T-P0-40 probe 1: a receiver-mutating call on a part of the parameter. */
export const pushParam = (b: Bag): void => {
  b.items.push(1)
}

/** T-P0-40 probe 2: mutation through a callee that mutates its parameter. */
export const viaInner = (b: Bag): void => {
  inner(b)
}

/** Transitively, two calls deep. */
export const viaViaInner = (b: Bag): void => {
  viaInner(b)
}

/** A part of the parameter passed to a callee that mutates its own parameter. */
const pushInto = (xs: number[]): void => {
  xs.push(2)
}
export const viaPart = (b: Bag): void => {
  pushInto(b.items)
}

/** A static whose first argument is the written operand. */
export const assignInto = (b: Bag): void => {
  Object.assign(b, { n: 3 })
}

/** Through a local alias of the parameter, and of a part of it. */
export const viaAlias = (b: Bag): void => {
  const c = b
  c.n = 4
}
export const viaPartAlias = (b: Bag): void => {
  const xs = b.items
  xs.push(5)
}

/** Through a container that holds a part of the parameter. */
export const viaHeld = (b: Bag): void => {
  const w: Wrap = { items: b.items }
  w.items.push(6)
}

/** Through the loop binding over a part of the parameter. */
export const viaLoopBinding = (b: { rows: Bag[] }): void => {
  for (const row of b.rows) {
    row.n = 7
  }
}

/** Through the parameter of a callback that receives the parameter's parts (a
 * field write through a lambda's own parameter is refused at lowering, TSL-E230;
 * a mutating call through it is only TSL-E313). */
export const viaCallback = (b: { rows: Bag[] }): void => {
  b.rows.forEach((row) => {
    row.items.push(8)
  })
}

/** Mutual recursion: the fixpoint terminates and both sides mutate. */
export const ping = (b: Bag, k: number): void => {
  if (k > 0) pong(b, k - 1)
}
export const pong = (b: Bag, k: number): void => {
  b.n = k
  if (k > 0) ping(b, k - 1)
}

// --- negative controls: the caller's object is NOT changed -------------------

const reader = (b: Bag): number => b.n

/** A callee that only reads its parameter. */
export const viaReader = (b: Bag): number => reader(b)

/** Mutual recursion that only reads: the optimistic fixpoint invents nothing. */
export const readPing = (b: Bag, k: number): number => (k > 0 ? readPong(b, k - 1) : b.n)
export const readPong = (b: Bag, k: number): number => (k > 0 ? readPing(b, k - 1) : b.n)

/** A sorted copy: the mutated operand is a fresh temporary. */
export const sortedCopy = (b: Bag): number[] => [...b.items].sort()

/** A local builder filled from the parameter's elements: `out` is written, `b` is not. */
export const copyItems = (b: Bag): number[] => {
  const out: number[] = []
  for (const x of b.items) {
    out.push(x)
  }
  return out
}

/** Rebuild, not mutate. */
export const rebuilt = (b: Bag): Bag => ({ ...b, n: 9 })
