// T-P5-05: the async adapter (sequential semantics, EL-COMP-011 §11). `await` is bind; a Promise value exists only as
// the operand of `await` (or an element of an awaited `Promise.all`).

// --- admitted -------------------------------------------------------------------------------------------------------

export async function addOne(a: number): Promise<number> {
  return a + 1
}

export async function double(a: number): Promise<number> {
  return a * 2
}

export async function chain(a: number): Promise<number> {
  const x = await addOne(a)
  const y = await double(x)
  return x + y
}

export const arrowChain = async (a: number): Promise<number> => (await addOne(a)) * 3

export async function unannotated(a: number) {
  return (await addOne(a)) - 1
}

export async function both(a: number): Promise<number> {
  const r = await Promise.all([addOne(a), double(a)])
  return r[0] + r[1]
}

export async function rejecting(a: number): Promise<number> {
  if (a < 0) throw "negative"
  return a
}

export async function awaitsRejection(a: number): Promise<number> {
  const x = await rejecting(a)
  return x + 1
}

export async function localState(a: number): Promise<number> {
  let total = a
  total = total + (await addOne(a))
  total = total + (await double(total))
  return total
}

export async function fee(units: number): Promise<number> {
  return units > 100 ? 5 : 1
}

export async function catches(a: number): Promise<number> {
  try {
    return await rejecting(a)
  } catch {
    return 0
  }
}

// --- refused: a Promise outside `await` (TSL-E406) ----------------------------------------------------------------

export async function floating(a: number): Promise<number> {
  addOne(a)
  return a
}

export async function stored(a: number): Promise<number> {
  const p = addOne(a)
  return await p
}

export async function returnsPromise(a: number): Promise<number> {
  return addOne(a)
}

export function syncReturnsPromise(a: number): Promise<number> {
  return addOne(a)
}

export async function awaitPlain(a: number): Promise<number> {
  return await a
}

export function plusTwo(a: number): number {
  return a + 2
}

export async function awaitSync(a: number): Promise<number> {
  return await plusTwo(a)
}

export async function allOfAwaiting(a: number): Promise<number> {
  const r = await Promise.all([chain(a), addOne(a)])
  return r[0] + r[1]
}

export async function allNotAwaited(a: number): Promise<number> {
  const p = Promise.all([addOne(a), double(a)])
  return (await p)[0]
}

export async function allOfPlain(a: number): Promise<number> {
  const r = await Promise.all([addOne(a), a])
  return r[0]
}

export const pending = addOne(1)

const chainAlias = chain

export async function allOfAlias(a: number): Promise<number> {
  const r = await Promise.all([chainAlias(a), addOne(a)])
  return r[0] + r[1]
}

export function asyncLambda(xs: readonly number[]): number {
  const fs = xs.map(async (x) => x + 1)
  return fs.length
}

export async function forAwait(xs: readonly number[]): Promise<number> {
  let total = 0
  for await (const x of xs) total = total + x
  return total
}

// --- refused: scheduling the model does not run (TSL-E407) ---------------------------------------------------------

export async function raced(a: number): Promise<number> {
  return await Promise.race([addOne(a), double(a)])
}

export async function thenChain(a: number): Promise<number> {
  return await addOne(a).then((x) => x + 1)
}

export async function constructed(): Promise<number> {
  return await new Promise<number>((resolve) => resolve(1))
}

export async function resolved(a: number): Promise<number> {
  return await Promise.resolve(a)
}

export function timer(a: number): number {
  setTimeout(() => {}, a)
  return a
}

export function microtask(a: number): number {
  queueMicrotask(() => {})
  return a
}

// --- refused: shared mutable state across an `await` (TSL-E308) ---------------------------------------------------

let counter = 0

export async function readsAcrossAwait(a: number): Promise<number> {
  const x = await addOne(a)
  return x + counter
}

export async function writesAcrossAwait(a: number): Promise<number> {
  const x = await addOne(a)
  counter = x
  return x
}
